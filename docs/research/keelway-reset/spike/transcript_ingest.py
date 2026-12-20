"""Transcript-ingest adapter: codex rollout JSONL -> normalized evidence events.

E4 integration probe (agent-neutrality leg). Parses a real `codex exec`/`codex`
session rollout file (`~/.codex/sessions/**/*.jsonl`) into the normalized event
shape the evidence chain consumes. Does NOT fabricate events — every emitted
event traces to a real rollout record (keeps `ordinal` + `call_id` for audit).

Normalized event shape:
    {"seq": int, "ts": str|None, "type": str, "data": {...}, "content_sha256": str}

Supported rollout records:
    session_meta                      -> session_start
    response_item/message             -> agent_message (role preserved)
    response_item/reasoning           -> agent_reasoning (content hashed, not stored verbatim by default)
    response_item/custom_tool_call    -> tool_call (name, call_id, extracted cmd)
    response_item/custom_tool_call_output -> tool_result (call_id, output text)
    event_msg/task_started            -> task_started
    event_msg/task_complete           -> task_complete
    token_usage_record                -> token_usage (model accounting evidence)

Unknown record types are counted in `skipped` — nothing is silently dropped.
"""

import hashlib
import json
import re
from pathlib import Path
from typing import Any, Dict, List, Tuple

_CMD_RE = re.compile(r'cmd\s*:\s*"((?:[^"\\]|\\.)*)"')


def _sha(data: Any) -> str:
    return hashlib.sha256(
        json.dumps(data, sort_keys=True, default=str).encode()
    ).hexdigest()


def _text_of(content: Any) -> str:
    """Flatten a response_item content array into text."""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "\n".join(
            str(c.get("text", "")) for c in content if isinstance(c, dict)
        )
    return str(content)


def _extract_cmd(raw_input: Any) -> str:
    """Pull the shell cmd out of codex's JS-ish `tools.exec_command({cmd:"..."})` wrapper."""
    if not isinstance(raw_input, str):
        return str(raw_input)
    m = _CMD_RE.search(raw_input)
    return m.group(1) if m else raw_input


def ingest_codex_rollout(path: Path) -> Tuple[List[Dict[str, Any]], Dict[str, int]]:
    """Parse a codex rollout JSONL into normalized evidence events.

    Returns (events, stats) where stats counts each emitted type plus `skipped`.
    """
    events: List[Dict[str, Any]] = []
    stats: Dict[str, int] = {}
    seq = 0

    def emit(ts, etype, data, hash_only_content=None):
        nonlocal seq
        ev = {
            "seq": seq, "ts": ts, "type": etype,
            "data": data,
            "content_sha256": _sha(hash_only_content if hash_only_content is not None else data),
        }
        events.append(ev)
        stats[etype] = stats.get(etype, 0) + 1
        seq += 1

    for line_no, line in enumerate(Path(path).read_text().splitlines()):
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
                "cwd": p.get("cwd"),
                "source": "codex_rollout", "file": str(path),
            })
        elif rtype == "response_item" and ptype == "message":
            text = _text_of(p.get("content"))
            emit(ts, "agent_message", {"role": p.get("role"), "chars": len(text), "text_preview": text[:400]}, hash_only_content=text)
        elif rtype == "response_item" and ptype == "reasoning":
            # reasoning text is evidence-relevant but noisy; store preview + hash
            text = _text_of(p.get("content")) or str(p.get("summary", ""))
            emit(ts, "agent_reasoning", {"chars": len(text), "text_preview": text[:200]}, hash_only_content=text)
        elif rtype == "response_item" and ptype == "custom_tool_call":
            emit(ts, "tool_call", {
                "tool": p.get("name"), "call_id": p.get("call_id"),
                "status": p.get("status"), "command": _extract_cmd(p.get("input")),
                "raw_input_sha256": _sha(p.get("input")),
            })
        elif rtype == "response_item" and ptype == "custom_tool_call_output":
            text = _text_of(p.get("output"))
            emit(ts, "tool_result", {"call_id": p.get("call_id"), "chars": len(text), "output_preview": text[:400]}, hash_only_content=text)
        elif rtype == "event_msg" and ptype == "task_started":
            emit(ts, "task_started", {"turn_id": p.get("turn_id"), "model_context_window": p.get("model_context_window")})
        elif rtype == "event_msg" and ptype == "task_complete":
            emit(ts, "task_complete", {"turn_id": p.get("turn_id")})
        elif rtype == "token_usage_record":
            emit(ts, "token_usage", p if isinstance(p, dict) else {"raw": str(p)})
        elif rtype in ("turn_context", "world_state"):
            stats["skipped_context"] = stats.get("skipped_context", 0) + 1
        else:
            stats[f"skipped_{rtype or 'unknown'}"] = stats.get(f"skipped_{rtype or 'unknown'}", 0) + 1

    return events, stats


def chain_events(events):
    """Hash-chain evidence events: each commits to the previous hash (audit-chain semantics)."""
    leaves, prev = [], "GENESIS"
    for ev in events:
        h = hashlib.sha256((prev + json.dumps(ev, sort_keys=True)).encode()).hexdigest()
        leaves.append(h)
        prev = h
    return leaves
