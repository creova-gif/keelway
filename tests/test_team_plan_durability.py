"""
Tests for durable team-plan persistence and restart resume (WS-F durability).
"""

import asyncio
import json

import pytest
from httpx import ASGITransport, AsyncClient

from core.api import routes
from core.main import app
from core.orchestration.multi_agent import (
    AgentRole,
    NodeState,
    TeamExecutionPlan,
    TeamTaskNode,
    MultiAgentCoordinator,
    TEAM_PLANS_DIR,
    cancel_team_plan,
    list_team_plans,
    load_team_plan,
    save_team_plan,
)
from core.storage.workspace_fs import WorkspaceFilesystem


def _reviewer_only_subtasks():
    return [
        {
            "id": "review-01",
            "role": "security-reviewer",
            "description": "Audit only",
            "depends_on": [],
        }
    ]


@pytest.mark.asyncio
async def test_execute_persists_plan_snapshot(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    fs = WorkspaceFilesystem(root_dir=str(tmp_path))
    coord = MultiAgentCoordinator(workspace_fs=fs)
    plan = coord.plan_team_workflow(
        "Audit workspace", custom_subtasks=_reviewer_only_subtasks()
    )

    res = await coord.execute_team_workflow(plan)

    assert res.status == "succeeded"
    plan_file = TEAM_PLANS_DIR / f"{plan.team_id}.json"
    assert plan_file.exists()
    payload = json.loads(plan_file.read_text())
    assert payload["schema"] == "keelway.team-plan/v1"
    assert payload["plan"]["nodes"]["review-01"]["state"] == "succeeded"
    assert payload["plan"]["flight_tape_sha256"] == res.flight_tape_sha256

    # Round-trip load reconstructs the plan object
    loaded = load_team_plan(plan.team_id)
    assert loaded is not None
    assert loaded.team_id == plan.team_id
    assert loaded.nodes["review-01"].state == NodeState.SUCCEEDED


@pytest.mark.asyncio
async def test_resume_marks_interrupted_failed_and_runs_pending(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    fs = WorkspaceFilesystem(root_dir=str(tmp_path))
    coord = MultiAgentCoordinator(workspace_fs=fs)

    plan = TeamExecutionPlan(
        team_id="team_resume_test", goal="Resume me", created_at="2026-01-01T00:00:00Z"
    )
    plan.add_node(TeamTaskNode(
        id="n1", title="Analysis", role=AgentRole.ARCHITECT,
        description="d", depends_on=[],
    ))
    plan.add_node(TeamTaskNode(
        id="n2", title="Code", role=AgentRole.CODER,
        description="d", depends_on=["n1"],
    ))
    plan.add_node(TeamTaskNode(
        id="n3", title="Review", role=AgentRole.REVIEWER,
        description="d", depends_on=["n1"],
    ))
    # Simulate crash mid-flight: n1 done, n2 stuck running, n3 still pending
    plan.nodes["n1"].state = NodeState.SUCCEEDED
    plan.nodes["n1"].outputs = {"note": "upstream done"}
    plan.nodes["n1"].completed_at = "2026-01-01T00:01:00Z"
    plan.nodes["n2"].state = NodeState.RUNNING
    plan.nodes["n2"].started_at = "2026-01-01T00:02:00Z"
    save_team_plan(plan)

    # Fresh coordinator (simulating post-restart process)
    coord2 = MultiAgentCoordinator(workspace_fs=fs)
    res = await coord2.resume_team_workflow("team_resume_test")

    assert res.status == "failed"  # n2 interrupted -> failed is honest terminal state
    assert res.plan.nodes["n2"].state == NodeState.FAILED
    assert "Interrupted by server restart" in res.plan.nodes["n2"].error
    # n3's dependency (n1) succeeded, so it runs on resume
    assert res.plan.nodes["n3"].state == NodeState.SUCCEEDED
    assert res.plan.nodes["n3"].outputs.get("governance_verdict") == "APPROVED"

    # Resume seals its own tape; the interrupted node was not re-run
    assert res.flight_tape_sha256 is not None
    resume_tape = TEAM_PLANS_DIR.parent / "recordings" / "team_resume_test_resume1.flight.json"
    assert resume_tape.exists()
    loaded = load_team_plan("team_resume_test")
    assert loaded is not None
    assert "resume1" in (loaded.flight_tape_path or "")


@pytest.mark.asyncio
async def test_resume_rejects_missing_and_completed(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    coord = MultiAgentCoordinator(workspace_fs=WorkspaceFilesystem(root_dir=str(tmp_path)))

    with pytest.raises(ValueError, match="No persisted team plan"):
        await coord.resume_team_workflow("team_does_not_exist")

    plan = TeamExecutionPlan(
        team_id="team_done", goal="Done", created_at="2026-01-01T00:00:00Z"
    )
    plan.add_node(TeamTaskNode(
        id="r1", title="R", role=AgentRole.REVIEWER,
        description="d", depends_on=[],
    ))
    plan.nodes["r1"].state = NodeState.SUCCEEDED
    save_team_plan(plan)

    with pytest.raises(ValueError, match="already completed"):
        await coord.resume_team_workflow("team_done")


@pytest.mark.asyncio
async def test_cancel_active_team_plan_between_nodes(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    fs = WorkspaceFilesystem(root_dir=str(tmp_path))
    coord = MultiAgentCoordinator(workspace_fs=fs)
    plan = coord.plan_team_workflow(
        "Cancel me",
        custom_subtasks=[
            {"id": "a", "role": "security-reviewer", "depends_on": []},
            {"id": "b", "role": "security-reviewer", "depends_on": []},
            {"id": "c", "role": "security-reviewer", "depends_on": []},
        ],
    )

    dispatched = []

    async def slow_dispatch(node, plan_arg, recorder):
        dispatched.append(node.id)
        await asyncio.sleep(0.2)
        return {"ok": True}

    coord._dispatch_agent_role = slow_dispatch

    task = asyncio.create_task(coord.execute_team_workflow(plan))
    for _ in range(200):
        if plan.nodes["a"].state == NodeState.RUNNING:
            break
        await asyncio.sleep(0.01)
    assert plan.nodes["a"].state == NodeState.RUNNING

    out = cancel_team_plan(plan.team_id)
    assert out["scope"] == "active"
    assert out["cancel_requested"] is True

    res = await task
    assert res.status == "cancelled"
    # The in-flight node finished honestly; the rest were skipped
    assert plan.nodes["a"].state == NodeState.SUCCEEDED
    assert plan.nodes["b"].state == NodeState.SKIPPED
    assert plan.nodes["c"].state == NodeState.SKIPPED
    assert "Cancelled by operator" in plan.nodes["b"].error
    assert dispatched == ["a"]

    # Persisted snapshot reflects the cancelled terminal state
    loaded = load_team_plan(plan.team_id)
    assert loaded is not None
    assert loaded.cancel_requested is True
    assert loaded.nodes["b"].state == NodeState.SKIPPED


def test_cancel_persisted_inactive_plan(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    plan = TeamExecutionPlan(
        team_id="team_cancel_p", goal="Cancel persisted", created_at="2026-01-01T00:00:00Z"
    )
    plan.add_node(TeamTaskNode(
        id="x", title="X", role=AgentRole.REVIEWER, description="d", depends_on=[],
    ))
    plan.add_node(TeamTaskNode(
        id="y", title="Y", role=AgentRole.CODER, description="d", depends_on=["x"],
    ))
    plan.add_node(TeamTaskNode(
        id="z", title="Z", role=AgentRole.VERIFIER, description="d", depends_on=["y"],
    ))
    plan.nodes["x"].state = NodeState.SUCCEEDED
    plan.nodes["y"].state = NodeState.RUNNING  # stale from a crash
    plan.nodes["y"].started_at = "2026-01-01T00:02:00Z"
    save_team_plan(plan)

    out = cancel_team_plan("team_cancel_p")
    assert out["scope"] == "persisted"

    loaded = load_team_plan("team_cancel_p")
    assert loaded is not None
    assert loaded.cancel_requested is True
    assert loaded.nodes["y"].state == NodeState.FAILED
    assert "Cancelled while marked running" in loaded.nodes["y"].error
    assert loaded.nodes["z"].state == NodeState.SKIPPED
    assert loaded.nodes["z"].error == "Cancelled by operator"
    # Plan is now fully terminal — it can never resume into execution
    assert loaded.is_completed()


def test_cancel_rejects_missing_and_completed(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    with pytest.raises(ValueError, match="No persisted team plan"):
        cancel_team_plan("team_nope")

    plan = TeamExecutionPlan(
        team_id="team_cancel_done", goal="Done", created_at="2026-01-01T00:00:00Z"
    )
    plan.add_node(TeamTaskNode(
        id="r1", title="R", role=AgentRole.REVIEWER, description="d", depends_on=[],
    ))
    plan.nodes["r1"].state = NodeState.SUCCEEDED
    save_team_plan(plan)

    with pytest.raises(ValueError, match="already completed"):
        cancel_team_plan("team_cancel_done")


@pytest.mark.asyncio
async def test_api_team_cancel_endpoint(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(
        routes, "_workspace_fs", WorkspaceFilesystem(root_dir=str(tmp_path))
    )
    plan = TeamExecutionPlan(
        team_id="team_api_cancel", goal="API cancel", created_at="2026-01-01T00:00:00Z"
    )
    plan.add_node(TeamTaskNode(
        id="p1", title="P", role=AgentRole.REVIEWER, description="d", depends_on=[],
    ))
    save_team_plan(plan)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r_missing = await client.post("/v1/orchestration/team/cancel/team_nope")
        assert r_missing.status_code == 404

        r_ok = await client.post("/v1/orchestration/team/cancel/team_api_cancel")
        assert r_ok.status_code == 200
        body = r_ok.json()
        assert body["cancel_requested"] is True
        assert body["scope"] == "persisted"
        assert body["plan"]["nodes"]["p1"]["state"] == "skipped"

        # Second cancel on a now-terminal plan is rejected
        r_again = await client.post("/v1/orchestration/team/cancel/team_api_cancel")
        assert r_again.status_code == 400


def test_list_team_plans_summaries(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    plan = TeamExecutionPlan(
        team_id="team_listed", goal="Listed goal", created_at="2026-01-01T00:00:00Z"
    )
    plan.add_node(TeamTaskNode(
        id="a", title="A", role=AgentRole.ARCHITECT,
        description="d", depends_on=[],
    ))
    plan.nodes["a"].state = NodeState.PENDING
    save_team_plan(plan)

    summaries = list_team_plans()
    assert len(summaries) == 1
    assert summaries[0]["team_id"] == "team_listed"
    assert summaries[0]["goal"] == "Listed goal"
    assert summaries[0]["node_states"] == {"pending": 1}
    assert summaries[0]["resumable"] is True


@pytest.mark.asyncio
async def test_api_team_plan_endpoints(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(
        routes, "_workspace_fs", WorkspaceFilesystem(root_dir=str(tmp_path))
    )
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r_exec = await client.post(
            "/v1/orchestration/team/execute",
            json={
                "goal": "Persisted pipeline",
                "custom_subtasks": _reviewer_only_subtasks(),
            },
        )
        assert r_exec.status_code == 200
        team_id = r_exec.json()["team_id"]

        r_list = await client.get("/v1/orchestration/team/plans")
        assert r_list.status_code == 200
        ids = [p["team_id"] for p in r_list.json()["plans"]]
        assert team_id in ids

        r_get = await client.get(f"/v1/orchestration/team/plans/{team_id}")
        assert r_get.status_code == 200
        assert r_get.json()["nodes"]["review-01"]["state"] == "succeeded"

        r_missing = await client.get("/v1/orchestration/team/plans/team_nope")
        assert r_missing.status_code == 404

        # Completed plan cannot be resumed
        r_resume = await client.post(
            f"/v1/orchestration/team/resume/{team_id}", json={}
        )
        assert r_resume.status_code == 400

        r_resume_missing = await client.post(
            "/v1/orchestration/team/resume/team_nope", json={}
        )
        assert r_resume_missing.status_code == 404
