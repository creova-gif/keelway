"""
Deterministic tape replay verification for Keelway flight-recorder tapes.

Re-executes the recorded tool calls on a sealed tape against a fresh workspace
and compares replayed results to the recorded ones. Only tools whose outputs
are pure functions of workspace state are replayable; environment-dependent
tools (shell commands, codebase search, model calls) are reported honestly as
``skipped_not_replayable`` rather than silently treated as verified.

Tapes that fail their SHA-256 integrity check are never replayed.
"""

import asyncio
import json
from pathlib import Path
from typing import Any, Dict, List

from core.orchestration.agent_loop import AutonomousAgentLoop
from core.orchestration.flight_recorder import FlightPlayer
from core.storage.workspace_fs import WorkspaceFilesystem

# Tools whose results depend only on workspace filesystem state and arguments.
REPLAYABLE_TOOLS = frozenset({"read_file", "write_file", "edit_file", "list_dir"})

# Result fields that legitimately differ between the original run and replay
# (wall-clock mtimes, absolute paths under a different replay root, timings).
VOLATILE_KEYS = frozenset({
    "modified",
    "absolute_path",
    "duration_ms",
    "timestamp_utc",
    "recorded_at",
})


def _strip_volatile(obj: Any) -> Any:
    """Recursively removes volatile fields so results can be compared."""
    if isinstance(obj, dict):
        return {k: _strip_volatile(v) for k, v in obj.items() if k not in VOLATILE_KEYS}
    if isinstance(obj, list):
        return [_strip_volatile(v) for v in obj]
    return obj


def _normalize_result(result: Any, replay_root: Path) -> Any:
    """Normalizes a tool result for cross-workspace comparison.

    Beyond volatile fields, ``list_dir`` (``get_file_tree``) embeds the
    absolute workspace root path and the root directory's basename; both are
    rebound to the replay root so trees from different roots compare equal.
    """
    norm = _strip_volatile(json.loads(json.dumps(result, default=str)))
    if isinstance(norm, dict) and "root" in norm and "tree" in norm:
        norm.pop("root", None)
        norm["name"] = replay_root.name
        tree = norm.get("tree")
        if isinstance(tree, dict):
            tree["name"] = replay_root.name
    return norm


def _build_replay_loop(replay_root: Path) -> AutonomousAgentLoop:
    """Agent loop over a fresh workspace used only for its registered tool handlers."""
    return AutonomousAgentLoop(
        task_id="tape-replay",
        workspace_fs=WorkspaceFilesystem(root_dir=str(replay_root)),
        record_flight=False,
    )


async def _replay_events(
    events: List[Dict[str, Any]],
    replay_root: Path,
) -> List[Dict[str, Any]]:
    loop = _build_replay_loop(replay_root)
    verdicts: List[Dict[str, Any]] = []
    for ev in events:
        event_type = ev.get("event_type", "")
        if not event_type.startswith("tool:"):
            continue
        tool_name = event_type.split(":", 1)[1]
        payload = ev.get("payload") or {}
        tool = loop.tools.get(tool_name)
        if tool_name not in REPLAYABLE_TOOLS or tool is None:
            verdicts.append({
                "event_index": ev.get("event_index"),
                "tool": tool_name,
                "status": "skipped_not_replayable",
            })
            continue
        arguments = payload.get("arguments") or {}
        recorded = payload.get("result")
        try:
            replayed = await tool.handler(dict(arguments))
        except Exception as exc:  # noqa: BLE001 - replay must report, not crash
            verdicts.append({
                "event_index": ev.get("event_index"),
                "tool": tool_name,
                "status": "replay_error",
                "error": str(exc),
            })
            continue
        normalized_replayed = _normalize_result(replayed, replay_root)
        normalized_recorded = _normalize_result(recorded, replay_root)
        verdicts.append({
            "event_index": ev.get("event_index"),
            "tool": tool_name,
            "status": "match" if normalized_replayed == normalized_recorded else "mismatch",
            "recorded": normalized_recorded,
            "replayed": normalized_replayed,
        })
    return verdicts


async def areplay_tape(tape_path: Path, replay_root: Path) -> Dict[str, Any]:
    """Verify tape integrity, then re-execute replayable tool events.

    Returns a report dict; ``status`` is ``integrity_failed`` when the tape
    seal does not match (replay is refused), otherwise ``completed`` with
    per-event verdicts and summary counts.
    """
    tape_path = Path(tape_path)
    replay_root = Path(replay_root)
    replay_root.mkdir(parents=True, exist_ok=True)

    player = FlightPlayer(tape_path)
    valid, calculated, claimed = player.verify_integrity()
    if not valid:
        return {
            "status": "integrity_failed",
            "task_id": player.task_id,
            "tape_sha256_calculated": calculated,
            "tape_sha256_claimed": claimed,
            "verdicts": [],
        }

    events = player.replay_all()
    verdicts = await _replay_events(events, replay_root)
    counts: Dict[str, int] = {}
    for v in verdicts:
        counts[v["status"]] = counts.get(v["status"], 0) + 1
    replayable_total = sum(counts.get(s, 0) for s in ("match", "mismatch", "replay_error"))
    return {
        "status": "completed",
        "task_id": player.task_id,
        "tape_sha256": claimed,
        "event_count": len(events),
        "verdicts": verdicts,
        "counts": counts,
        "all_replayable_matched": replayable_total > 0 and counts.get("match", 0) == replayable_total,
    }


def replay_tape(tape_path: Path, replay_root: Path) -> Dict[str, Any]:
    """Synchronous wrapper around :func:`areplay_tape`."""
    return asyncio.run(areplay_tape(tape_path, replay_root))
