"""Durable per-attempt records for agent runs (KEEL-COMP-001 WS-D).

Each execution attempt of an agent task — the initial run and every explicit
resume — gets a first-class record under ``.keelway/attempts/<task_id>/``.
Records are written atomically and carry the attempt sequence number, trigger,
actor, timestamps, and terminal outcome. They never contain prompt or payload
content.

Attempts are *records*, not a retry engine: there is no automatic retry
policy. A resume is an explicit operator action that opens a new attempt.
"""

import json
import os
import re
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from core.config import legacy_aware

ATTEMPTS_DIR = legacy_aware(Path(".keelway/attempts"), Path(".kora/attempts"))

TRIGGERS = ("initial", "resume")
OUTCOMES = ("running", "completed", "failed", "cancelled")

_TASK_ID_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,243}$")


def _task_dir(task_id: str) -> Path:
    if not task_id or not _TASK_ID_PATTERN.fullmatch(task_id) or ".." in task_id:
        raise ValueError(f"Invalid agent task_id: {task_id!r}")
    return ATTEMPTS_DIR / task_id


def _attempt_path(task_id: str, seq: int) -> Path:
    return _task_dir(task_id) / f"{seq:04d}.json"


def _atomic_write(path: Path, payload: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    tmp.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")
    os.replace(tmp, path)


def list_attempts(task_id: str) -> List[Dict[str, Any]]:
    """All attempt records for a task, oldest first. Corrupt files are skipped."""
    tdir = _task_dir(task_id)
    if not tdir.exists():
        return []
    attempts: List[Dict[str, Any]] = []
    for f in sorted(tdir.glob("*.json")):
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("attempt_seq") is not None:
                attempts.append(data)
        except Exception:
            continue
    attempts.sort(key=lambda a: a.get("attempt_seq") or 0)
    return attempts


def open_attempt(task_id: str) -> Optional[Dict[str, Any]]:
    """The most recent attempt still marked ``running``, if any."""
    for attempt in reversed(list_attempts(task_id)):
        if attempt.get("status") == "running":
            return attempt
    return None


def begin_attempt(
    task_id: str,
    *,
    trigger: str = "initial",
    actor_id: Optional[str] = None,
) -> Dict[str, Any]:
    """Open a new attempt record. ``trigger`` is ``initial`` or ``resume``."""
    if trigger not in TRIGGERS:
        raise ValueError(f"Invalid attempt trigger: {trigger!r}")
    prior = list_attempts(task_id)
    seq = len(prior) + 1
    attempt = {
        "schema": "keelway.agent-attempt/v1",
        "task_id": task_id,
        "attempt_seq": seq,
        "attempt_id": f"{task_id}:attempt:{seq}",
        "trigger": trigger,
        "status": "running",
        "actor_id": actor_id,
        "started_at": time.time(),
        "ended_at": None,
        "outcome": None,
    }
    _atomic_write(_attempt_path(task_id, seq), attempt)
    return attempt


def finish_open_attempt(task_id: str, *, outcome: str, detail: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Close the currently-open attempt with a terminal outcome.

    Returns the updated record, or None when no attempt is open. Only
    terminal outcomes close an attempt; non-terminal publishes are ignored.
    """
    if outcome not in ("completed", "failed", "cancelled"):
        return None
    attempt = open_attempt(task_id)
    if attempt is None:
        return None
    attempt["status"] = outcome
    attempt["outcome"] = outcome
    attempt["ended_at"] = time.time()
    if detail:
        attempt["detail"] = detail
    _atomic_write(_attempt_path(task_id, int(attempt["attempt_seq"])), attempt)
    return attempt
