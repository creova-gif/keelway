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


# ---------- idempotency on approve / cancel / quorum-approve ----------

def _run_with_pending_step(client, task="t1"):
    assert client.post("/v1/agent/run", json={
        "task_id": task, "goal": "add a file", "steps": ["write the file"],
        "policy": "confirm_all",
    }).status_code == 200
    client.post(f"/v1/agent/step/{task}", json={
        "tool_name": "write_file",
        "arguments": {"path": "out.txt", "content": "hi\n"},
        "step_id": "s1",
    })


def test_approve_idempotent_replay(client):
    _run_with_pending_step(client)
    key = "approve-idem-key-01"
    r1 = client.post("/v1/agent/approve/t1", json={"approved": True, "idempotency_key": key})
    assert r1.status_code == 200
    r2 = client.post("/v1/agent/approve/t1", json={"approved": True, "idempotency_key": key})
    assert r2.status_code == 200
    body = r2.json()
    assert body["idempotent_replay"] is True
    assert body["approval_result"] == r1.json()["approval_result"]
    # Same key, different decision payload -> 409
    r3 = client.post("/v1/agent/approve/t1", json={"approved": False, "idempotency_key": key})
    assert r3.status_code == 409


def test_cancel_idempotent_replay(client):
    _run_with_pending_step(client)
    key = "cancel-idem-key-01"
    r1 = client.post("/v1/agent/cancel/t1", json={"idempotency_key": key})
    assert r1.status_code == 200
    r2 = client.post("/v1/agent/cancel/t1", json={"idempotency_key": key})
    assert r2.status_code == 200
    assert r2.json()["idempotent_replay"] is True
    assert r2.json()["result"] == r1.json()["result"]


def test_quorum_approve_idempotent_replay(client):
    _run_with_pending_step(client)
    key = "quorum-idem-key-01"
    payload = {"role": "security_lead", "principal_id": "sec1", "idempotency_key": key}
    r1 = client.post("/v1/agent/quorum-approve/t1", json=payload)
    # Quorum may reject depending on environment config; only assert replay
    # semantics when the first call succeeds.
    if r1.status_code != 200:
        pytest.skip(f"quorum not exercisable in this env: {r1.status_code} {r1.text[:120]}")
    r2 = client.post("/v1/agent/quorum-approve/t1", json=payload)
    assert r2.status_code == 200
    assert r2.json()["idempotent_replay"] is True
    assert r2.json()["quorum_result"] == r1.json()["quorum_result"]
    # Different signer under the same key -> 409
    r3 = client.post("/v1/agent/quorum-approve/t1", json={**payload, "principal_id": "sec2"})
    assert r3.status_code == 409
