"""Endpoint contract tests for POST /v1/agent/approve/{task_id} (T6).

Covers the reviewer-edited-arguments and deny-reason fields that the P-10
console card now sends through the live path.
"""

import pytest
from fastapi.testclient import TestClient

from core.main import app


@pytest.fixture
def env(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    from core.api import routes
    from core.storage.workspace_fs import WorkspaceFilesystem
    monkeypatch.setattr(routes, "_workspace_fs", WorkspaceFilesystem(root_dir=str(tmp_path)))
    monkeypatch.setattr(routes, "_active_agent_loops", {})
    client = TestClient(app)
    client.__enter__()
    yield client, tmp_path
    client.__exit__(None, None, None)


def _pause_write(client, task="t1", path="note.txt"):
    client.post("/v1/agent/run", json={"task_id": task, "goal": "g", "steps": ["w"]})
    r = client.post(
        f"/v1/agent/step/{task}",
        json={"tool_name": "write_file", "arguments": {"path": path, "content": "hi\n"}, "step_id": "s1"},
    )
    assert r.json()["step_result"]["status"] == "paused_for_approval"


def test_approve_with_edited_arguments_runs_the_edited_call(env):
    client, root = env
    _pause_write(client)
    r = client.post("/v1/agent/approve/t1", json={
        "approved": True,
        "arguments": {"path": "edited.txt", "content": "edited\n"},
    })
    assert r.status_code == 200, r.text
    assert r.json()["approval_result"]["status"] == "success"
    assert (root / "edited.txt").read_text() == "edited\n"
    assert not (root / "note.txt").exists()


def test_arguments_must_be_an_object(env):
    client, _ = env
    _pause_write(client)
    r = client.post("/v1/agent/approve/t1", json={"approved": True, "arguments": "note.txt"})
    assert r.status_code == 400


def test_deny_rejects_arguments_field(env):
    client, _ = env
    _pause_write(client)
    r = client.post("/v1/agent/approve/t1", json={"approved": False, "arguments": {"path": "x"}})
    assert r.status_code == 400


def test_deny_with_reason_records_denial(env):
    client, root = env
    _pause_write(client)
    r = client.post("/v1/agent/approve/t1", json={"approved": False, "reason": "unsafe target"})
    assert r.status_code == 200, r.text
    assert r.json()["approval_result"]["status"] == "denied"
    assert not (root / "note.txt").exists()
    state = client.get("/v1/agent/status/t1").json()
    assert state["pending_approval"] is None


def test_reason_must_be_a_string(env):
    client, _ = env
    _pause_write(client)
    r = client.post("/v1/agent/approve/t1", json={"approved": False, "reason": 42})
    assert r.status_code == 400
