"""Durable artifact registry derived from flight-recorder tapes (KEEL-COMP-001 WS-D).

Artifacts are the files an agent run produced. Rather than a separate write
path, this module *derives* the registry from the hash-chained tape: every
``tool:write_file`` / ``tool:edit_file`` event contributes the file it
touched, content-hashed at sync time. One record per ``(task_id, path)``
tracks the current SHA-256, size, revision count, and the tape event indexes
that produced it.

Honest boundary: only file-mutating workspace tools are covered. Shell
commands, model outputs, and external side effects are not artifacts here.
"""

import hashlib
import json
import os
import re
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from core.config import legacy_aware

ARTIFACTS_DIR = legacy_aware(Path(".keelway/artifacts"), Path(".kora/artifacts"))
RECORDINGS_DIR = legacy_aware(Path(".keelway/recordings"), Path(".kora/recordings"))

ARTIFACT_SCHEMA = "keelway.agent-artifact-registry/v1"
FILE_MUTATING_TOOLS = frozenset({"write_file", "edit_file"})

_TASK_ID_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,243}$")


def _task_index_path(task_id: str) -> Path:
    if not task_id or not _TASK_ID_PATTERN.fullmatch(task_id) or ".." in task_id:
        raise ValueError(f"Invalid agent task_id: {task_id!r}")
    return ARTIFACTS_DIR / f"{task_id}.json"


def _atomic_write(path: Path, payload: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    tmp.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")
    os.replace(tmp, path)


def _load_index(task_id: str) -> Dict[str, Any]:
    path = _task_index_path(task_id)
    if not path.exists():
        return {"schema": ARTIFACT_SCHEMA, "task_id": task_id, "artifacts": {}}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return {"schema": ARTIFACT_SCHEMA, "task_id": task_id, "artifacts": {}}
    if not isinstance(data, dict) or not isinstance(data.get("artifacts"), dict):
        return {"schema": ARTIFACT_SCHEMA, "task_id": task_id, "artifacts": {}}
    data.setdefault("schema", ARTIFACT_SCHEMA)
    return data


def list_artifacts(task_id: str) -> List[Dict[str, Any]]:
    """All registered artifact records for a task, sorted by path."""
    index = _load_index(task_id)
    return [index["artifacts"][k] for k in sorted(index["artifacts"])]


def _file_sha256(path: Path) -> Optional[str]:
    try:
        h = hashlib.sha256()
        with path.open("rb") as fh:
            for chunk in iter(lambda: fh.read(1 << 20), b""):
                h.update(chunk)
        return h.hexdigest()
    except OSError:
        return None


def _resolve_workspace_path(workspace_root: Path, rel: str) -> Optional[Path]:
    """Resolve a tape-recorded path under the workspace; None when unsafe/missing."""
    if not rel or ".." in Path(rel).parts:
        return None
    candidate = (workspace_root / rel)
    try:
        resolved = candidate.resolve()
        resolved.relative_to(workspace_root.resolve())
    except (OSError, ValueError):
        return None
    return resolved if resolved.is_file() else None


def sync_artifacts(task_id: str, workspace_root: Path) -> List[Dict[str, Any]]:
    """Rebuild/refresh the artifact index for a task from its flight tape.

    Idempotent: re-syncing the same tape yields the same index. Files that no
    longer exist keep their last-known record with ``present: false`` — the
    registry records what was produced, not what survives.
    """
    workspace_root = Path(workspace_root)
    index = _load_index(task_id)
    artifacts: Dict[str, Dict[str, Any]] = index["artifacts"]

    tape_path = RECORDINGS_DIR / f"{task_id}.flight.json"
    try:
        tape = json.loads(tape_path.read_text(encoding="utf-8"))
    except Exception:
        tape = {}

    for ev in tape.get("events", []):
        event_type = str(ev.get("event_type") or "")
        if not event_type.startswith("tool:"):
            continue
        tool_name = event_type.split(":", 1)[1]
        if tool_name not in FILE_MUTATING_TOOLS:
            continue
        payload = ev.get("payload") or {}
        args = payload.get("arguments") or {}
        rel = args.get("path")
        if not isinstance(rel, str):
            continue
        target = _resolve_workspace_path(workspace_root, rel)
        event_index = ev.get("event_index")
        now = time.time()

        existing = artifacts.get(rel)
        if target is None:
            # File gone: keep last-known record, mark absent.
            if existing is not None:
                existing["present"] = False
                existing["last_event_index"] = event_index
                existing["updated_at"] = now
            continue

        digest = _file_sha256(target)
        size = target.stat().st_size
        if existing is None:
            artifacts[rel] = {
                "artifact_id": f"art_{hashlib.sha256(f'{task_id}:{rel}'.encode()).hexdigest()[:12]}",
                "task_id": task_id,
                "path": rel,
                "kind": tool_name,
                "sha256": digest,
                "size_bytes": size,
                "present": True,
                "revisions": 1,
                "first_event_index": event_index,
                "last_event_index": event_index,
                "created_at": now,
                "updated_at": now,
            }
        else:
            if existing.get("sha256") != digest:
                existing["revisions"] = int(existing.get("revisions") or 1) + 1
            existing.update({
                "kind": tool_name,
                "sha256": digest,
                "size_bytes": size,
                "present": True,
                "last_event_index": event_index,
                "updated_at": now,
            })

    _atomic_write(_task_index_path(task_id), index)
    return list_artifacts(task_id)
