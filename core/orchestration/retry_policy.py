"""Opt-in retry policy for failed agent runs (KEEL-COMP-001 WS-D).

A retry policy is a per-task record under ``.keelway/retries/<task_id>.json``
that bounds how a *failed* run may be re-attempted: which terminal outcomes
are retryable, the maximum number of attempts, an optional backoff, and
whether retries may be scheduled automatically after a failure publish.

Governance boundary: policies are off by default, retries always go through
the audited ``POST /v1/agent/resume/{task_id}`` path (recorded as a new
``resume`` attempt), and ``completed``/``cancelled`` outcomes are never
retryable. Automatic scheduling is opt-in per task via ``auto_retry``.
"""

import json
import os
import re
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from core.config import legacy_aware
from core.orchestration import attempts

RETRY_DIR = legacy_aware(Path(".keelway/retries"), Path(".kora/retries"))

RETRYABLE_OUTCOMES = ("failed",)
NON_RETRYABLE_OUTCOMES = ("completed", "cancelled")

DEFAULT_POLICY: Dict[str, Any] = {
    "enabled": False,
    "max_attempts": 3,
    "backoff_seconds": 0,
    "retry_on": ["failed"],
    "auto_retry": False,
}

_TASK_ID_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,243}$")


def _policy_path(task_id: str) -> Path:
    if not task_id or not _TASK_ID_PATTERN.fullmatch(task_id) or ".." in task_id:
        raise ValueError(f"Invalid agent task_id: {task_id!r}")
    return RETRY_DIR / f"{task_id}.json"


def _atomic_write(path: Path, payload: Dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    tmp.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")
    os.replace(tmp, path)


def get_policy(task_id: str) -> Dict[str, Any]:
    """Effective policy: stored record merged over defaults."""
    path = _policy_path(task_id)
    policy = dict(DEFAULT_POLICY)
    if path.exists():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                policy.update({k: v for k, v in data.items() if k in policy or k in ("updated_at",)})
        except Exception:
            pass
    return policy


def set_policy(
    task_id: str,
    *,
    enabled: Optional[bool] = None,
    max_attempts: Optional[int] = None,
    backoff_seconds: Optional[float] = None,
    retry_on: Optional[List[str]] = None,
    auto_retry: Optional[bool] = None,
) -> Dict[str, Any]:
    """Merge a partial policy update and persist it atomically."""
    policy = get_policy(task_id)
    if enabled is not None:
        policy["enabled"] = bool(enabled)
    if max_attempts is not None:
        ma = int(max_attempts)
        if not 1 <= ma <= 10:
            raise ValueError("max_attempts must be between 1 and 10")
        policy["max_attempts"] = ma
    if backoff_seconds is not None:
        bs = float(backoff_seconds)
        if not 0 <= bs <= 3600:
            raise ValueError("backoff_seconds must be between 0 and 3600")
        policy["backoff_seconds"] = bs
    if retry_on is not None:
        outcomes = [str(o) for o in retry_on]
        bad = [o for o in outcomes if o in NON_RETRYABLE_OUTCOMES]
        if bad:
            raise ValueError(f"Outcomes {bad} can never be retried")
        policy["retry_on"] = outcomes
    if auto_retry is not None:
        policy["auto_retry"] = bool(auto_retry)
    policy["updated_at"] = time.time()
    _atomic_write(_policy_path(task_id), policy)
    return policy


def attempts_used(task_id: str) -> int:
    """Total recorded attempts for the task (initial + every resume)."""
    return len(attempts.list_attempts(task_id))


def last_outcome(task_id: str) -> Optional[str]:
    """Outcome of the most recent finished attempt, or None."""
    for att in reversed(attempts.list_attempts(task_id)):
        if att.get("outcome"):
            return str(att["outcome"])
    return None


def can_retry(task_id: str) -> "tuple[bool, str]":
    """Whether a retry is currently permitted, with an honest reason."""
    policy = get_policy(task_id)
    if not policy.get("enabled"):
        return False, "retry policy is not enabled for this task"
    outcome = last_outcome(task_id)
    if outcome is None:
        return False, "no finished attempt to retry"
    if outcome in NON_RETRYABLE_OUTCOMES:
        return False, f"outcome '{outcome}' is not retryable"
    if outcome not in (policy.get("retry_on") or []):
        return False, f"outcome '{outcome}' is not in retry_on"
    used = attempts_used(task_id)
    if used >= int(policy.get("max_attempts") or 1):
        return False, f"attempt budget exhausted ({used}/{policy.get('max_attempts')})"
    return True, "ok"
