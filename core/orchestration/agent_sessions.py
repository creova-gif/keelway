"""
Persistent agent session snapshots for recoverable execution state.

Agent loops are process-local; this module writes a declarative snapshot of each
loop to ``<workspace>/.keelway/sessions/<task_id>.json`` on every publish so a
paused or mid-plan run survives a server restart. Snapshots never contain
runtime objects (policy engines, quorum services, command runners, guards) —
only the state needed to rebuild the loop. Flight recorder tapes remain the
cryptographic source of truth for events; the session file is the resumable
snapshot and must never be treated as an approval itself.
"""

import json
import os
import re
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from core.api.approval_relay import fingerprint
from core.config import legacy_aware
from core.orchestration.flight_recorder import FlightEvent, FlightRecorder
from core.security.redact import redact_payload

SESSIONS_DIR = legacy_aware(Path(".keelway/sessions"), Path(".kora/sessions"))
RECORDINGS_DIR = legacy_aware(Path(".keelway/recordings"), Path(".kora/recordings"))
SCHEMA_VERSION = 1

# AgentLoopStatus values after which a run cannot be resumed.
TERMINAL_STATUSES = {"completed", "failed", "cancelled"}

_TASK_ID_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,243}$")


def _session_path(task_id: str) -> Path:
    if not task_id or not _TASK_ID_PATTERN.fullmatch(task_id) or ".." in task_id:
        raise ValueError(f"Invalid agent session task_id: {task_id!r}")
    return SESSIONS_DIR / f"{task_id}.json"


def pending_fingerprint(pending: Dict[str, Any]) -> str:
    """Fingerprint over the redacted pending call, matching what the flight tape stores."""
    redacted, _ = redact_payload(pending)
    return fingerprint(redacted if isinstance(redacted, dict) else pending)


def snapshot_agent(agent: Any) -> Dict[str, Any]:
    """Build the declarative session snapshot for a live AutonomousAgentLoop."""
    state = agent.get_state()
    pending = state.get("pending_approval")

    manifest_block: Optional[Dict[str, Any]] = None
    guard = getattr(agent, "guard", None)
    if guard is not None and getattr(guard, "manifest", None) is not None:
        manifest_block = {
            "manifest_json": guard.manifest.model_dump(mode="json", by_alias=True, exclude_none=True),
            "digest": guard.manifest_digest,
            "signed": bool(getattr(guard, "signed", False)),
        }

    policy_engine = getattr(agent, "policy_engine", None)
    quorum_service = getattr(agent, "quorum_service", None)

    existing: Dict[str, Any] = {}
    try:
        prior = load_session(agent.task_id)
        if prior:
            existing = prior
    except Exception:
        existing = {}

    return {
        "version": SCHEMA_VERSION,
        "task_id": agent.task_id,
        "created_at": existing.get("created_at") or time.time(),
        "updated_at": time.time(),
        "state": state,
        "pending_approval_fingerprint": pending_fingerprint(pending) if pending else None,
        "manifest": manifest_block,
        "resume": {
            "policy": state.get("policy"),
            "policy_version": getattr(policy_engine, "policy_id", None),
            "governed": policy_engine is not None,
            "environment": getattr(agent, "environment", "internal"),
            "quorum": quorum_service is not None,
            "model_id": getattr(agent, "model_id", None),
            "prompt_version": getattr(agent, "prompt_version", None),
            "actor_id": getattr(agent, "actor_id", "local_engineer"),
        },
    }


def save_session(agent: Any) -> Path:
    """Atomically persist the agent's session snapshot."""
    path = _session_path(agent.task_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = snapshot_agent(agent)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    tmp.write_text(json.dumps(payload, indent=2, default=str), encoding="utf-8")
    os.replace(tmp, path)
    return path


def load_session(task_id: str) -> Optional[Dict[str, Any]]:
    """Load a session snapshot; returns None when absent, raises ValueError on corrupt JSON."""
    path = _session_path(task_id)
    if not path.exists():
        return None
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict) or data.get("version") != SCHEMA_VERSION:
        raise ValueError(f"Unsupported or corrupt agent session file: {path}")
    return data


def list_sessions() -> List[Dict[str, Any]]:
    """All readable session snapshots, newest update first. Corrupt files are skipped."""
    if not SESSIONS_DIR.exists():
        return []
    sessions: List[Dict[str, Any]] = []
    for f in SESSIONS_DIR.glob("*.json"):
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("version") == SCHEMA_VERSION and data.get("task_id"):
                sessions.append(data)
        except Exception:
            continue
    sessions.sort(key=lambda s: s.get("updated_at") or 0, reverse=True)
    return sessions


def is_terminal(snapshot: Dict[str, Any]) -> bool:
    status = ((snapshot.get("state") or {}).get("status") or "").lower()
    return status in TERMINAL_STATUSES


def is_resumable(snapshot: Dict[str, Any]) -> bool:
    """A snapshot can resume when it is not terminal and carries a plan to continue."""
    if is_terminal(snapshot):
        return False
    state = snapshot.get("state") or {}
    return bool(state.get("goal")) and isinstance(state.get("plan"), list) and len(state["plan"]) > 0


def pending_matches_tape(snapshot: Dict[str, Any]) -> bool:
    """True when the stored pending approval is the same call the flight tape last requested.

    Fails closed: a missing/corrupt tape or a fingerprint mismatch means the
    pending call cannot be proven identical, so it must not be restored.
    """
    pending = (snapshot.get("state") or {}).get("pending_approval")
    expected = snapshot.get("pending_approval_fingerprint")
    if not pending or not expected:
        return False
    task_id = snapshot.get("task_id")
    if not task_id:
        return False
    tape_path = RECORDINGS_DIR / f"{task_id}.flight.json"
    try:
        data = json.loads(tape_path.read_text(encoding="utf-8"))
    except Exception:
        return False
    last_pending = None
    for ev in data.get("events", []):
        if ev.get("event_type") in ("approval_requested", "quorum_approval_requested"):
            last_pending = ev.get("payload")
    if not last_pending:
        return False
    # The restored call must equal the tape's last request: stored fingerprint,
    # recomputed fingerprint of the snapshot's pending, and tape fingerprint.
    return expected == pending_fingerprint(pending) == fingerprint(last_pending)


def recorder_from_tape(task_id: str) -> FlightRecorder:
    """A FlightRecorder pre-loaded with the existing tape so new events continue the chain."""
    recorder = FlightRecorder(task_id=task_id)
    tape_path = RECORDINGS_DIR / f"{task_id}.flight.json"
    try:
        data = json.loads(tape_path.read_text(encoding="utf-8"))
    except Exception:
        return recorder
    for ev in data.get("events", []):
        try:
            recorder.events.append(FlightEvent(
                event_index=int(ev["event_index"]),
                event_type=str(ev["event_type"]),
                payload=ev.get("payload") or {},
                timestamp_utc=float(ev.get("timestamp_utc", time.time())),
            ))
        except Exception:
            continue
    recorder.current_index = max((e.event_index for e in recorder.events), default=0)
    try:
        recorder.redactions = int(data.get("redactions", 0))
    except Exception:
        recorder.redactions = 0
    return recorder


def adopt_taped_recorder(agent: Any, task_id: str) -> None:
    """Swap in the tape-seeded recorder, carrying over events recorded during construction."""
    prior = agent.flight_recorder
    seeded = recorder_from_tape(task_id)
    carry = list(prior.events) if prior is not None else []
    agent.flight_recorder = seeded
    for ev in carry:
        seeded.current_index += 1
        seeded.events.append(FlightEvent(
            event_index=seeded.current_index,
            event_type=ev.event_type,
            payload=ev.payload,
            timestamp_utc=ev.timestamp_utc,
        ))
