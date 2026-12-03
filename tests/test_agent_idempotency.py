"""KEEL-COMP-001 WS-D: Idempotency-Key support on agent run creation."""

import pytest
from fastapi.testclient import TestClient

from core.main import app
from core.api import routes
from core.storage.workspace_fs import WorkspaceFilesystem


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "app.py").write_text("print('hi')\n")
    monkeypatch.setattr(routes, "_workspace_fs", WorkspaceFilesystem(root_dir=str(tmp_path)))
    monkeypatch.setattr(routes, "_active_agent_loops", {})
    with TestClient(app) as c:
        yield c


def run(client, **extra):
    return client.post("/v1/agent/run", json={
        "goal": "add a file", "steps": ["write the file", "verify"],
        "policy": "confirm_all", **extra,
    })


def test_same_key_same_payload_replays(client):
    key = "test-idem-key-0001"
    r1 = run(client, idempotency_key=key)
    assert r1.status_code == 200
    task1 = r1.json()["task_id"]
    assert task1.startswith("task_idem_")

    r2 = run(client, idempotency_key=key)
    assert r2.status_code == 200
    body = r2.json()
    assert body["idempotent_replay"] is True
    assert body["task_id"] == task1
    assert "state" in body

    runs = client.get("/v1/agent/runs").json()["runs"]
    assert [r["task_id"] for r in runs].count(task1) == 1


def test_same_key_different_payload_conflicts(client):
    key = "test-idem-key-0002"
    assert run(client, idempotency_key=key).status_code == 200
    r2 = run(client, idempotency_key=key, goal="different goal")
    assert r2.status_code == 409


def test_no_key_still_creates_unique_runs(client):
    r1 = run(client)
    r2 = run(client)
    assert r1.status_code == 200 and r2.status_code == 200
    assert r1.json()["task_id"] != r2.json()["task_id"]


def test_key_with_explicit_task_id(client):
    key = "test-idem-key-0003"
    r1 = run(client, idempotency_key=key, task_id="explicit-1")
    assert r1.status_code == 200
    assert r1.json()["task_id"] == "explicit-1"
    r2 = run(client, idempotency_key=key, task_id="explicit-1")
    assert r2.status_code == 200
    assert r2.json()["idempotent_replay"] is True
    assert r2.json()["task_id"] == "explicit-1"


def test_invalid_key_rejected(client):
    r = run(client, idempotency_key="x")
    assert r.status_code == 400


def test_replay_after_loop_ends_uses_session(client):
    key = "test-idem-key-0004"
    r1 = run(client, idempotency_key=key)
    task_id = r1.json()["task_id"]
    # End the run, then retry the key: replay should still resolve state.
    client.post(f"/v1/agent/cancel/{task_id}")
    r2 = run(client, idempotency_key=key)
    assert r2.status_code == 200
    assert r2.json()["idempotent_replay"] is True
    assert r2.json()["task_id"] == task_id
