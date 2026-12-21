"""Claude Code session JSONL -> normalized evidence events.

Parses `~/.claude/projects/<cwd-slug>/<session>.jsonl` transcripts into the
evidence event shape. Real-format mapping (verified against 1,190 on-disk
sessions, incl. an 8,393-line production session):

  assistant.content[]: tool_use -> tool_call | text -> agent_message |
                       thinking -> agent_reasoning; message.usage -> token_usage
  user.content:  str -> agent_message(role=user) | tool_result[] -> tool_result
  session/meta:  sessionId/cwd/gitBranch/version -> session_start (first seen)
  meta types (attachment, queue-operation, api-request*, bridge-session,
  last-prompt, atis-latch, custom-title, agent-name, mode, file-history-*,
  tools-used, cost-state, system hooks) -> counted under skipped_*

Stored text is DLP-scrubbed (keelway invariant); `content_sha256` commits to
the RAW content for forensic binding — verification needs only the hash.
Sidechain (subagent) events are preserved with `sidechain: true`.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any, Dict, List, Tuple

from ..dlp import LocalDLPSanitizer

_META_TYPES = {
    "queue-operation", "attachment", "last-prompt", "atis-latch", "custom-title",
    "api-request-shape", "api-request-blob", "api-request", "bridge-session",
    "agent-name", "mode", "file-history-snapshot", "file-history-delta",
    "tools-used", "cost-state", "system",
}


def _sha(data: Any) -> str:
    return hashlib.sha256(json.dumps(data, sort_keys=True, default=str).encode()).hexdigest()


def _result_text(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "\n".join(str(c.get("text", "")) for c in content if isinstance(c, dict))
    return str(content)


def _tool_input_preview(tool: str, raw_input: Any) -> str:
    if isinstance(raw_input, dict) and isinstance(raw_input.get("command"), str):
        return raw_input["command"]
    return json.dumps(raw_input, default=str)


def ingest(path) -> Tuple[List[Dict[str, Any]], Dict[str, int]]:
    """Parse a claude-code session JSONL into normalized evidence events.

    Returns (events, stats); stats counts each emitted type plus `skipped_*`.
    """
    path = Path(path)
    events: List[Dict[str, Any]] = []
    stats: Dict[str, int] = {}
    seq = 0
    last_ts = None
    session_started = False

    def emit(ts, etype, data, raw_content=None):
        nonlocal seq, last_ts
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
        last_ts = ts or last_ts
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
        sidechain = bool(rec.get("isSidechain"))

        if not session_started and rtype in ("user", "assistant") and rec.get("sessionId"):
            emit(ts, "session_start", {
                "session_id": rec.get("sessionId"), "cwd": rec.get("cwd"),
                "git_branch": rec.get("gitBranch"), "version": rec.get("version"),
                "user_type": rec.get("userType"), "source": "claude_code",
            })
            session_started = True

        if rtype in _META_TYPES or rtype is None:
            stats[f"skipped_{rtype or 'unknown'}"] = stats.get(f"skipped_{rtype or 'unknown'}", 0) + 1
            continue

        msg = rec.get("message") if isinstance(rec.get("message"), dict) else {}
        content = msg.get("content")

        if rtype == "assistant":
            emitted_any = False
            if isinstance(content, list):
                for block in content:
                    if not isinstance(block, dict):
                        continue
                    btype = block.get("type")
                    if btype == "tool_use":
                        preview, n = LocalDLPSanitizer.scrub(
                            _tool_input_preview(block.get("name"), block.get("input")))
                        emit(ts, "tool_call", {
                            "tool": block.get("name"), "call_id": block.get("id"),
                            "command": preview[:400], "command_redactions": n,
                            "sidechain": sidechain, "uuid": rec.get("uuid"),
                        }, raw_content=block.get("input"))
                        emitted_any = True
                    elif btype == "text":
                        emit(ts, "agent_message", {"role": "assistant", "sidechain": sidechain},
                             raw_content=block.get("text"))
                        emitted_any = True
                    elif btype == "thinking":
                        emit(ts, "agent_reasoning", {"sidechain": sidechain},
                             raw_content=block.get("thinking"))
                        emitted_any = True
            usage = msg.get("usage")
            if isinstance(usage, dict) and usage.get("output_tokens") is not None:
                emit(ts, "token_usage", {
                    "input_tokens": usage.get("input_tokens"),
                    "output_tokens": usage.get("output_tokens"),
                    "cache_read_input_tokens": usage.get("cache_read_input_tokens"),
                    "cache_creation_input_tokens": usage.get("cache_creation_input_tokens"),
                })
                emitted_any = True
            if not emitted_any:
                stats["skipped_assistant_empty"] = stats.get("skipped_assistant_empty", 0) + 1
        elif rtype == "user":
            if isinstance(content, str):
                emit(ts, "agent_message", {"role": "user", "sidechain": sidechain},
                     raw_content=content)
            elif isinstance(content, list):
                for block in content:
                    if not isinstance(block, dict):
                        continue
                    if block.get("type") == "tool_result":
                        emit(ts, "tool_result", {
                            "call_id": block.get("tool_use_id"),
                            "is_error": bool(block.get("is_error")),
                            "sidechain": sidechain,
                        }, raw_content=_result_text(block.get("content")))
                    elif block.get("type") == "text":
                        emit(ts, "agent_message", {"role": "user", "sidechain": sidechain},
                             raw_content=block.get("text"))
        else:
            stats[f"skipped_{rtype}"] = stats.get(f"skipped_{rtype}", 0) + 1

    if events:
        emit(last_ts, "task_complete", {
            "synthesized": "adapter_end_of_transcript",
            "events_emitted": len(events),
        })
    return events, stats
