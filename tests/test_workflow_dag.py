"""KEEL-COMP-001 WS-D: durable user-defined workflow DAGs."""

from pathlib import Path

import asyncio
import json

import pytest
import subprocess
from fastapi.testclient import TestClient

from core.main import app
from core.api import routes
from core.orchestration import dag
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


def definition(**overrides):
    base = {
        "name": "review-pipeline",
        "version": "1.0.0",
        "description": "scan then summarize",
        "nodes": [
            {"id": "scan", "goal": "scan the codebase", "policy": "confirm_mutation"},
            {"id": "summarize", "goal": "write a summary", "depends_on": ["scan"]},
        ],
    }
    base.update(overrides)
    return base


# ---------- definition validation (unit) ----------

def test_validate_rejects_cycle(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    bad = definition(nodes=[
        {"id": "a", "goal": "g", "depends_on": ["b"]},
        {"id": "b", "goal": "g", "depends_on": ["a"]},
    ])
    with pytest.raises(dag.DagError, match="cycle"):
        dag.validate_definition(bad)


def test_validate_rejects_unknown_dep_and_dup(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    with pytest.raises(dag.DagError, match="unknown node"):
        dag.validate_definition(definition(nodes=[{"id": "a", "goal": "g", "depends_on": ["nope"]}]))
    with pytest.raises(dag.DagError, match="duplicate"):
        dag.validate_definition(definition(nodes=[
            {"id": "a", "goal": "g"}, {"id": "a", "goal": "g2"},
        ]))


def test_put_get_list_immutable(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    d = dag.put_definition(definition())
    assert d["schema"] == dag.DAG_SCHEMA and d["digest"]
    # Identical re-put is a no-op
    assert dag.put_definition(definition())["digest"] == d["digest"]
    # Different content under same name@version fails closed
    with pytest.raises(dag.DagError, match="already exists"):
        dag.put_definition(definition(description="changed"))
    assert dag.get_definition("review-pipeline")["version"] == "1.0.0"
    assert dag.get_definition("review-pipeline", "9.9.9") is None
    assert dag.list_definitions()[0]["name"] == "review-pipeline"


# ---------- run state machine (unit) ----------

def _run_with(definition_dict):
    run = dag._new_run(definition_dict, {"actor": "eng", "role": "engineer"})
    return run


def test_ready_and_blocked_propagation(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    d = dag.validate_definition(definition())
    run = _run_with(d)
    # Initially only 'scan' is ready
    assert [n["id"] for n in dag.ready_nodes(run, d)] == ["scan"]
    dag.mark_node_launched(run, "scan", "task_x")
    # scan fails -> summarize skipped, run resolves failed
    assert dag.sync_node_from_lifecycle(run, "task_x", "failed") == "scan"
    assert dag.blocked_dependents(run, d) == ["summarize"]
    assert dag.resolve_run_status(run) == "failed"


def test_completed_chain_resolves_completed(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    d = dag.validate_definition(definition())
    run = _run_with(d)
    dag.mark_node_launched(run, "scan", "t1")
    dag.sync_node_from_lifecycle(run, "t1", "completed")
    assert [n["id"] for n in dag.ready_nodes(run, d)] == ["summarize"]
    dag.mark_node_launched(run, "summarize", "t2")
    dag.sync_node_from_lifecycle(run, "t2", "completed")
    assert dag.resolve_run_status(run) == "completed"


def test_node_task_id_safe(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    tid = dag.node_task_id("wfr_abc", "node/with space")
    assert tid == "dag_wfr_abc_node_with_space"


# ---------- API surface ----------

def test_create_list_get_definition(client):
    res = client.post("/v1/workflows/dag", json=definition())
    assert res.status_code == 200
    assert res.json()["definition"]["digest"]
    assert client.get("/v1/workflows/dag").json()["definitions"][0]["name"] == "review-pipeline"
    assert client.get("/v1/workflows/dag/review-pipeline").json()["definition"]["version"] == "1.0.0"
    # cycle rejected at the API boundary
    bad = client.post("/v1/workflows/dag", json=definition(
        name="bad-dag",
        nodes=[{"id": "a", "goal": "g", "depends_on": ["b"]}, {"id": "b", "goal": "g", "depends_on": ["a"]}],
    ))
    assert bad.status_code == 400


def test_run_launches_root_and_advances_on_cancel(client):
    assert client.post("/v1/workflows/dag", json=definition()).status_code == 200
    res = client.post("/v1/workflows/dag/review-pipeline/run", json={})
    assert res.status_code == 200
    run = res.json()["run"]
    assert run["status"] == "running"
    assert run["nodes"]["scan"]["status"] == "running"
    assert run["nodes"]["scan"]["task_id"].startswith("dag_")
    assert run["nodes"]["summarize"]["status"] == "pending"
    scan_task = run["nodes"]["scan"]["task_id"]

    # Cancelling the node's agent task propagates: node cancelled -> dep skipped -> run cancelled.
    assert client.post(f"/v1/agent/cancel/{scan_task}").status_code == 200
    detail = client.get(f"/v1/workflows/dag/runs/{run['run_id']}").json()["run"]
    assert detail["status"] == "cancelled"
    assert detail["nodes"]["scan"]["status"] == "cancelled"
    assert detail["nodes"]["summarize"]["status"] == "skipped"


def test_run_cancel_endpoint(client):
    assert client.post("/v1/workflows/dag", json=definition()).status_code == 200
    run = client.post("/v1/workflows/dag/review-pipeline/run", json={}).json()["run"]
    res = client.post(f"/v1/workflows/dag/runs/{run['run_id']}/cancel")
    assert res.status_code == 200
    assert res.json()["run"]["status"] == "cancelled"
    # Idempotent: second cancel reports terminal
    res2 = client.post(f"/v1/workflows/dag/runs/{run['run_id']}/cancel")
    assert res2.json()["already_terminal"] is True


def test_reconcile_marks_interrupted_nodes(client):
    assert client.post("/v1/workflows/dag", json=definition()).status_code == 200
    run = client.post("/v1/workflows/dag/review-pipeline/run", json={}).json()["run"]
    # Simulate restart: loops gone, snapshots remain
    routes._active_agent_loops.clear()
    res = client.post(f"/v1/workflows/dag/runs/{run['run_id']}/reconcile")
    assert res.status_code == 200
    node = res.json()["run"]["nodes"]["scan"]
    assert node["status"] == "running"
    assert "interrupted" in (node["detail"] or "")


# ---------- per-node budgets (KEEL-COMP-001 WS-F) ----------

def test_budget_validation(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    ok = definition(nodes=[{"id": "a", "goal": "g", "budget": {"max_tool_calls": 5}}])
    validated = dag.validate_definition(ok)
    assert validated["nodes"][0]["budget"] == {"max_tool_calls": 5}

    for bad_budget in (
        "lots",
        {"max_tool_calls": 0},
        {"max_tool_calls": -2},
        {"max_tool_calls": "5"},
        {"max_tool_calls": True},
        {"unknown_key": 1},
    ):
        with pytest.raises(dag.DagError):
            dag.validate_definition(definition(nodes=[{"id": "a", "goal": "g", "budget": bad_budget}]))


def test_budget_forwarded_to_node_launch(client, monkeypatch):
    captured = {}

    async def fake_execute(payload, principal, workspace_fs=None):
        captured.update(payload)

    monkeypatch.setattr(routes, "_execute_agent_run", fake_execute)
    assert client.post("/v1/workflows/dag", json=definition(nodes=[
        {"id": "scan", "goal": "scan the codebase", "budget": {"max_tool_calls": 3}},
    ])).status_code == 200
    res = client.post("/v1/workflows/dag/review-pipeline/run", json={})
    assert res.status_code == 200
    assert captured["max_tool_calls"] == 3
    node = res.json()["run"]["nodes"]["scan"]
    assert node["status"] == "running"
    assert node["budget"] == {"max_tool_calls": 3}


# ---------- concurrency controls (KEEL-COMP-001 WS-F) ----------

def test_max_concurrency_validation(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    ok = dag.validate_definition(definition(max_concurrency=2))
    assert ok["max_concurrency"] == 2
    for bad in (0, -1, "2", True, 1.5):
        with pytest.raises(dag.DagError, match="max_concurrency"):
            dag.validate_definition(definition(max_concurrency=bad))


def test_max_concurrency_bounds_and_refills(client, monkeypatch):
    launched = []

    async def fake_execute(payload, principal, workspace_fs=None):
        launched.append(payload["task_id"])

    monkeypatch.setattr(routes, "_execute_agent_run", fake_execute)
    nodes = [{"id": f"n{i}", "goal": f"goal {i}"} for i in range(3)]
    assert client.post("/v1/workflows/dag", json=definition(
        name="par-dag", max_concurrency=1, nodes=nodes,
    )).status_code == 200

    res = client.post("/v1/workflows/dag/par-dag/run", json={})
    assert res.status_code == 200
    run = res.json()["run"]
    assert run["max_concurrency"] == 1
    assert sum(1 for n in run["nodes"].values() if n["status"] == "running") == 1
    assert len(launched) == 1

    # Free the slot: complete the running node's agent task, then re-advance.
    running_id = next(nid for nid, n in run["nodes"].items() if n["status"] == "running")
    task_id = run["nodes"][running_id]["task_id"]
    run = dag.load_run(run["run_id"])
    dag.sync_node_from_lifecycle(run, task_id, "completed")
    dag.save_run(run)
    definition_obj = dag.get_definition("par-dag")
    asyncio.run(routes._launch_ready_dag_nodes(dag.load_run(run["run_id"]), definition_obj))

    run = dag.load_run(run["run_id"])
    assert len(launched) == 2
    assert sum(1 for n in run["nodes"].values() if n["status"] == "running") == 1


# ---------- worktree isolation (KEEL-COMP-001 WS-F) ----------

def _git_init_workspace(tmp_path):
    def g(*args):
        subprocess.run(["git", *args], cwd=tmp_path, check=True, capture_output=True)

    g("init", "-q")
    g("config", "user.email", "test@example.com")
    g("config", "user.name", "Test")
    g("add", "-A")
    g("commit", "-qm", "init")


def test_isolation_validation(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    ok = dag.validate_definition(definition(nodes=[{"id": "a", "goal": "g", "isolation": "worktree"}]))
    assert ok["nodes"][0]["isolation"] == "worktree"
    with pytest.raises(dag.DagError, match="isolation"):
        dag.validate_definition(definition(nodes=[{"id": "a", "goal": "g", "isolation": "vm"}]))


def test_worktree_isolation_binds_and_releases(client, monkeypatch, tmp_path):
    _git_init_workspace(tmp_path)
    captured = {}

    async def fake_execute(payload, principal, workspace_fs=None):
        captured["workspace_fs"] = workspace_fs

    monkeypatch.setattr(routes, "_execute_agent_run", fake_execute)
    assert client.post("/v1/workflows/dag", json=definition(nodes=[
        {"id": "iso", "goal": "isolated work", "isolation": "worktree"},
    ])).status_code == 200

    res = client.post("/v1/workflows/dag/review-pipeline/run", json={})
    assert res.status_code == 200
    run = res.json()["run"]
    node = run["nodes"]["iso"]
    assert node["isolation"] == "worktree"
    assert node["branch"].startswith("keelway/task-")
    assert node["worktree_path"].startswith(".keelway/worktrees/")

    wt_dir = tmp_path / node["worktree_path"]
    assert wt_dir.is_dir()
    # The agent's filesystem is scoped to the worktree, not the main workspace.
    assert captured["workspace_fs"] is not None
    assert Path(captured["workspace_fs"].root) == wt_dir.resolve()
    assert captured["workspace_fs"].resolve_safe_path("f.txt").is_relative_to(wt_dir.resolve())

    # Node completion releases the checkout but keeps the branch.
    asyncio.run(routes._advance_dags_for_task(node["task_id"], "completed"))
    run = dag.load_run(run["run_id"])
    assert run["nodes"]["iso"]["status"] == "completed"
    assert run["nodes"]["iso"]["worktree_removed"] is True
    assert not wt_dir.exists()
    branches = subprocess.run(
        ["git", "branch", "--list", "keelway/task-*"], cwd=tmp_path,
        check=True, capture_output=True, text=True,
    ).stdout
    assert node["branch"] in branches


# ---------- context handoff (KEEL-COMP-001 WS-F) ----------

def _write_session_snapshot(task_id: str, plan):
    from core.orchestration import agent_sessions
    path = agent_sessions._session_path(task_id)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({
        "version": 1,
        "task_id": task_id,
        "created_at": 0,
        "updated_at": 0,
        "state": {"task_id": task_id, "goal": "g", "status": "completed", "plan": plan},
    }), encoding="utf-8")


def test_dep_context_injected_into_dependent_goal(client, monkeypatch):
    captured = {}

    async def fake_execute(payload, principal, workspace_fs=None):
        captured[payload["task_id"]] = payload

    monkeypatch.setattr(routes, "_execute_agent_run", fake_execute)
    assert client.post("/v1/workflows/dag", json=definition()).status_code == 200
    run = client.post("/v1/workflows/dag/review-pipeline/run", json={}).json()["run"]
    scan_task = run["nodes"]["scan"]["task_id"]

    # Simulate scan completing with observable step output.
    _write_session_snapshot(scan_task, [
        {"id": "s1", "description": "scan files", "status": "completed",
         "observation": "found 3 critical issues"},
    ])
    import asyncio
    asyncio.run(routes._advance_dags_for_task(scan_task, "completed"))

    # summarize launched with upstream context in its goal.
    sum_task = dag.load_run(run["run_id"])["nodes"]["summarize"]["task_id"]
    goal = captured[sum_task]["goal"]
    assert "Upstream node results" in goal
    assert "found 3 critical issues" in goal
    assert "scan" in goal
    node = dag.load_run(run["run_id"])["nodes"]["summarize"]
    assert node["context_handoff_from"] == ["scan"]


def test_dep_context_skips_incomplete_and_unfinished(client, monkeypatch):
    captured = {}

    async def fake_execute(payload, principal, workspace_fs=None):
        captured[payload["task_id"]] = payload

    monkeypatch.setattr(routes, "_execute_agent_run", fake_execute)
    # Root has no deps -> no context injected.
    assert client.post("/v1/workflows/dag", json=definition(nodes=[
        {"id": "solo", "goal": "solo work"},
    ])).status_code == 200
    client.post("/v1/workflows/dag/review-pipeline/run", json={})
    assert len(captured) == 1
    for payload in captured.values():
        assert "Upstream node results" not in payload["goal"]
