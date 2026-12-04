"""
Tests for supervisor-worker dynamic spawning in team plans (WS-F).

A ``supervisor`` node decomposes its goal into worker subtasks at runtime;
``_spawn_declared_workers`` validates and materializes them into real plan
nodes mid-execution, so the DAG grows after the plan is created.
"""

import json

import pytest

from core.orchestration.flight_recorder import FlightRecorder
from core.orchestration.multi_agent import (
    AgentRole,
    NodeState,
    TeamExecutionPlan,
    TeamTaskNode,
    MultiAgentCoordinator,
    TEAM_PLANS_DIR,
    _MAX_SPAWN_PER_DISPATCH,
)
from core.storage.workspace_fs import WorkspaceFilesystem


def _supervisor_subtasks(work_items=None, extra_nodes=None):
    subtasks = [
        {
            "id": "sup-01",
            "role": "supervisor",
            "title": "Decompose goal",
            "description": "Split work",
            "depends_on": [],
            "inputs": {"work_items": work_items or []},
        }
    ]
    if extra_nodes:
        subtasks.extend(extra_nodes)
    return subtasks


@pytest.mark.asyncio
async def test_supervisor_spawns_workers_mid_execution(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    fs = WorkspaceFilesystem(root_dir=str(tmp_path))
    coord = MultiAgentCoordinator(workspace_fs=fs)
    plan = coord.plan_team_workflow(
        "Audit and review workspace",
        custom_subtasks=_supervisor_subtasks(work_items=[
            {"id": "w-scan", "role": "worker",
             "description": "Scan files", "inputs": {"files": []}},
            {"id": "w-review", "role": "security-reviewer",
             "description": "Review findings"},
        ]),
    )
    # Only the supervisor exists at plan time — workers are spawned later.
    assert set(plan.nodes) == {"sup-01"}

    res = await coord.execute_team_workflow(plan)

    assert res.status == "succeeded"
    assert set(plan.nodes) == {"sup-01", "w-scan", "w-review"}
    for wid in ("w-scan", "w-review"):
        node = plan.nodes[wid]
        assert node.state == NodeState.SUCCEEDED
        assert node.depends_on == ["sup-01"]
    sup = plan.nodes["sup-01"]
    assert sup.outputs["spawned_worker_ids"] == ["w-scan", "w-review"]
    assert sup.outputs["planned_workers"] == 2

    # Persisted snapshot includes the spawned nodes.
    payload = json.loads((TEAM_PLANS_DIR / f"{plan.team_id}.json").read_text())
    assert set(payload["plan"]["nodes"]) == {"sup-01", "w-scan", "w-review"}

    # Flight tape records the spawn event.
    tape = json.loads(open(plan.flight_tape_path).read())
    event_types = [e["event_type"] for e in tape["events"]]
    assert "supervisor_workers_spawned" in event_types


@pytest.mark.asyncio
async def test_supervisor_worker_depends_on_sibling_worker(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    fs = WorkspaceFilesystem(root_dir=str(tmp_path))
    coord = MultiAgentCoordinator(workspace_fs=fs)
    plan = coord.plan_team_workflow(
        "Chained workers",
        custom_subtasks=_supervisor_subtasks(work_items=[
            {"id": "w1", "role": "worker", "description": "first"},
            {"id": "w2", "role": "worker", "description": "second",
             "depends_on": ["w1"]},
        ]),
    )

    res = await coord.execute_team_workflow(plan)

    assert res.status == "succeeded"
    assert plan.nodes["w2"].depends_on == ["w1"]
    # w2 must have started only after w1 completed
    assert plan.nodes["w1"].completed_at <= plan.nodes["w2"].started_at
    assert "w1" in plan.nodes["w2"].outputs["upstream"]


@pytest.mark.asyncio
async def test_supervisor_defaults_to_single_worker(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    fs = WorkspaceFilesystem(root_dir=str(tmp_path))
    coord = MultiAgentCoordinator(workspace_fs=fs)
    plan = coord.plan_team_workflow(
        "Simple goal", custom_subtasks=_supervisor_subtasks(work_items=[])
    )

    res = await coord.execute_team_workflow(plan)

    assert res.status == "succeeded"
    worker_ids = [
        nid for nid, n in plan.nodes.items() if n.role == AgentRole.WORKER
    ]
    assert worker_ids == ["sup-01-worker-1"]


@pytest.mark.asyncio
async def test_worker_role_reads_declared_files(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    (tmp_path / "notes.txt").write_text("hello keelway")
    fs = WorkspaceFilesystem(root_dir=str(tmp_path))
    coord = MultiAgentCoordinator(workspace_fs=fs)
    plan = coord.plan_team_workflow(
        "Read notes",
        custom_subtasks=[{
            "id": "w-file", "role": "worker",
            "description": "Inspect notes",
            "depends_on": [],
            "inputs": {"files": ["notes.txt", "missing.txt"]},
        }],
    )

    res = await coord.execute_team_workflow(plan)

    assert res.status == "succeeded"
    inspected = plan.nodes["w-file"].outputs["files_inspected"]
    assert inspected[0]["file"] == "notes.txt"
    assert inspected[0]["size"] == len("hello keelway")
    assert "hello keelway" in inspected[0]["preview"]
    assert "error" in inspected[1]  # missing file reported honestly


@pytest.mark.asyncio
async def test_supervisor_invalid_spawn_fails_closed(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    fs = WorkspaceFilesystem(root_dir=str(tmp_path))
    coord = MultiAgentCoordinator(workspace_fs=fs)
    plan = coord.plan_team_workflow(
        "Bad spawn",
        custom_subtasks=_supervisor_subtasks(work_items=[
            {"id": "w-bad", "role": "not-a-real-role"},
        ]),
    )

    res = await coord.execute_team_workflow(plan)

    assert res.status == "failed"
    assert plan.nodes["sup-01"].state == NodeState.FAILED
    assert "Unknown spawned node role" in plan.nodes["sup-01"].error
    # No worker node was materialized
    assert "w-bad" not in plan.nodes


@pytest.mark.asyncio
async def test_spawn_declared_workers_rejects_bad_specs(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    coord = MultiAgentCoordinator(
        workspace_fs=WorkspaceFilesystem(root_dir=str(tmp_path))
    )
    plan = TeamExecutionPlan(
        team_id="team_spawn_validation", goal="g", created_at="2026-01-01T00:00:00Z"
    )
    sup = TeamTaskNode(
        id="sup", title="S", role=AgentRole.SUPERVISOR,
        description="d", depends_on=[],
    )
    plan.add_node(sup)
    recorder = FlightRecorder(task_id="spawn_val_test")

    def spawn(spec):
        return coord._spawn_declared_workers(
            plan, sup, {"spawn_nodes": spec}, recorder
        )

    # Duplicate ids
    with pytest.raises(ValueError, match="Duplicate spawned node id"):
        spawn([
            {"id": "w1", "role": "worker"},
            {"id": "w1", "role": "worker"},
        ])
    # Unknown dependency
    with pytest.raises(ValueError, match="depends on unknown node"):
        spawn([{"id": "w2", "role": "worker", "depends_on": ["ghost"]}])
    # Cycle within the spawned batch
    with pytest.raises(ValueError):
        spawn([
            {"id": "w3", "role": "worker", "depends_on": ["w4"]},
            {"id": "w4", "role": "worker", "depends_on": ["w3"]},
        ])
    # Per-dispatch spawn cap
    with pytest.raises(ValueError, match="per dispatch"):
        spawn([{"id": f"w{i}", "role": "worker"} for i in range(_MAX_SPAWN_PER_DISPATCH + 1)])

    # Failed specs leave the plan untouched
    assert set(plan.nodes) == {"sup"}

    # Valid spec materializes nodes once
    ids = spawn([{"id": "ok-1", "role": "worker", "depends_on": ["sup"]}])
    assert ids == ["ok-1"]
    assert plan.nodes["ok-1"].state == NodeState.PENDING
    assert plan.nodes["ok-1"].role == AgentRole.WORKER
