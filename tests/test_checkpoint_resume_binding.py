"""KEEL-COMP-001 WS-D: checkpoint binding into the agent resume path."""

import subprocess

import pytest
from fastapi.testclient import TestClient

from core.main import app
from core.api import routes
from core.storage.workspace_fs import WorkspaceFilesystem


@pytest.fixture
def client(tmp_path, monkeypatch):
    subprocess.run(["git", "init", "-b", "main"], cwd=tmp_path, check=True, capture_output=True)
    subprocess.run(
        ["git", "-c", "user.name=t", "-c", "user.email=t@t", "commit", "--allow-empty", "-m", "init"],
        cwd=tmp_path, check=True, capture_output=True,
    )
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "app.py").write_text("print('hi')\n")
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(routes, "_workspace_fs", WorkspaceFilesystem(root_dir=str(tmp_path)))
    monkeypatch.setattr(routes, "_active_agent_loops", {})
    with TestClient(app) as c:
        yield c


def run(client, task="t1"):
    return client.post("/v1/agent/run", json={
        "task_id": task, "goal": "add a file", "steps": ["write the file", "verify"],
        "policy": "confirm_all",
    })


def simulate_restart():
    routes._active_agent_loops.clear()


def test_checkpoint_links_to_task_and_restores_on_resume(client, tmp_path):
    assert run(client).status_code == 200
    state = tmp_path / "state.txt"
    state.write_text("checkpointed\n")

    cp = client.post("/v1/checkpoints", json={"task_id": "t1", "label": "mid-run"})
    assert cp.status_code == 200
    cp_id = cp.json()["id"]
    assert cp.json()["task_id"] == "t1"

    # Drift the workspace, then restart and resume with checkpoint restore.
    state.unlink()
    simulate_restart()
    res = client.post("/v1/agent/resume/t1", json={"restore_checkpoint": True})
    assert res.status_code == 200
    body = res.json()
    assert body["checkpoint_restored"]["id"] == cp_id
    assert body["checkpoint_restored"]["status"] == "restored"
    assert state.read_text() == "checkpointed\n"
    assert "state.txt" in body["checkpoint_restored"]["restored_untracked"]


def test_resume_with_explicit_checkpoint_id(client, tmp_path):
    assert run(client).status_code == 200
    f = tmp_path / "explicit.txt"
    f.write_text("v1\n")
    cp = client.post("/v1/checkpoints", json={"task_id": "other-task"}).json()
    f.write_text("v2-drift\n")
    simulate_restart()
    res = client.post("/v1/agent/resume/t1", json={"checkpoint_id": cp["id"]})
    assert res.status_code == 200
    assert res.json()["checkpoint_restored"]["id"] == cp["id"]


def test_restore_checkpoint_without_link_fails_closed(client):
    assert run(client).status_code == 200
    simulate_restart()
    res = client.post("/v1/agent/resume/t1", json={"restore_checkpoint": True})
    assert res.status_code == 400
    assert "No checkpoint linked" in res.json()["detail"]


def test_unknown_checkpoint_id_fails_closed(client):
    assert run(client).status_code == 200
    simulate_restart()
    res = client.post("/v1/agent/resume/t1", json={"checkpoint_id": "deadbeef0000"})
    assert res.status_code == 400


def test_resume_without_checkpoint_unchanged(client, tmp_path):
    assert run(client).status_code == 200
    simulate_restart()
    res = client.post("/v1/agent/resume/t1")
    assert res.status_code == 200
    assert res.json()["checkpoint_restored"] is None
