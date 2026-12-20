"""Transcript ingest — real-format parsing + DLP scrub invariant (codex + claude)."""
import json
from pathlib import Path

import pytest

from keelway_evidence.transcripts import ingest
from keelway_evidence.transcripts.codex import _extract_cmd

FIXTURE = Path(__file__).parent / "fixtures" / "codex_rollout.jsonl"
CLAUDE_FIXTURE = Path(__file__).parent / "fixtures" / "claude_session.jsonl"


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


# --- claude-code adapter ---------------------------------------------------

def test_claude_ingest_emits_typed_events():
    events, stats = ingest("claude", CLAUDE_FIXTURE)
    assert stats["session_start"] == 1
    assert stats["tool_call"] == 3          # Read + Bash + Edit
    assert stats["tool_result"] == 3
    assert stats["agent_message"] == 3      # 1 user + 2 assistant text
    assert stats["agent_reasoning"] == 1    # thinking block
    assert stats["token_usage"] == 2        # one per assistant record
    assert stats["task_complete"] == 1      # synthesized at transcript end
    assert stats["skipped_queue-operation"] == 1
    assert stats["skipped_system"] == 1
    assert [e["seq"] for e in events] == list(range(len(events)))


def test_claude_session_start_carries_provenance():
    events, _ = ingest("claude", CLAUDE_FIXTURE)
    s = events[0]
    assert s["type"] == "session_start"
    assert s["data"]["session_id"] == "s-111"
    assert s["data"]["cwd"] == "/Users/x/proj"
    assert s["data"]["git_branch"] == "feat/x"
    assert s["data"]["source"] == "claude_code"


def test_claude_tool_call_links_result_by_call_id():
    events, _ = ingest("claude", CLAUDE_FIXTURE)
    calls = {e["data"]["call_id"]: e for e in events if e["type"] == "tool_call"}
    results = [e for e in events if e["type"] == "tool_result"]
    assert calls["toolu_02"]["data"]["tool"] == "Bash"
    assert calls["toolu_02"]["data"]["command"] == "pytest test_lock.py -x --tb=short"
    assert {r["data"]["call_id"] for r in results} == {"toolu_01", "toolu_02", "toolu_03"}


def test_claude_real_session_smoke():
    """Adapter holds on a real on-disk session shape if present (skip otherwise)."""
    real = Path.home() / ".claude/projects/-Users-justinmafie/e97d834b-a43f-4317-b522-371a20583e59.jsonl"
    if not real.exists():
        pytest.skip("no real claude session on this machine")
    events, stats = ingest("claude", real)
    assert len(events) > 100
    assert stats["tool_call"] > 0 and stats["tool_result"] > 0
    assert stats["session_start"] == 1
