"""KEEL-COL-005: SpaceTask ↔ agent run linkage, space timelines, and gated merge approval."""

import pytest
from fastapi.testclient import TestClient

from core.api import routes
from core.kspaces.manager import kspaces_manager
from core.kspaces.models import SpaceRole
from core.main import app
from core.security.auth import Principal, Role, current_principal
from core.storage.workspace_fs import WorkspaceFilesystem


@pytest.fixture
def env(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(routes, "_workspace_fs", WorkspaceFilesystem(root_dir=str(tmp_path)))
    monkeypatch.setattr(routes, "_active_agent_loops", {})
    routes._space_run_last.clear()
    client = TestClient(app)
    client.__enter__()
    yield client, tmp_path
    client.__exit__(None, None, None)
    app.dependency_overrides.pop(current_principal, None)


def _as(principal):
    app.dependency_overrides[current_principal] = lambda: principal


_space_counter = 0


def _make_space(client, space_id=None, members=None):
    global _space_counter
    _space_counter += 1
    space_id = space_id or f"col005_space_{_space_counter}"
    r = client.post("/v1/kspaces", json={"space_id": space_id, "name": f"Space {space_id}"})
    assert r.status_code == 200, r.text
    for user_id, role in (members or {}).items():
        r = client.post(f"/v1/kspaces/{space_id}/members", json={"user_id": user_id, "role": role})
        assert r.status_code == 200, r.text
    return space_id


def _make_task(client, space_id, title="Implement widget"):
    r = client.post(f"/v1/kspaces/{space_id}/tasks", json={
        "title": title, "branch_name": "feature/widget", "base_commit_sha": "abc123",
    })
    assert r.status_code == 200, r.text
    return r.json()["task"]["task_id"]


def _run(client, space_id, task_id, **extra):
    payload = {"steps": ["inspect workspace"], **extra}
    return client.post(f"/v1/kspaces/{space_id}/tasks/{task_id}/run", json=payload)


def _timeline(space_id):
    return kspaces_manager.get_timeline(space_id, limit=100)


def test_members_endpoint_requires_manager_role(env):
    client, _ = env
    sid = _make_space(client)
    # Contributor cannot manage members.
    _as(Principal(actor="dev1", role=Role.ENGINEER))
    client.post(f"/v1/kspaces/{sid}/members", json={"user_id": "dev1", "role": "contributor"})
    r = client.post(f"/v1/kspaces/{sid}/members", json={"user_id": "dev2", "role": "contributor"})
    assert r.status_code == 403
    # Local owner can.
    app.dependency_overrides.pop(current_principal, None)
    r = client.post(f"/v1/kspaces/{sid}/members", json={"user_id": "dev2", "role": "contributor"})
    assert r.status_code == 200


def test_space_task_run_links_agent_and_lists(env):
    client, _ = env
    sid = _make_space(client, members={"dev1": "contributor", "viewer1": "viewer"})
    tid = _make_task(client, sid)

    r = _run(client, sid, tid)
    assert r.status_code == 200, r.text
    body = r.json()
    agent_task_id = body["agent_task_id"]
    assert agent_task_id == f"{tid}-run"
    assert body["run_status"] == "running"

    # Space task now carries the linkage and is in_progress.
    space = kspaces_manager._spaces[sid]
    task = space.tasks[tid]
    assert task.agent_task_id == agent_task_id
    assert task.agent_run_status == "running"
    assert task.status.value == "in_progress"

    # Space-scoped run listing shows the live run.
    r = client.get(f"/v1/kspaces/{sid}/runs")
    assert r.status_code == 200
    runs = r.json()["runs"]
    assert len(runs) == 1
    assert runs[0]["agent_task_id"] == agent_task_id
    assert runs[0]["live"] is True
    assert runs[0]["state"]["task_id"] == agent_task_id

    # Timeline recorded the start.
    types = [e["event_type"] for e in _timeline(sid)]
    assert "agent_run_started" in types


def test_run_requires_member_role_and_single_link(env):
    client, _ = env
    sid = _make_space(client)
    # Seed members directly (viewer cannot be added via API by contributor; local owner adds fine).
    kspaces_manager._spaces[sid].members["viewer1"] = SpaceRole.VIEWER
    tid = _make_task(client, sid)

    # Viewer member is denied.
    _as(Principal(actor="viewer1", role=Role.ENGINEER))
    assert _run(client, sid, tid).status_code == 403

    # Non-member token principal is denied.
    _as(Principal(actor="outsider", role=Role.ENGINEER))
    assert _run(client, sid, tid).status_code == 403

    # Local owner runs it.
    app.dependency_overrides.pop(current_principal, None)
    assert _run(client, sid, tid).status_code == 200
    # Second run on the same task is rejected.
    assert _run(client, sid, tid).status_code == 409
    # Unknown space/task.
    assert client.post("/v1/kspaces/nope/tasks/x/run", json={}).status_code == 404
    assert _run(client, sid, "ghost").status_code == 404


def test_run_lifecycle_events_and_merge_gate(env):
    client, _ = env
    sid = _make_space(client, members={"dev1": "contributor"})
    tid = _make_task(client, sid)
    r = _run(client, sid, tid)
    agent_task_id = r.json()["agent_task_id"]

    # Merge blocked while run is not completed.
    r = client.post(f"/v1/kspaces/{sid}/tasks/{tid}/approve-merge")
    assert r.status_code == 409
    assert "not completed" in r.json()["detail"]

    # Execute the single plan step with a read-only tool → run completes.
    r = client.post(f"/v1/agent/step/{agent_task_id}", json={
        "tool_name": "list_dir", "arguments": {}, "step_id": "step_1",
    })
    assert r.status_code == 200, r.text
    assert r.json()["step_result"]["status"] == "success"

    space = kspaces_manager._spaces[sid]
    assert space.tasks[tid].agent_run_status == "completed"
    types = [e["event_type"] for e in _timeline(sid)]
    assert "agent_run_completed" in types

    # Unresolved review comment blocks merge.
    r = client.post(f"/v1/kspaces/{sid}/tasks/{tid}/comments", json={
        "file_path": "src/widget.py", "line_number": 10, "body": "Needs a null check.",
    })
    assert r.status_code == 200, r.text
    comment_id = r.json()["comment"]["comment_id"]
    r = client.post(f"/v1/kspaces/{sid}/tasks/{tid}/approve-merge")
    assert r.status_code == 409
    assert "resolved" in r.json()["detail"]

    # Resolve it, then merge succeeds.
    r = client.post(f"/v1/kspaces/{sid}/tasks/{tid}/comments/{comment_id}/resolve")
    assert r.status_code == 200
    r = client.post(f"/v1/kspaces/{sid}/tasks/{tid}/approve-merge")
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "merged"
    assert space.tasks[tid].status.value == "merged"


def test_merge_gate_roles_and_unlinked_task(env):
    client, _ = env
    sid = _make_space(client, members={"dev1": "contributor", "mgr1": "agent_manager"})
    tid = _make_task(client, sid)

    # Contributor member cannot approve merge.
    _as(Principal(actor="dev1", role=Role.ENGINEER))
    assert client.post(f"/v1/kspaces/{sid}/tasks/{tid}/approve-merge").status_code == 403

    # Agent manager member can (unlinked task: no run gate).
    _as(Principal(actor="mgr1", role=Role.ENGINEER))
    r = client.post(f"/v1/kspaces/{sid}/tasks/{tid}/approve-merge")
    assert r.status_code == 200, r.text
    assert r.json()["approved_by"] == "mgr1"


def test_runs_listing_after_restart_shows_persisted(env):
    client, _ = env
    sid = _make_space(client)
    tid = _make_task(client, sid)
    r = _run(client, sid, tid)
    agent_task_id = r.json()["agent_task_id"]

    # Simulate restart: drop live loops; session snapshot + space link persist.
    routes._active_agent_loops.clear()
    r = client.get(f"/v1/kspaces/{sid}/runs")
    assert r.status_code == 200
    run = r.json()["runs"][0]
    assert run["live"] is False
    assert run["agent_task_id"] == agent_task_id
    assert run["state"]["task_id"] == agent_task_id
