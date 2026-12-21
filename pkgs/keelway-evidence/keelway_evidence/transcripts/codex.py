"""Codex CLI rollout JSONL -> normalized evidence events.

Parses `~/.codex/sessions/**/*.jsonl` rollouts into the evidence event shape.
Every emitted event traces to a real rollout record (seq, ts, call_id preserved).
Stored text is DLP-scrubbed (keelway invariant); `content_sha256` commits to the
RAW content for forensic binding — verification needs only the hash.
"""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path
from typing import Any, Dict, List, Tuple

from ..dlp import LocalDLPSanitizer

_CMD_RE = re.compile(r'cmd\s*:\s*"((?:[^"\\]|\\.)*)"')


def _sha(data: Any) -> str:
    return hashlib.sha256(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()


def _text_of(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "\n".join(str(c.get("text", "")) for c in content if isinstance(c, dict))
    return str(content)


def _extract_cmd(raw_input: Any) -> str:
    if not isinstance(raw_input, str):
        return str(raw_input)
    m = _CMD_RE.search(raw_input)
    return m.group(1) if m else raw_input


def ingest(path) -> Tuple[List[Dict[str, Any]], Dict[str, int]]:
    """Parse a codex rollout JSONL into normalized evidence events.

    Returns (events, stats); stats counts each emitted type plus `skipped_*`.
    """
    path = Path(path)
    events: List[Dict[str, Any]] = []
    stats: Dict[str, int] = {}
    seq = 0

    def emit(ts, etype, data, raw_content=None):
        """Append event. If raw_content given: scrub preview into data, hash RAW for binding."""
        nonlocal seq
        content = data
        if raw_content is not None:
            scrubbed, n = LocalDLPSanitizer.scrub(str(raw_content))
            data = {**data, "text_preview": scrubbed[:400], "dlp_redactions": n}
            content = raw_content
        events.append({
            "seq": seq, "ts": ts, "type": etype, "data": data,
            "content_sha256": _sha(content),
        })
        stats[etype] = stats.get(etype, 0) + 1
        seq += 1

    for line in path.read_text().splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            rec = json.loads(line)
        except json.JSONDecodeError:
            stats["skipped_unparseable"] = stats.get("skipped_unparseable", 0) + 1
            continue

        rtype = rec.get("type")
        ts = rec.get("timestamp")
        p = rec.get("payload") or {}
        ptype = p.get("type")

        if rtype == "session_meta":
            emit(ts, "session_start", {
                "session_id": p.get("session_id") or p.get("id"),
                "cwd": p.get("cwd"), "source": "codex_rollout",
            })
        elif rtype == "response_item" and ptype == "message":
            emit(ts, "agent_message", {"role": p.get("role")}, raw_content=_text_of(p.get("content")))
        elif rtype == "response_item" and ptype == "reasoning":
            emit(ts, "agent_reasoning", {}, raw_content=_text_of(p.get("content")) or str(p.get("summary", "")))
        elif rtype == "response_item" and ptype == "custom_tool_call":
            cmd, cmd_redact = LocalDLPSanitizer.scrub(_extract_cmd(p.get("input")))
            emit(ts, "tool_call", {
                "tool": p.get("name"), "call_id": p.get("call_id"),
                "status": p.get("status"), "command": cmd, "command_redactions": cmd_redact,
            }, raw_content=p.get("input"))
        elif rtype == "response_item" and ptype == "custom_tool_call_output":
            emit(ts, "tool_result", {"call_id": p.get("call_id")}, raw_content=_text_of(p.get("output")))
        elif rtype == "event_msg" and ptype == "task_started":
            emit(ts, "task_started", {"turn_id": p.get("turn_id"), "model_context_window": p.get("model_context_window")})
        elif rtype == "event_msg" and ptype == "task_complete":
            emit(ts, "task_complete", {"turn_id": p.get("turn_id")})
        elif rtype == "token_usage_record":
            emit(ts, "token_usage", p if isinstance(p, dict) else {"raw": str(p)})
        elif rtype in ("turn_context", "world_state"):
            stats["skipped_context"] = stats.get("skipped_context", 0) + 1
        elif rtype == "event_msg":
            # event_msg payloads largely duplicate response_item records
            stats["skipped_event_msg_dup"] = stats.get("skipped_event_msg_dup", 0) + 1
        else:
            stats[f"skipped_{rtype or 'unknown'}"] = stats.get(f"skipped_{rtype or 'unknown'}", 0) + 1

    return events, stats
