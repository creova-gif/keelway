"""
Token management and audit log API.
"""

import hashlib
import secrets
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, cast

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.config import settings
from core.security.auth import (
    SESSION_COOKIE, SESSION_TTL, Principal, create_api_token, create_pairing_code, current_principal,
    principal_for_token, record_audit, redeem_pairing_code, require, token_from_headers, verify_audit_chain,
)
from core.security.rbac import Permission, Role
from core.storage.database import get_db
from core.storage.models import ApiTokenRecord, AuditEventRecord

router = APIRouter(tags=["Auth & Audit"])

# Single-use, short-lived tickets for the WebSocket handshake. Keeps the
# session credential out of the WS URL entirely: the browser POSTs here with
# cookie/header auth, then connects with ?ticket= which is consumed once.
_WS_TICKET_TTL_SECONDS = 60.0
_ws_tickets: Dict[str, Tuple[str, float]] = {}


def consume_ws_ticket(ticket: str) -> Optional[str]:
    """Return the credential bound to a live ticket and burn it. Single-use:
    a second presentation of the same ticket yields None."""
    now = time.monotonic()
    expired = [k for k, (_, exp) in _ws_tickets.items() if exp <= now]
    for k in expired:
        _ws_tickets.pop(k, None)
    entry = _ws_tickets.pop(ticket, None)
    if entry is None or entry[1] <= now:
        return None
    return entry[0]


class TokenCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    role: Role = Role.ENGINEER


class TokenResponse(BaseModel):
    id: str
    name: str
    role: Role
    created_at: datetime
    last_used_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class PairingCodeResponse(BaseModel):
    code: str = Field(..., description="Single use; only its hash is stored")
    expires_at: datetime


class PairRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=200)
    device_name: str = Field("phone", min_length=1, max_length=60)


class PairedTokenResponse(BaseModel):
    token: str
    role: Role
    expires_at: datetime


class SessionExchangeRequest(BaseModel):
    token: str = Field(..., min_length=1, max_length=512)


class SessionExchangeResponse(BaseModel):
    token: str = Field(..., description="Short-lived session token; shown once")
    actor: str
    role: Role
    expires_at: datetime


class TokenCreatedResponse(TokenResponse):
    token: str = Field(..., description="Shown once; only its hash is stored")


class AuditEventResponse(BaseModel):
    seq: int
    timestamp: str
    actor: str
    role: str
    action: str
    resource: str
    allowed: bool
    prev_hash: str
    entry_hash: str

    model_config = {"from_attributes": True}


def _runtime_fingerprint() -> str:
    """Stable per-install identifier for the pairing ceremony.

    sha256 of the resolved workspace root, truncated for display. Both sides of a
    pairing (desktop panel and paired phone) read the same value from whoami so the
    operator can confirm the phone is talking to *this* runtime.
    """
    return hashlib.sha256(str(Path.cwd().resolve()).encode("utf-8")).hexdigest()[:16]


@router.get("/v1/auth/whoami")
async def whoami(principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    return {
        "actor": principal.actor,
        "role": principal.role.value,
        "permissions": principal.permissions,
        "auth_required": settings.auth_required,
        "runtime_fingerprint": _runtime_fingerprint(),
    }


@router.get("/v1/auth/tokens", response_model=List[TokenResponse])
async def list_tokens(
    _: Principal = Depends(require(Permission.MANAGE_KEYS)),
    db: AsyncSession = Depends(get_db),
) -> List[TokenResponse]:
    rows = (await db.execute(select(ApiTokenRecord).order_by(ApiTokenRecord.created_at.desc()))).scalars().all()
    return [TokenResponse.model_validate(r) for r in rows]


@router.post("/v1/auth/tokens", response_model=TokenCreatedResponse, status_code=status.HTTP_201_CREATED)
async def create_token(
    request: TokenCreateRequest,
    _: Principal = Depends(require(Permission.MANAGE_KEYS)),
    db: AsyncSession = Depends(get_db),
) -> TokenCreatedResponse:
    record, token = await create_api_token(db, request.name, request.role)
    return TokenCreatedResponse(**TokenResponse.model_validate(record).model_dump(), token=token)


@router.post("/v1/auth/pairing-codes", response_model=PairingCodeResponse, status_code=status.HTTP_201_CREATED)
async def create_phone_pairing_code(
    _: Principal = Depends(require(Permission.MANAGE_KEYS)),
    db: AsyncSession = Depends(get_db),
) -> PairingCodeResponse:
    record, code = await create_pairing_code(db)
    return PairingCodeResponse(code=code, expires_at=record.expires_at)


@router.post("/v1/auth/pair", response_model=PairedTokenResponse)
async def pair_phone(request: PairRequest, db: AsyncSession = Depends(get_db)) -> PairedTokenResponse:
    """Unauthenticated by design: the single-use code is the credential."""
    redeemed = await redeem_pairing_code(db, request.code.strip(), request.device_name.strip() or "phone")
    if redeemed is None:
        raise HTTPException(status_code=401, detail="Pairing code is invalid, expired or already used. Run `keelway mobile pair` again.")
    record, token = redeemed
    await db.commit()
    await record_audit(Principal(actor=record.name, role=Role.PHONE, token_id=record.id), "phone_paired", f"token {record.id}", True)
    return PairedTokenResponse(token=token, role=Role.PHONE, expires_at=cast(datetime, record.expires_at))


@router.post("/v1/auth/session", response_model=SessionExchangeResponse)
async def exchange_session(
    request: SessionExchangeRequest,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> SessionExchangeResponse:
    """Trade a launch or API token (request body, never a URL) for a short-lived
    session token delivered as an HttpOnly SameSite=Strict cookie.

    The cookie lets header-less clients (WebSocket handshake, SSE/EventSource)
    authenticate without placing credentials in URLs, query strings, history,
    or referrer headers. The returned token may be kept in sessionStorage for
    Authorization-header use and expires with SESSION_TTL.
    """
    principal = await principal_for_token(request.token.strip())
    if principal is None:
        raise HTTPException(status_code=401, detail="Missing or invalid API token.")
    record, token = await create_api_token(
        db, f"session:{principal.actor}", principal.role,
        expires_at=datetime.now(timezone.utc) + SESSION_TTL,
    )
    await db.commit()
    await record_audit(principal, "session_created", f"token {record.id}", True)
    response.set_cookie(
        SESSION_COOKIE, token,
        max_age=int(SESSION_TTL.total_seconds()),
        httponly=True, samesite="strict", path="/",
    )
    return SessionExchangeResponse(
        token=token, actor=principal.actor, role=principal.role,
        expires_at=cast(datetime, record.expires_at),
    )


@router.delete("/v1/auth/session", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_session(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
) -> None:
    """Revoke the session token carried by the keelway_session cookie (logout).

    Possession of the cookie is the capability: only the caller's own session
    record is revoked. Unauthenticated callers simply get a cleared cookie.
    """
    cookie_token = request.cookies.get(SESSION_COOKIE)
    if cookie_token:
        principal = await principal_for_token(cookie_token)
        if principal is not None and principal.token_id is not None:
            record = await db.get(ApiTokenRecord, principal.token_id)
            if record is not None and record.revoked_at is None:
                record.revoked_at = datetime.now(timezone.utc)
                await record_audit(principal, "session_revoked", f"token {record.id}", True)
    response.delete_cookie(SESSION_COOKIE, path="/")


@router.post("/v1/auth/ws-ticket")
async def mint_ws_ticket(
    request: Request,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Mint a single-use 60s ticket for the ``/v1/ws/studio`` handshake.

    Browsers cannot set headers on a WebSocket upgrade, so the session
    cookie alone cannot be re-presented as an explicit credential there —
    but it does ride the handshake automatically. The ticket exists for
    clients that need an explicit query credential without ever placing the
    long-lived session token in a URL. Tickets are single-use and expire in
    60 seconds; presenting one more than once yields nothing.
    """
    token = token_from_headers(request.headers) or ""
    ticket = f"wst_{secrets.token_hex(24)}"
    _ws_tickets[ticket] = (token, time.monotonic() + _WS_TICKET_TTL_SECONDS)
    await record_audit(principal, "ws_ticket_minted", "/v1/ws/studio", True)
    return {"ticket": ticket, "expires_in": int(_WS_TICKET_TTL_SECONDS)}


@router.delete("/v1/auth/tokens/{token_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_token(
    token_id: str,
    _: Principal = Depends(require(Permission.MANAGE_KEYS)),
    db: AsyncSession = Depends(get_db),
) -> None:
    record = await db.get(ApiTokenRecord, token_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Token not found.")
    if record.revoked_at is None:
        record.revoked_at = datetime.now(timezone.utc)


@router.get("/v1/phone/receipts", response_model=List[AuditEventResponse])
async def phone_receipts(
    limit: int = 20,
    _: Principal = Depends(current_principal),
    db: AsyncSession = Depends(get_db),
) -> List[AuditEventResponse]:
    """Read-only tape view for the bridge watch: the most recent sealed audit entries.

    Phones reach this via the PHONE_ROUTES allowlist rather than VIEW_AUDIT_LOGS;
    it returns the same redacted entry fields the audit list exposes, newest first.
    """
    limit = max(1, min(limit, 100))
    rows = (await db.execute(select(AuditEventRecord).order_by(AuditEventRecord.seq.desc()).limit(limit))).scalars().all()
    return [AuditEventResponse.model_validate(r) for r in rows]


@router.get("/v1/audit", response_model=List[AuditEventResponse])
async def list_audit_events(
    limit: int = 100,
    _: Principal = Depends(require(Permission.VIEW_AUDIT_LOGS)),
    db: AsyncSession = Depends(get_db),
) -> List[AuditEventResponse]:
    limit = max(1, min(limit, 500))
    rows = (await db.execute(select(AuditEventRecord).order_by(AuditEventRecord.seq.desc()).limit(limit))).scalars().all()
    return [AuditEventResponse.model_validate(r) for r in rows]


@router.get("/v1/audit/verify")
async def verify_audit(_: Principal = Depends(require(Permission.VIEW_AUDIT_LOGS))) -> Dict[str, Any]:
    return await verify_audit_chain()


@router.get("/v1/audit/export")
async def export_audit(
    download: bool = False,
    _: Principal = Depends(require(Permission.VIEW_AUDIT_LOGS)),
) -> Any:
    """Export the live audit log in portable Keelway Record v1 JSONL format."""
    from fastapi.responses import Response
    from core.security.record_export import export_record

    res = await export_record()
    headers = {"Content-Type": "application/x-ndjson; charset=utf-8"}
    if download:
        headers["Content-Disposition"] = "attachment; filename=keelway-audit.record.jsonl"
    return Response(content=res["text"], media_type="application/x-ndjson", headers=headers)


@router.post("/v1/audit/anchor")
async def anchor_audit_head(
    principal: Principal = Depends(require(Permission.VIEW_AUDIT_LOGS)),
) -> Dict[str, Any]:
    """Create a signed head anchor receipt and git note for the current audit head."""
    from core.security.record_export import create_head_anchor
    from core.security.auth import record_audit
    anchor_data = await create_head_anchor()
    await record_audit(principal, "audit_head_anchored", f"head={anchor_data['head_hash']} entries={anchor_data['entries_count']}", True)
    return anchor_data


@router.get("/v1/audit/anchor")
async def get_audit_head_anchor(
    _: Principal = Depends(require(Permission.VIEW_AUDIT_LOGS)),
) -> Dict[str, Any]:
    """Retrieve the latest signed head anchor for the audit log."""
    from core.security.record_export import create_head_anchor
    return await create_head_anchor()


