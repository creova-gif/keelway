"""
MCP Ingest Gateway (``POST /mcp``) — streamable-HTTP transport for Keelway's
Model Context Protocol server.

Where ``POST /v1/platform/mcp/call`` lets a workspace call *out* to
federated MCP servers, this endpoint lets governed external systems —
starting with Attestline's ``attestline handoff`` bridge — call *in* over
standard JSON-RPC 2.0. Inbound calls are gated, not free:

- **Authentication is transport-level:** a missing/invalid bearer token
  gets an honest HTTP 401, exactly like ``/v1/*``.
- **Authorization is protocol-level:** the caller's role is evaluated
  inside the tool call, so denials are returned as JSON-RPC ``error``
  objects (``-32000`` policy, ``-32004`` budget, ``-32005`` approval)
  instead of HTTP failures — the contract documented for MCP bridges.
- **Ingested tasks are born gated:** they land in ``awaiting_approval``, so
  a human holding ``approve_tier3`` must transition them via
  ``/v1/tasks/{id}/transition`` — a path that is itself permissioned and
  audited. Gated by construction, not by promise.
- **The evidence chain survives:** the bridge's artifact payload is stored
  verbatim on ``TaskRecord.payload`` and its evidence links become real
  ``keelway_evidence`` rows classified ``EXTERNAL`` — honestly unverified
  upstream claims, never laundered into verified ones.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Request, Response, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from core.api.routes import _broadcast_task_state
from core.api.schemas import TaskResponse
from core.config import settings
from core.orchestration.mcp import MCPJSONRPCError, MCPProtocolServer
from core.orchestration.state import TaskState
from core.security.auth import Principal, current_principal, record_audit
from core.security.rbac import Permission
from core.storage.database import get_db
from core.storage.models import EvidenceRecord, TaskRecord

logger = logging.getLogger(__name__)

router = APIRouter(tags=["MCP Ingest Gateway"])

#: Canonical ingest tool. The ``tasks__`` prefix follows the federated
#: ``<domain>__<verb>`` convention bridges already configure for.
INGEST_TOOL_NAME = "tasks__create_task"

# JSON-RPC codes the bridge contract defines for governance denials.
_POLICY_DENIED = -32000
_BUDGET_EXCEEDED = -32004
_APPROVAL_DENIED = -32005  # reserved: synchronous approval tools may emit this

_MAX_BODY_BYTES = 2 * 1_048_576
_MAX_EVIDENCE_LINKS = 256
_DEFAULT_TASK_BUDGET_USD = 0.50
_TRACEPARENT_RE = re.compile(r"^00-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$")


class _IngestEvidence(BaseModel):
    """One evidence link carried over from the bridge."""

    kind: str = Field(default="external", max_length=50)
    ref: str = Field(min_length=1, max_length=512)
    note: Optional[str] = None
    verified_at: Optional[str] = None


class _IngestTask(BaseModel):
    """The ``task`` object a bridge packs into ``tools/call`` arguments."""

    artifact_id: str = Field(min_length=1, max_length=255)
    org_id: str = Field(min_length=1, max_length=255)
    kind: str = Field(min_length=1, max_length=50)
    title: str = Field(min_length=3, max_length=255)
    body: str = Field(default="", max_length=100_000)
    product: Optional[str] = Field(default=None, max_length=255)
    attrs: Dict[str, Any] = Field(default_factory=dict)
    evidence: List[_IngestEvidence] = Field(default_factory=list, max_length=_MAX_EVIDENCE_LINKS)


def _traceparent(request: Request) -> Dict[str, str]:
    """Extract the W3C traceparent so an ingest correlates to the caller's tape."""
    header = request.headers.get("traceparent", "")
    match = _TRACEPARENT_RE.match(header.strip())
    if not match:
        return {}
    return {"traceparent": header.strip(), "trace_id": match.group(1), "span_id": match.group(2)}


def _invalid_params(message: str) -> MCPJSONRPCError:
    return MCPJSONRPCError(-32602, message, {"reason": message})


def _build_ingest_server(request: Request, db: AsyncSession, principal: Principal) -> MCPProtocolServer:
    """One server per request — handlers close over the caller's principal, db, and trace."""
    server = MCPProtocolServer()
    trace = _traceparent(request)

    async def create_task(args: Dict[str, Any]) -> Dict[str, Any]:
        raw_task = args.get("task")
        try:
            task = _IngestTask.model_validate(raw_task)
        except ValidationError as exc:
            first = exc.errors()[0]
            loc = ".".join(str(p) for p in first.get("loc", []))
            raise _invalid_params(f"invalid task.{loc}: {first.get('msg')}") from exc

        if not principal.can(Permission.EXECUTE_AGENT):
            await record_audit(
                principal, Permission.EXECUTE_AGENT.value, f"POST /mcp {INGEST_TOOL_NAME}", False
            )
            raise MCPJSONRPCError(
                _POLICY_DENIED,
                f"role '{principal.role.value}' lacks permission '{Permission.EXECUTE_AGENT.value}'",
                {
                    "reason": "policy_denied",
                    "role": principal.role.value,
                    "permission": Permission.EXECUTE_AGENT.value,
                },
            )

        raw_budget = args.get("budget_usd", task.attrs.get("budget_usd", _DEFAULT_TASK_BUDGET_USD))
        try:
            budget_usd = float(raw_budget)
        except (TypeError, ValueError) as exc:
            raise _invalid_params(f"invalid budget_usd: {raw_budget!r}") from exc
        if budget_usd <= 0:
            raise _invalid_params("budget_usd must be positive")
        if budget_usd > settings.max_cost_per_task_usd:
            await record_audit(
                principal, "task_budget", f"POST /mcp {INGEST_TOOL_NAME} budget={budget_usd}", False
            )
            raise MCPJSONRPCError(
                _BUDGET_EXCEEDED,
                f"requested budget_usd {budget_usd} exceeds the per-task guardrail "
                f"{settings.max_cost_per_task_usd}",
                {
                    "reason": "budget_exceeded",
                    "budget_usd": budget_usd,
                    "max_cost_per_task_usd": settings.max_cost_per_task_usd,
                },
            )

        # Audit the *decision* before mutating (same order as the `require()`
        # dependency): record_audit uses its own committed transaction, so it
        # must run before this request's session opens a write — under SQLite
        # a second writer inside an open transaction is a deadlock.
        await record_audit(
            principal,
            "mcp_ingest",
            f"{INGEST_TOOL_NAME} {task.artifact_id}@{task.org_id} trace={trace.get('trace_id', '-')}",
            True,
        )

        record = TaskRecord(
            title=task.title,
            description=task.body or None,
            owner=principal.actor,
            budget_usd=budget_usd,
            state=TaskState.AWAITING_APPROVAL,
            payload={
                "source": "mcp_ingest",
                "ingest_tool": INGEST_TOOL_NAME,
                "task": task.model_dump(),
                **trace,
            },
        )
        db.add(record)
        await db.flush()
        for link in task.evidence:
            db.add(
                EvidenceRecord(
                    task_id=record.id,
                    source_uri=link.ref[:512],
                    classification=link.kind[:50].upper(),
                    excerpt=link.note,
                )
            )
        await db.flush()
        # Commit before replying: get_db's deferred commit runs after the
        # response is sent, so without this a follow-up read (or the human
        # gate hitting /v1/tasks/{id}/transition) could miss the write.
        await db.commit()
        await db.refresh(record)

        await _broadcast_task_state(TaskResponse.model_validate(record), previous_state=None)
        return {
            "task_id": record.id,
            "state": record.state.value,
            "owner": record.owner,
            "budget_usd": record.budget_usd,
            "evidence_links": len(task.evidence),
            "trace_id": trace.get("trace_id"),
            "detail": "accepted into awaiting_approval — a human holding approve_tier3 "
            "must transition it via /v1/tasks/{id}/transition",
        }

    server.register_tool(
        INGEST_TOOL_NAME,
        "File a governed engineering task on Keelway's ledger. The task lands in "
        "awaiting_approval — the P-10 human gate must approve it before it can run. "
        "Pass the bridge's `task` object (artifact_id, org_id, kind, title, body, "
        "product, attrs, evidence[]); it is stored verbatim with its evidence chain.",
        {
            "type": "object",
            "properties": {
                "task": {
                    "type": "object",
                    "description": "Bridge task payload — artifact identity, spec body, attrs, and evidence links.",
                    "required": ["artifact_id", "org_id", "kind", "title"],
                    "properties": {
                        "artifact_id": {"type": "string"},
                        "org_id": {"type": "string"},
                        "kind": {"type": "string"},
                        "title": {"type": "string", "minLength": 3, "maxLength": 255},
                        "body": {"type": "string"},
                        "product": {"type": "string"},
                        "attrs": {"type": "object"},
                        "evidence": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "kind": {"type": "string"},
                                    "ref": {"type": "string"},
                                    "note": {"type": "string"},
                                    "verified_at": {"type": "string"},
                                },
                                "required": ["ref"],
                            },
                        },
                    },
                },
                "budget_usd": {
                    "type": "number",
                    "description": f"Requested task budget in USD (guardrail: <= {settings.max_cost_per_task_usd})",
                },
            },
            "required": ["task"],
        },
        create_task,
    )
    return server


async def _handle(server: MCPProtocolServer, message: Any) -> Optional[Dict[str, Any]]:
    try:
        return await server.handle_jsonrpc_request(message)
    except Exception:  # one bad message must not end the session
        logger.exception("mcp ingest: internal error handling message")
        req_id = message.get("id") if isinstance(message, dict) else None
        return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32603, "message": "Internal error"}}


@router.post("/mcp", include_in_schema=True)
async def mcp_ingest(
    request: Request,
    db: AsyncSession = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> Response:
    """Streamable-HTTP MCP transport: single or batched JSON-RPC messages.

    Notifications (messages without ``id``) receive ``202 Accepted`` with an
    empty body, per the streamable-HTTP transport contract.
    """
    content_length = request.headers.get("content-length")
    if content_length is not None and int(content_length) > _MAX_BODY_BYTES:
        return JSONResponse(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            content={
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32600, "message": "Request body exceeds 2 MiB limit"},
            },
        )
    try:
        body = await request.json()
    except Exception:
        return JSONResponse(
            content={
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32700, "message": "Parse error"},
            }
        )

    server = _build_ingest_server(request, db, principal)
    if isinstance(body, list):
        replies = [r for r in [await _handle(server, m) for m in body] if r is not None]
        if not replies:
            return Response(status_code=status.HTTP_202_ACCEPTED)
        return JSONResponse(replies)
    reply = await _handle(server, body)
    if reply is None:
        return Response(status_code=status.HTTP_202_ACCEPTED)
    return JSONResponse(reply)
