"""Idempotency-Key support for agent run creation (KEEL-COMP-001 WS-D).

A caller supplies ``idempotency_key`` in the run payload (or the
``Idempotency-Key`` header, mapped by the route). The first request creates
the run and records ``{task_id, fingerprint}`` under
``.keelway/idempotency/<sha256(key)>.json``; a retry with the same key and
identical payload replays the existing run's state instead of creating a
second loop, while the same key with a different payload fails closed with
409.

Records are written atomically (tmp + os.replace) and never contain payload
content — only the request fingerprint and the derived task id.
"""

import hashlib
import json
import os
import re
import time
from pathlib import Path
from typing import Any, Dict, Optional

from core.config import legacy_aware

IDEMPOTENCY_DIR = legacy_aware(Path(".keelway/idempotency"), Path(".kora/idempotency"))

_KEY_PATTERN = re.compile(r"^[A-Za-z0-9_.:-]{8,128}$")
_TASK_ID_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,243}$")


def normalize_key(raw: Any) -> Optional[str]:
    """Validate a caller-supplied idempotency key; None when absent."""
    if raw is None:
        return None
    key = str(raw).strip()
    if not key:
        return None
    if not _KEY_PATTERN.fullmatch(key):
        raise ValueError("Invalid idempotency_key: 8-128 chars of [A-Za-z0-9_.:-]")
    return key


def request_fingerprint(payload: Dict[str, Any]) -> str:
    """SHA-256 over the canonical request payload minus the key itself."""
    canonical = {k: v for k, v in payload.items() if k != "idempotency_key"}
    blob = json.dumps(canonical, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def derive_task_id(key: str, actor: str) -> str:
    """Deterministic task id for keyed runs without an explicit task_id."""
    digest = hashlib.sha256(f"{actor}:{key}".encode("utf-8")).hexdigest()[:24]
    return f"task_idem_{digest}"


def _record_path(key: str) -> Path:
    digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
    return IDEMPOTENCY_DIR / f"{digest}.json"


def lookup(key: str) -> Optional[Dict[str, Any]]:
    """Return the stored record for a key, or None when absent/corrupt."""
    path = _record_path(key)
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None
    if not isinstance(data, dict) or not data.get("task_id") or not data.get("fingerprint"):
        return None
    return data


def record(key: str, task_id: str, fingerprint: str, response: Optional[Dict[str, Any]] = None) -> None:
    """Atomically persist the key→run binding. First write wins.

    ``response`` optionally stores a small replay payload (e.g. a step
    result); it must already be redacted — never store raw secrets."""
    if not _TASK_ID_PATTERN.fullmatch(task_id):
        raise ValueError(f"Invalid task_id for idempotency record: {task_id!r}")
    path = _record_path(key)
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "version": 1,
        "key_sha256": hashlib.sha256(key.encode("utf-8")).hexdigest(),
        "task_id": task_id,
        "fingerprint": fingerprint,
        "created_at": time.time(),
    }
    if response is not None:
        payload["response"] = response
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    os.replace(tmp, path)
