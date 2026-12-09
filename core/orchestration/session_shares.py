"""
Session share tokens for scoped, revocable, read-only observation of agent runs.

A ``SessionShare`` binds a high-entropy token (stored only as a SHA-256 hash) to
one agent ``task_id`` with ``observer`` scope and a mandatory expiry. Share
holders can watch that task's ``agent_loop_updated`` stream — nothing else:
step, approve, cancel, and resume still require a full API principal. Shares are
explicitly local-first: they work with zero remote channels configured, and every
connect, disconnect, and view decision is written to the audit chain.

Records live at ``<workspace>/.keelway/shares/<share_id>.json`` via atomic
rename; ``intervener`` scope is reserved for KEEL-COL-004 and rejected here.
"""

import json
import os
import re
import secrets
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from core.config import legacy_aware
from core.security.auth import hash_token

SHARES_DIR = legacy_aware(Path(".keelway/shares"), Path(".kora/shares"))
SCHEMA_VERSION = 1
SHARE_SCOPES = {"observer"}  # "intervener" arrives with KEEL-COL-004
DEFAULT_TTL_SECONDS = 24 * 60 * 60
MAX_TTL_SECONDS = 30 * 24 * 60 * 60
TOKEN_PREFIX = "ks_"

_TASK_ID_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,243}$")
_SHARE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def _share_path(share_id: str) -> Path:
    if not share_id or not _SHARE_ID_PATTERN.fullmatch(share_id):
        raise ValueError(f"Invalid share id: {share_id!r}")
    return SHARES_DIR / f"{share_id}.json"


def _now() -> float:
    return time.time()


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()


def create_share(
    task_id: str,
    *,
    scope: str = "observer",
    ttl_seconds: Optional[int] = None,
    created_by: str = "local",
    space_id: Optional[str] = None,
    label: Optional[str] = None,
) -> Dict[str, Any]:
    """Create a share record and return ``{"share": record, "token": raw_token}``.

    The raw token is returned exactly once and never persisted — only its
    SHA-256 hash is stored. ``expires_at`` is mandatory.
    """
    if not task_id or not _TASK_ID_PATTERN.fullmatch(task_id) or ".." in task_id:
        raise ValueError(f"Invalid agent session task_id: {task_id!r}")
    if scope not in SHARE_SCOPES:
        raise ValueError(f"Unsupported share scope '{scope}'; only 'observer' is available.")
    ttl = DEFAULT_TTL_SECONDS if ttl_seconds is None else int(ttl_seconds)
    if ttl <= 0 or ttl > MAX_TTL_SECONDS:
        raise ValueError(f"Share TTL must be between 1 and {MAX_TTL_SECONDS} seconds.")

    share_id = secrets.token_urlsafe(16)
    token = TOKEN_PREFIX + secrets.token_urlsafe(32)
    now = _now()
    record = {
        "version": SCHEMA_VERSION,
        "share_id": share_id,
        "task_id": task_id,
        "space_id": space_id,
        "scope": scope,
        "label": label,
        "token_hash": hash_token(token),
        "created_by": created_by,
        "created_at": now,
        "expires_at": now + ttl,
        "revoked_at": None,
    }
    _write_share(record)
    return {"share": record, "token": token}


def _write_share(record: Dict[str, Any]) -> None:
    path = _share_path(str(record["share_id"]))
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    tmp.write_text(json.dumps(record, indent=2, default=str), encoding="utf-8")
    os.replace(tmp, path)


def load_share(share_id: str) -> Optional[Dict[str, Any]]:
    path = _share_path(share_id)
    if not path.exists():
        return None
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("version") != SCHEMA_VERSION:
        raise ValueError(f"Unsupported or corrupt session share file: {path}")
    return data


def list_shares(task_id: Optional[str] = None) -> List[Dict[str, Any]]:
    """All share records (token hashes stripped of utility — hash only), newest first."""
    if not SHARES_DIR.exists():
        return []
    shares: List[Dict[str, Any]] = []
    for f in SHARES_DIR.glob("*.json"):
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("version") == SCHEMA_VERSION and data.get("share_id"):
                if task_id is None or data.get("task_id") == task_id:
                    shares.append(data)
        except Exception:
            continue
    shares.sort(key=lambda s: s.get("created_at") or 0, reverse=True)
    return shares


def find_share_by_token(token: Optional[str]) -> Optional[Dict[str, Any]]:
    """Resolve a raw share token to its record, or None. Only live (unexpired,
    unrevoked) shares resolve — callers still re-check ``is_valid`` per event."""
    if not token or not token.startswith(TOKEN_PREFIX):
        return None
    digest = hash_token(token)
    for share in list_shares():
        if share.get("token_hash") == digest:
            return share
    return None


def is_valid(share: Dict[str, Any]) -> bool:
    """Fail-closed validity: not revoked and not expired."""
    if share.get("revoked_at") is not None:
        return False
    expires_at = share.get("expires_at")
    try:
        return expires_at is not None and float(expires_at) > _now()
    except (TypeError, ValueError):
        return False


def revoke_share(share_id: str) -> Optional[Dict[str, Any]]:
    """Mark a share revoked; returns the updated record or None if unknown."""
    share = load_share(share_id)
    if share is None:
        return None
    if share.get("revoked_at") is None:
        share["revoked_at"] = _now()
        _write_share(share)
    return share


def share_public_view(share: Dict[str, Any]) -> Dict[str, Any]:
    """API-safe view: never exposes the token hash."""
    return {
        "share_id": share.get("share_id"),
        "task_id": share.get("task_id"),
        "space_id": share.get("space_id"),
        "scope": share.get("scope"),
        "label": share.get("label"),
        "created_by": share.get("created_by"),
        "created_at": _iso(float(share.get("created_at") or 0)),
        "expires_at": _iso(float(share.get("expires_at") or 0)),
        "revoked_at": _iso(float(share["revoked_at"])) if share.get("revoked_at") else None,
        "active": is_valid(share),
    }
