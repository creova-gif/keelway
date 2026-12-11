"""KEEL-COMP-001 WS-I — local<->cloud device pairing registry.

Devices are remote endpoints (cloud control planes, companion machines,
mobile companions) this local instance has granted scoped, revocable
credentials to. Registration is explicitly outbound-initiated: nothing
here opens a listener or requires inbound firewall access, and every
local function works with zero devices paired.

Each device record binds operator-supplied metadata (name, endpoint,
fingerprint) to a `kw_live_...` scoped API key minted through
`TenantGovernanceEngine.issue_key` — so issuance, hashing-at-rest,
expiry, and revocation ride the same audited credential lifecycle as
every other scoped key, and per-action authorization composes through
`UnifiedPolicyEngine.authorize` with the device's scopes as
``key_scopes``.
"""

from __future__ import annotations

import json
import secrets
import tempfile
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from core.security.tenant_governance import GovernanceError, TenantGovernanceEngine

DEVICE_RECORD_VERSION = 1
DEVICE_TENANT_DEFAULT = "default"
DEVICE_STATUSES = ("active", "revoked")


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _parse_iso(value: Any) -> Optional[datetime]:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value))
    except ValueError:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _iso(dt: Optional[datetime]) -> Optional[str]:
    return dt.isoformat() if dt else None


@dataclass
class DeviceRecord:
    """One paired remote endpoint and the scoped credential it holds."""

    device_id: str
    name: str
    endpoint: Optional[str]
    fingerprint: Optional[str]
    scopes: List[str]
    key_id: str
    key_prefix: str
    tenant_id: str
    status: str = "active"
    created_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None
    last_authorization_at: Optional[datetime] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "device_id": self.device_id,
            "name": self.name,
            "endpoint": self.endpoint,
            "fingerprint": self.fingerprint,
            "scopes": list(self.scopes),
            "key_id": self.key_id,
            "key_prefix": self.key_prefix,
            "tenant_id": self.tenant_id,
            "status": self.status,
            "created_at": _iso(self.created_at),
            "revoked_at": _iso(self.revoked_at),
            "last_authorization_at": _iso(self.last_authorization_at),
        }

    @classmethod
    def from_dict(cls, raw: Dict[str, Any]) -> "DeviceRecord":
        return cls(
            device_id=str(raw["device_id"]),
            name=str(raw["name"]),
            endpoint=raw.get("endpoint"),
            fingerprint=raw.get("fingerprint"),
            scopes=list(raw.get("scopes") or []),
            key_id=str(raw["key_id"]),
            key_prefix=str(raw.get("key_prefix") or ""),
            tenant_id=str(raw.get("tenant_id") or DEVICE_TENANT_DEFAULT),
            status=str(raw.get("status") or "active"),
            created_at=_parse_iso(raw.get("created_at")),
            revoked_at=_parse_iso(raw.get("revoked_at")),
            last_authorization_at=_parse_iso(raw.get("last_authorization_at")),
        )


class DeviceRegistry:
    """Persisted registry of paired devices at ``<workspace>/.keelway/paired_devices.json``.

    The registry never stores raw credentials — only the scoped-key
    `key_id`/`key_prefix` minted through the governance engine. The raw
    `kw_live_...` secret is revealed exactly once at registration.
    """

    def __init__(
        self,
        workspace_root: Any,
        engine: TenantGovernanceEngine,
        now_fn: Callable[[], datetime] = _utc_now,
    ) -> None:
        self.path = Path(workspace_root) / ".keelway" / "paired_devices.json"
        self._engine = engine
        self._now_fn = now_fn
        self._records: Dict[str, DeviceRecord] = {}
        self._load()

    def _load(self) -> None:
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except (FileNotFoundError, json.JSONDecodeError, OSError):
            return
        for raw in data.get("devices") or []:
            try:
                rec = DeviceRecord.from_dict(raw)
            except (KeyError, TypeError, ValueError):
                continue
            self._records[rec.device_id] = rec

    def _save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "version": DEVICE_RECORD_VERSION,
            "devices": [r.to_dict() for r in sorted(self._records.values(), key=lambda r: r.device_id)],
        }
        with tempfile.NamedTemporaryFile(
            "w", dir=self.path.parent, delete=False, encoding="utf-8"
        ) as tmp:
            tmp.write(json.dumps(payload, indent=2))
            tmp_path = Path(tmp.name)
        tmp_path.replace(self.path)

    def register(
        self,
        name: str,
        scopes: List[str],
        *,
        endpoint: Optional[str] = None,
        fingerprint: Optional[str] = None,
        tenant_id: str = DEVICE_TENANT_DEFAULT,
        expires_at: Optional[datetime] = None,
    ) -> Tuple[DeviceRecord, str]:
        """Register a device and mint its scoped credential (one-time reveal)."""
        if not name.strip():
            raise GovernanceError("Device name must be non-empty.", status_code=400)
        meta, raw_key = self._engine.issue_key(
            tenant_id, f"device:{name.strip()}", scopes, expires_at
        )
        rec = DeviceRecord(
            device_id=f"dev_{secrets.token_hex(8)}",
            name=name.strip(),
            endpoint=(endpoint or "").strip() or None,
            fingerprint=(fingerprint or "").strip() or None,
            scopes=list(meta.scopes),
            key_id=meta.key_id,
            key_prefix=meta.key_prefix,
            tenant_id=tenant_id,
            status="active",
            created_at=self._now_fn(),
        )
        self._records[rec.device_id] = rec
        self._save()
        self._engine.audit_log.append(
            tenant_id,
            "device.register",
            "allow",
            f"Registered device '{rec.name}' ({rec.device_id}) scopes={rec.scopes}.",
        )
        return rec, raw_key

    def get(self, device_id: str) -> DeviceRecord:
        rec = self._records.get(device_id)
        if rec is None:
            raise GovernanceError(f"Device '{device_id}' not found.", status_code=404)
        return rec

    def list_devices(self, include_revoked: bool = False) -> List[DeviceRecord]:
        recs = sorted(self._records.values(), key=lambda r: r.created_at or _utc_now())
        if include_revoked:
            return recs
        return [r for r in recs if r.status == "active"]

    def revoke(self, device_id: str) -> DeviceRecord:
        """Revoke a device's credential; the underlying scoped key fails closed."""
        rec = self.get(device_id)
        if rec.status == "revoked":
            return rec
        self._engine.revoke_key(rec.key_id)
        rec.status = "revoked"
        rec.revoked_at = self._now_fn()
        self._save()
        self._engine.audit_log.append(
            rec.tenant_id,
            "device.revoke",
            "allow",
            f"Revoked device '{rec.name}' ({rec.device_id}).",
        )
        return rec

    def mark_authorized(self, device_id: str) -> None:
        rec = self.get(device_id)
        rec.last_authorization_at = self._now_fn()
        self._save()
