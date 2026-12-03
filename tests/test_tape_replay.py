"""M4 — deterministic replay proof for sealed flight-recorder tapes."""

import asyncio
import json
import tempfile
from pathlib import Path

from core.orchestration.agent_loop import AutonomyPolicy, AutonomousAgentLoop
from core.orchestration.tape_replay import areplay_tape, replay_tape
from core.storage.workspace_fs import WorkspaceFilesystem


def _record_tape(workspace: Path, recordings: Path) -> Path:
    """Runs a real agent loop over filesystem tools and returns the sealed tape."""
    async def _run() -> Path:
        agent = AutonomousAgentLoop(
            task_id="m4-replay-proof",
            workspace_fs=WorkspaceFilesystem(root_dir=str(workspace)),
            policy=AutonomyPolicy.AUTONOMOUS,
        )
        agent.flight_recorder.recordings_dir = recordings  # type: ignore[union-attr]
        await agent.execute_tool("write_file", {"path": "a.txt", "content": "alpha\n"})
        await agent.execute_tool("write_file", {"path": "sub/b.txt", "content": "beta gamma\n"})
        await agent.execute_tool("edit_file", {"path": "a.txt", "target": "alpha", "replacement": "ALPHA"})
        await agent.execute_tool("read_file", {"path": "a.txt"})
        await agent.execute_tool("read_file", {"path": "sub/b.txt", "start_line": 1, "end_line": 1})
        await agent.execute_tool("list_dir", {"path": "."})
        agent.flight_recorder.seal_tape()  # type: ignore[union-attr]
        return recordings / "m4-replay-proof.flight.json"

    return asyncio.run(_run())


def test_tape_replay_all_replayable_events_match() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        workspace = tmp_path / "ws"
        workspace.mkdir()
        recordings = tmp_path / "tapes"
        replay_root = tmp_path / "replay"

        tape_path = _record_tape(workspace, recordings)
        assert tape_path.exists()

        report = replay_tape(tape_path, replay_root)
        assert report["status"] == "completed"
        assert report["counts"].get("match") == 6
        assert report["counts"].get("mismatch", 0) == 0
        assert report["counts"].get("replay_error", 0) == 0
        assert report["all_replayable_matched"] is True

        # Replay actually materialized the workspace state.
        assert (replay_root / "a.txt").read_text() == "ALPHA\n"
        assert (replay_root / "sub" / "b.txt").read_text() == "beta gamma\n"


def test_tape_replay_refuses_tampered_tape() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        workspace = tmp_path / "ws"
        workspace.mkdir()
        recordings = tmp_path / "tapes"
        tape_path = _record_tape(workspace, recordings)

        raw = json.loads(tape_path.read_text())
        raw["events"][0]["payload"]["goal"] = "tampered"
        tape_path.write_text(json.dumps(raw))

        report = replay_tape(tape_path, tmp_path / "replay")
        assert report["status"] == "integrity_failed"
        assert report["verdicts"] == []


def test_tape_replay_reports_non_replayable_tools_honestly() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        tmp_path = Path(tmp)
        workspace = tmp_path / "ws"
        workspace.mkdir()
        recordings = tmp_path / "tapes"

        async def _run() -> Path:
            agent = AutonomousAgentLoop(
                task_id="m4-nonreplay",
                workspace_fs=WorkspaceFilesystem(root_dir=str(workspace)),
                policy=AutonomyPolicy.AUTONOMOUS,
            )
            agent.flight_recorder.recordings_dir = recordings  # type: ignore[union-attr]
            await agent.execute_tool("search_codebase", {"query": "alpha"})
            agent.flight_recorder.seal_tape()  # type: ignore[union-attr]
            return recordings / "m4-nonreplay.flight.json"

        tape_path = asyncio.run(_run())
        report = replay_tape(tape_path, tmp_path / "replay")
        assert report["status"] == "completed"
        assert report["counts"].get("skipped_not_replayable") == 1
        assert report["all_replayable_matched"] is False
