"""Messaging endpoints: channel status, a test send, the WhatsApp webhook, and remote approval decisions."""

import logging
from typing import Any, Dict, Optional, Tuple

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import PlainTextResponse

from core.api import routes
from core.api.approval_relay import ApprovalRelay, RelayBlocked, fingerprint
from core.models.gateway import gateway
from core.orchestration import session_shares
from core.security.auth import Principal, current_principal, record_audit, require
from core.security.rbac import Permission, Role

logger = logging.getLogger("keelway.messaging")
router = APIRouter(prefix="/v1/messaging", tags=["Messaging"])
relay = ApprovalRelay(air_gapped=lambda: gateway.air_gap.enabled)

# Space roles allowed to approve a pending call, by pending kind.
_SPACE_APPROVER_ROLES = {"contributor", "agent_manager", "owner"}
_SPACE_TIER3_ROLES = {"agent_manager", "owner"}


def _actor_member_ids(actor: str) -> list:
    """Candidate KSpace member ids for a channel actor like 'telegram:42' or 'whatsapp:+2547…'."""
    ids = [actor]
    if ":" in actor:
        ids.append(actor.split(":", 1)[1].lstrip("+"))
    return ids


def _space_member_role(space_id: str, actor: str) -> Tuple[Optional[str], Any]:
    """Resolve a channel actor to its KSpace membership role, or None."""
    from core.kspaces import kspaces_manager
    from core.kspaces.models import SpaceRole
    space = kspaces_manager._spaces.get(space_id)
    if space is None:
        return None, None
    for member_id in _actor_member_ids(actor):
        role = space.members.get(member_id)
        if role is not None:
            return member_id, (role if isinstance(role, SpaceRole) else SpaceRole(str(role)))
    return None, None


def _approver_identity_matches(bound: str, actor: str) -> bool:
    """A handoff binds stewardship to one member id; the channel actor must resolve to it."""
    return bound in _actor_member_ids(actor)


async def apply_remote_decision(nonce: str, approved: bool, actor: str) -> str:
    """Approve or deny only the exact tool call the message was sent for, if it is still pending."""
    principal = Principal(actor=actor, role=Role.ADMIN)
    # Peek first: authorization denials must not burn the one-time nonce, or a
    # viewer's stray tap would lock out the legitimate steward.
    claimed = relay.peek(nonce)
    if not claimed:
        await record_audit(principal, "remote_approval", "expired or unknown request", False)
        return "This request has expired."
    task_id, digest = claimed["task_id"], claimed["fingerprint"]
    agent = routes._active_agent_loops.get(task_id)
    if not agent or not agent.pending_approval or fingerprint(agent.pending_approval) != digest:
        relay.claim(nonce)  # useless nonce — consume it
        await record_audit(principal, "remote_approval", f"{task_id} no longer pending", False)
        return "Already handled or no longer pending."

    # Space-bound nonces enforce KSpace membership roles; unbound nonces keep the
    # flat channel allowlist checked upstream in the poller/webhook.
    space_id = claimed.get("space_id")
    if space_id:
        member_id, role = _space_member_role(space_id, actor)
        pending = agent.pending_approval
        needs_tier3 = bool(pending.get("requires_quorum"))
        allowed_roles = _SPACE_TIER3_ROLES if needs_tier3 else _SPACE_APPROVER_ROLES
        bound = claimed.get("approver_identity")
        if member_id is None:
            await record_audit(principal, "remote_approval", f"{task_id} not a member of {space_id}", False)
            return "You are not a member of this Keelway space."
        if role.value == "viewer":
            await record_audit(principal, "remote_approval", f"{task_id} viewer cannot approve", False)
            return "Viewers can watch this session but cannot approve steps."
        if role.value not in allowed_roles:
            await record_audit(principal, "remote_approval", f"{task_id} role {role.value} cannot approve", False)
            return "Your space role cannot approve this kind of step."
        if bound and not _approver_identity_matches(bound, actor):
            await record_audit(principal, "remote_approval", f"{task_id} approval handed to {bound}", False)
            return "Approval stewardship for this step was handed to another member."

    # Authorized: consume the nonce and re-verify the pending call didn't change.
    consumed = relay.claim(nonce)
    if consumed is None or consumed.get("fingerprint") != digest or not agent.pending_approval \
            or fingerprint(agent.pending_approval) != digest:
        await record_audit(principal, "remote_approval", f"{task_id} raced decision", False)
        return "Already handled or no longer pending."

    tool = agent.pending_approval["tool_name"]
    await record_audit(principal, "remote_approval", f"{task_id}:{tool}:{'approve' if approved else 'deny'}", True)
    result = await agent.approve_pending(approved=approved)
    await routes._publish_agent(agent)
    if result.get("status") == "error":
        return f"Approved, but {tool} failed for {task_id}: {str(result.get('error', ''))[:120]}"
    return f"{'Approved' if approved else 'Denied'}: {tool} for {task_id}."


relay.on_decision = apply_remote_decision


@router.get("/status", dependencies=[Depends(current_principal)])
async def messaging_status() -> Dict[str, Any]:
    return {
        "channels": relay.channels(),
        "air_gapped": gateway.air_gap.enabled,
        "blocked": gateway.air_gap.enabled,
        "whatsapp_replies": relay.config.whatsapp_replies,
        "telegram_buttons": relay.config.telegram_buttons,
    }


@router.post("/test", dependencies=[Depends(require(Permission.APPROVE_TIER3))])
async def messaging_test(principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    try:
        result = await relay.send_test()
    except RelayBlocked as e:
        raise HTTPException(status_code=409, detail=str(e)) from e
    delivered = [name for name, r in result["sent"].items() if r.get("ok")]
    await record_audit(principal, "messaging_test", ",".join(result["sent"]), bool(delivered))
    if not delivered:
        raise HTTPException(status_code=502, detail={"message": "No channel accepted the test message.", **result})
    return result


@router.get("/whatsapp/webhook", response_class=PlainTextResponse)
async def whatsapp_verify(
    mode: str = Query("", alias="hub.mode"),
    token: str = Query("", alias="hub.verify_token"),
    challenge: str = Query("", alias="hub.challenge"),
) -> str:
    expected = relay.config.whatsapp_verify_token
    if mode != "subscribe" or not expected or token != expected:
        raise HTTPException(status_code=403, detail="Verification failed.")
    return challenge


@router.post("/whatsapp/webhook")
async def whatsapp_webhook(request: Request) -> Dict[str, Any]:
    raw = await request.body()
    if not relay.whatsapp_signature_ok(raw, request.headers.get("x-hub-signature-256")):
        raise HTTPException(status_code=401, detail="Bad signature.")
    try:
        payload = await request.json()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON.") from exc
    return {"outcomes": await relay.handle_whatsapp(payload)}


async def notify_if_paused(step_result: Dict[str, Any]) -> None:
    """Best effort: a send failure or air-gap never blocks the agent; the Studio card is always there."""
    if step_result.get("status") != "paused_for_approval" or not relay.channels():
        return
    pending = step_result["pending"]
    # Bind the nonce to a KSpace when the session has an active space share, so
    # remote answers are authorized by space membership instead of only the
    # flat channel allowlist.
    space_id = None
    try:
        for share in session_shares.list_shares(pending.get("task_id")):
            if share.get("space_id") and session_shares.is_valid(share):
                space_id = share["space_id"]
                break
    except Exception:
        space_id = None
    try:
        await relay.notify_pending(pending, space_id=space_id)
    except RelayBlocked:
        pass
    except Exception as e:
        logger.warning("Approval notification failed: %s", type(e).__name__)
