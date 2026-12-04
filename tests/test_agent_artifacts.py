"""KEEL-COMP-001 WS-D: tape-derived durable artifact registry."""

import hashlib
import json

import pytest
from fastapi.testclient import TestClient

from core.main import app
from core.api import routes
from core.orchestration import artifacts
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


def run(client, task="t1"):
    return client.post("/v1/agent/run", json={
        "task_id": task, "goal": "add a file", "steps": ["write the file", "verify"],
        "policy": "confirm_all",
    })


def write_and_approve(client, task="t1", path="out.txt", content="hello\n", step_id="step_1"):
    client.post(f"/v1/agent/step/{task}", json={
        "tool_name": "write_file",
        "arguments": {"path": path, "content": content},
        "step_id": step_id,
    })
    return client.post(f"/v1/agent/approve/{task}", json={"approved": True})


def test_write_file_produces_registered_artifact(client, tmp_path):
    assert run(client).status_code == 200
    assert write_and_approve(client).status_code == 200

    res = client.get("/v1/agent/artifacts/t1")
    assert res.status_code == 200
    arts = res.json()["artifacts"]
    assert len(arts) == 1
    art = arts[0]
    assert art["path"] == "out.txt"
    assert art["kind"] == "write_file"
    assert art["present"] is True
    assert art["sha256"] == hashlib.sha256(b"hello\n").hexdigest()
    assert art["size_bytes"] == len(b"hello\n")
    assert art["revisions"] == 1
    assert art["first_event_index"] == art["last_event_index"]


def test_revision_counted_on_second_write(client):
    assert run(client).status_code == 200
    write_and_approve(client, content="v1\n", step_id="s1")
    # Second write to the same path bumps revisions.
    client.post("/v1/agent/step/t1", json={
        "tool_name": "write_file",
        "arguments": {"path": "out.txt", "content": "v2\n"},
        "step_id": "s2",
    })
    client.post("/v1/agent/approve/t1", json={"approved": True})
    art = artifacts.list_artifacts("t1")[0]
    assert art["revisions"] == 2
    assert art["sha256"] == hashlib.sha256(b"v2\n").hexdigest()


def test_missing_file_marked_absent_not_dropped(client, tmp_path):
    assert run(client).status_code == 200
    write_and_approve(client)
    (tmp_path / "out.txt").unlink()
    artifacts.sync_artifacts("t1", tmp_path)
    art = artifacts.list_artifacts("t1")[0]
    assert art["present"] is False
    assert art["sha256"]  # last-known hash retained


def test_no_artifacts_before_file_tools(client):
    assert run(client).status_code == 200
    res = client.get("/v1/agent/artifacts/t1")
    assert res.status_code == 200
    assert res.json()["artifacts"] == []


def test_path_traversal_rejected(client):
    with pytest.raises(ValueError):
        artifacts.list_artifacts("../escape")
    with pytest.raises(ValueError):
        artifacts.sync_artifacts("bad id!", ".")
