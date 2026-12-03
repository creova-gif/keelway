"""KEEL-COMP-001 WS-D: opt-in retry policy + step idempotency."""

import pytest
from fastapi.testclient import TestClient

from core.main import app
from core.api import routes
from core.orchestration import attempts, retry_policy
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


def run(client, task="t1", **extra):
    return client.post("/v1/agent/run", json={
        "task_id": task, "goal": "add a file", "steps": ["write the file", "verify"],
        "policy": "confirm_all", **extra,
    })


def simulate_restart():
    routes._active_agent_loops.clear()


def fail_run(client, task="t1"):
    """Drive a run to a failed terminal state via cancel (failed/cancelled differ;
    use cancel for terminal, then test policy rejects non-retryable outcomes)."""
    run(client, task)
    client.post(f"/v1/agent/cancel/{task}")


# ---------- retry policy unit semantics ----------

def test_policy_defaults_disabled(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    policy = retry_policy.get_policy("t9")
    assert policy["enabled"] is False and policy["auto_retry"] is False
    ok, reason = retry_policy.can_retry("t9")
    assert ok is False and "not enabled" in reason


def test_policy_validation(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    with pytest.raises(ValueError):
        retry_policy.set_policy("t9", max_attempts=0)
    with pytest.raises(ValueError):
        retry_policy.set_policy("t9", retry_on=["completed"])
    with pytest.raises(ValueError):
        retry_policy.set_policy("t9", backoff_seconds=-1)
    p = retry_policy.set_policy("t9", enabled=True, max_attempts=2, retry_on=["failed"])
    assert p["max_attempts"] == 2


def test_retry_endpoints(client):
    assert run(client).status_code == 200
    # GET policy
    res = client.get("/v1/agent/retry-policy/t1")
    assert res.status_code == 200
    assert res.json()["policy"]["enabled"] is False
    # PUT enables it
    res = client.put("/v1/agent/retry-policy/t1", json={"enabled": True, "max_attempts": 2})
    assert res.status_code == 200
    assert res.json()["policy"]["enabled"] is True
    # retry on a running (non-failed) task -> 409
    res = client.post("/v1/agent/retry/t1")
    assert res.status_code == 409


# ---------- step idempotency ----------

def step(client, task="t1", tool="write_file", args=None, step_id="s1", **extra):
    return client.post(f"/v1/agent/step/{task}", json={
        "tool_name": tool,
        "arguments": args if args is not None else {"path": "out.txt", "content": "hi\n"},
        "step_id": step_id, **extra,
    })


def test_step_id_dedupes_retries(client, tmp_path):
    assert run(client).status_code == 200
    r1 = step(client)
    assert r1.status_code == 200
    assert r1.json()["step_result"]["status"] == "paused_for_approval"
    # Identical retry replays the recorded result instead of re-pausing/executing
    r2 = step(client)
    assert r2.status_code == 200
    assert r2.json()["idempotent_replay"] is True
    assert r2.json()["step_result"]["status"] == "paused_for_approval"
    # Different payload under the same step_id -> 409
    r3 = step(client, args={"path": "other.txt", "content": "x\n"})
    assert r3.status_code == 409


def test_step_explicit_idempotency_key(client):
    assert run(client).status_code == 200
    r1 = step(client, step_id=None, idempotency_key="step-key-0001")
    assert r1.status_code == 200
    r2 = step(client, step_id=None, idempotency_key="step-key-0001")
    assert r2.json()["idempotent_replay"] is True


# ---------- failed-run retry (policy-gated resume of a terminal snapshot) ----------

def _fail_snapshot(task="t1"):
    """Simulate a terminal failure: close the open attempt (what
    _publish_agent does on a failed lifecycle) and mark the snapshot failed."""
    import json
    from pathlib import Path
    attempts.finish_open_attempt(task, outcome="failed")
    path = Path(".keelway/sessions") / f"{task}.json"
    data = json.loads(path.read_text())
    data["state"]["status"] = "failed"
    path.write_text(json.dumps(data))


def test_retry_failed_run_end_to_end(client):
    assert run(client, task="tfail").status_code == 200
    simulate_restart()
    _fail_snapshot("tfail")

    # Policy disabled -> retry refused
    res = client.post("/v1/agent/retry/tfail")
    assert res.status_code == 409
    # Plain resume of a failed snapshot is still refused
    res = client.post("/v1/agent/resume/tfail", json={})
    assert res.status_code == 409

    # Enable policy, retry -> audited resume as a new attempt
    res = client.put("/v1/agent/retry-policy/tfail", json={"enabled": True, "max_attempts": 2})
    assert res.status_code == 200
    res = client.post("/v1/agent/retry/tfail")
    assert res.status_code == 200
    body = res.json()
    assert body["retried"] is True
    assert body["resumed_from"] == "failed"
    assert "tfail" in routes._active_agent_loops

    # A second retry is budget/permitted-check driven: after this resume the
    # loop is live again, so concurrent-resume protection applies.
    res = client.post("/v1/agent/retry/tfail")
    assert res.status_code == 409


def test_retry_rejects_non_failed_terminal(client):
    assert run(client, task="tdone").status_code == 200
    simulate_restart()
    import json
    from pathlib import Path
    path = Path(".keelway/sessions/tdone.json")
    data = json.loads(path.read_text())
    data["state"]["status"] = "completed"
    path.write_text(json.dumps(data))
    client.put("/v1/agent/retry-policy/tdone", json={"enabled": True})
    res = client.post("/v1/agent/retry/tdone")
    assert res.status_code == 409
    assert "tdone" in res.json()["detail"]
