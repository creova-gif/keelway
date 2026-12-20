"""Codex rollout ingest — real-format parsing + DLP scrub invariant."""
import json
from pathlib import Path

import pytest

from keelway_evidence.transcripts import ingest
from keelway_evidence.transcripts.codex import _extract_cmd

FIXTURE = Path(__file__).parent / "fixtures" / "codex_rollout.jsonl"


def test_ingest_emits_typed_events():
    events, stats = ingest("codex", FIXTURE)
    assert stats["session_start"] == 1
    assert stats["tool_call"] == 2
    assert stats["tool_result"] == 2
    assert stats["task_started"] == 1 and stats["task_complete"] == 1
    assert stats["agent_message"] == 1 and stats["agent_reasoning"] == 1
    assert len(events) == 9
    assert [e["seq"] for e in events] == list(range(9))


def test_tool_call_command_extracted():
    events, _ = ingest("codex", FIXTURE)
    calls = [e for e in events if e["type"] == "tool_call"]
    assert calls[0]["data"]["command"] == "cat app.py"
    assert calls[1]["data"]["command"] == "pytest tests/ -x"
    assert calls[0]["data"]["call_id"] == "call_1"


def test_dlp_scrubs_secret_from_stored_preview():
    """Fixture embeds sk-live-abc123secret in the user message — must not appear."""
    events, _ = ingest("codex", FIXTURE)
    msgs = [e for e in events if e["type"] == "agent_message"]
    assert "sk-live-abc123secret" not in json.dumps(msgs[0]["data"])
    assert "[REDACTED_SECRET]" in msgs[0]["data"]["text_preview"]
    assert msgs[0]["data"]["dlp_redactions"] >= 1


def test_content_hash_commits_raw():
    """content_sha256 binds the raw (unscrubbed) content — forensic anchor."""
    events, _ = ingest("codex", FIXTURE)
    for e in events:
        assert len(e["content_sha256"]) == 64


def test_extract_cmd_passthrough_non_wrapper():
    assert _extract_cmd("plain string") == "plain string"
    assert _extract_cmd(123) == "123"


def test_unknown_format_rejected():
    with pytest.raises(ValueError, match="unsupported transcript format"):
        ingest("not-a-format", FIXTURE)
