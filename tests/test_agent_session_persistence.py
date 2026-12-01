"""KEEL-COL-002: agent session persistence, merged run listing, and explicit resume."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from core.config import settings
from core.main import app
from core.api import routes


def sessions_dir(tmp_path):
    return tmp_path / ".keelway" / "sessions"


def tapes_dir(tmp_path):
    return tmp_path / ".keelway" / "recordings"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    from core.storage.workspace_fs import WorkspaceFilesystem
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "app.py").write_text("print('hi')\n")
    monkeypatch.setattr(routes, "_workspace_fs", WorkspaceFilesystem(root_dir=str(tmp_path)))
    monkeypatch.setattr(routes, "_active_agent_loops", {})
    with TestClient(app) as c:
        yield c


def run(client, task="t1", **extra):
    return client.post("/v1/agent/run", json={
        "task_id": task, "goal": "add a file", "steps": ["write the file", "verify"],
        "policy": "confirm_all", **extra,
    })


def step(client, task, tool, args, step_id="step_1"):
    return client.post(f"/v1/agent/step/{task}", json={
        "tool_name": tool, "arguments": args, "step_id": step_id,
    })


def write_step(client, task="t1"):
    return step(client, task, "write_file", {"path": "out.txt", "content": "hello\n"})


def simulate_restart():
    """Drop every in-memory loop, as a server restart would."""
    routes._active_agent_loops.clear()


def session_file(tmp_path, task):
    return sessions_dir(tmp_path) / f"{task}.json"


def test_run_persists_a_session_snapshot(client, tmp_path):
    assert run(client).status_code == 200
    snap = json.loads(session_file(tmp_path, "t1").read_text())
    assert snap["task_id"] == "t1" and snap["version"] == 1
    assert snap["state"]["status"] == "planning"
    assert snap["state"]["plan"][0]["description"] == "write the file"
    assert snap["resume"]["policy"] == "confirm_all"
    assert snap["pending_approval_fingerprint"] is None


def test_runs_and_status_merge_persisted_sessions_after_restart(client, tmp_path):
    assert run(client).status_code == 200
    simulate_restart()

    runs = client.get("/v1/agent/runs").json()["runs"]
    assert len(runs) == 1
    row = runs[0]
    assert row["task_id"] == "t1" and row["live"] is False
    assert row["resumable"] is True and row["ended"] is False
    assert row["steps_total"] == 2 and row["steps_done"] == 0

    status = client.get("/v1/agent/status/t1").json()
    assert status["persisted"] is True and status["live"] is False
    assert status["resumable"] is True and status["goal"] == "add a file"


def test_status_404_only_when_neither_live_nor_persisted(client):
    assert client.get("/v1/agent/status/nope").status_code == 404
    assert client.post("/v1/agent/resume/nope").status_code == 404


def test_resume_restores_pending_approval_and_approve_executes(client, tmp_path):
    assert run(client).status_code == 200
    paused = write_step(client).json()
    assert paused["step_result"]["status"] == "paused_for_approval"

    snap = json.loads(session_file(tmp_path, "t1").read_text())
    assert snap["state"]["status"] == "awaiting_approval"
    assert snap["state"]["pending_approval"]["tool_name"] == "write_file"
    assert snap["pending_approval_fingerprint"]

    simulate_restart()
    res = client.post("/v1/agent/resume/t1")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["resumed_from"] == "awaiting_approval"
    assert body["pending_restored"] is True
    assert body["agent_state"]["status"] == "awaiting_approval"

    approved = client.post("/v1/agent/approve/t1", json={"approved": True})
    assert approved.status_code == 200, approved.text
    assert approved.json()["approval_result"]["status"] == "success"
    assert (tmp_path / "out.txt").read_text() == "hello\n"

    # The flight tape continued its chain across the restart: session_resumed
    # was appended after the original events, not recorded as a fresh tape.
    tape = json.loads((tapes_dir(tmp_path) / "t1.flight.json").read_text())
    types = [e["event_type"] for e in tape["events"]]
    assert "session_resumed" in types
    assert types.index("session_resumed") > types.index("approval_requested")


def test_resume_without_pending_returns_to_step_driven_idle(client):
    assert run(client).status_code == 200
    simulate_restart()
    res = client.post("/v1/agent/resume/t1")
    assert res.status_code == 200, res.text
    assert res.json()["resumed_from"] == "planning"
    assert res.json()["agent_state"]["status"] == "idle"
    # The loop is usable again: stepping works on the resumed instance.
    assert write_step(client).json()["step_result"]["status"] == "paused_for_approval"


def test_resume_of_terminal_run_is_rejected(client):
    assert run(client).status_code == 200
    client.post("/v1/agent/cancel/t1")
    simulate_restart()
    runs = client.get("/v1/agent/runs").json()["runs"]
    assert runs[0]["ended"] is True and runs[0]["resumable"] is False
    res = client.post("/v1/agent/resume/t1")
    assert res.status_code == 409


def test_resume_rejects_a_tampered_pending_approval(client, tmp_path):
    assert run(client).status_code == 200
    write_step(client)
    simulate_restart()

    # Swap the pending call's arguments but keep the stored fingerprint: the
    # recomputed fingerprint must catch the mismatch against the tape.
    path = session_file(tmp_path, "t1")
    snap = json.loads(path.read_text())
    snap["state"]["pending_approval"]["arguments"]["content"] = "EVIL"
    path.write_text(json.dumps(snap))

    res = client.post("/v1/agent/resume/t1")
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["pending_restored"] is False
    assert body["agent_state"]["status"] == "failed"
    # And the unproven call can never be approved.
    approved = client.post("/v1/agent/approve/t1", json={"approved": True})
    assert approved.json()["approval_result"]["status"] == "no_pending_approval"
    assert not (tmp_path / "out.txt").exists() or (tmp_path / "out.txt").read_text() != "EVIL"


def test_resume_rejects_live_and_unknown_sessions(client):
    assert run(client).status_code == 200
    assert client.post("/v1/agent/resume/t1").status_code == 409
    simulate_restart()
    assert client.post("/v1/agent/resume/ghost").status_code == 404


def test_corrupt_session_file_fails_closed(client, tmp_path):
    assert run(client).status_code == 200
    simulate_restart()
    session_file(tmp_path, "t1").write_text("{not json")
    assert client.get("/v1/agent/status/t1").status_code == 400
    assert client.post("/v1/agent/resume/t1").status_code == 400
    # list_sessions skips the corrupt file rather than crashing the listing.
    runs = client.get("/v1/agent/runs").json()["runs"]
    assert runs == []


def test_manifest_backed_run_resumes_with_guard(client, tmp_path):
    import copy
    example = Path(__file__).resolve().parent.parent / "docs" / "spec" / "examples" / "test-fixer.agent.json"
    data = copy.deepcopy(json.loads(example.read_text()))
    data["tools"] = ["read_file", "write_file", "list_dir"]
    data["permissions"]["commands"] = []
    res = client.post("/v1/agent/run", json={
        "task_id": "m1", "goal": "g", "steps": ["a"], "manifest": data,
    })
    assert res.status_code == 200, res.text
    paused = step(client, "m1", "write_file", {"path": "src/m.txt", "content": "x"})
    assert paused.json()["step_result"]["status"] == "paused_for_approval"

    simulate_restart()
    res = client.post("/v1/agent/resume/m1")
    assert res.status_code == 200, res.text
    assert res.json()["pending_restored"] is True
    agent = routes._active_agent_loops["m1"]
    assert agent.guard is not None and agent.guard.signed is False

    approved = client.post("/v1/agent/approve/m1", json={"approved": True})
    assert approved.json()["approval_result"]["status"] == "success"
    assert (tmp_path / "src" / "m.txt").read_text() == "x"
