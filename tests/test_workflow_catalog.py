"""KEEL-COMP-001 WS-L: horizontal workflow catalog + measurable scorecards."""

import time

import pytest
from fastapi.testclient import TestClient

from core.api import routes
from core.main import app
from core.orchestration import dag, workflow_catalog
from core.orchestration.workflows_spec import WORKFLOWS_SPEC_SCHEMA, workflows_spec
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


# ---------- catalog unit ----------

def test_catalog_lists_implemented_and_honest_gaps(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    entries = workflow_catalog.catalog()
    implemented = [e for e in entries if e.get("implemented")]
    gaps = [e for e in entries if not e.get("implemented")]
    assert len(implemented) == len(workflow_catalog.BUILTIN_WORKFLOWS)
    assert {e["domain"] for e in implemented} == {
        "research", "docs", "compliance", "data_analysis", "support", "business_ops",
    }
    assert {e["domain"] for e in gaps} == {"marketing", "finance"}
    assert all(e.get("reason") for e in gaps)


def test_every_builtin_definition_validates(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    for entry in workflow_catalog.BUILTIN_WORKFLOWS:
        definition = dag.validate_definition(entry["definition"])
        assert definition["name"] == entry["workflow_id"]
        assert definition["digest"]
        ids = [n["id"] for n in definition["nodes"]]
        assert len(ids) == len(set(ids))


def test_get_entry_returns_validated_definition(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    entry = workflow_catalog.get_entry("compliance-scan")
    assert entry["domain"] == "compliance"
    assert entry["definition"]["schema"] == dag.DAG_SCHEMA
    assert entry["metrics"]
    assert workflow_catalog.get_entry("no-such-workflow") is None


def test_install_registers_immutable_definition(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    definition = workflow_catalog.install("research-brief")
    assert dag.get_definition("research-brief")["digest"] == definition["digest"]
    # Idempotent identical re-install; conflicting version content fails closed.
    assert workflow_catalog.install("research-brief")["digest"] == definition["digest"]
    with pytest.raises(KeyError):
        workflow_catalog.install("no-such-workflow")


# ---------- scorecard unit ----------

def _finished_run(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    definition = dag.put_definition(workflow_catalog.get_entry("research-brief")["definition"])
    run = dag.create_run(definition, {"actor": "tester", "role": "OWNER"})
    t0 = time.time() - 10
    for i, (nid, st) in enumerate(run["nodes"].items()):
        st["status"] = "completed" if nid != "cite" else "failed"
        st["task_id"] = f"task-{i}"
        st["started_at"] = t0 + i
        st["ended_at"] = t0 + i + 1.5
    run["status"] = "failed"
    dag.save_run(run)
    return run


def test_score_run_computes_real_metrics(tmp_path, monkeypatch):
    run = _finished_run(tmp_path, monkeypatch)
    card = workflow_catalog.score_run(run)
    assert card["schema"] == "keelway.workflow-scorecard/v1"
    assert card["terminal"] is True
    assert card["node_count"] == 3
    assert card["status_counts"] == {"completed": 2, "failed": 1}
    assert card["completion_rate"] == pytest.approx(2 / 3, abs=1e-4)
    assert card["task_linkage"] == {"linked": 3, "total": 3}
    assert len(card["node_durations_s"]) == 3
    assert card["wall_time_s"] == pytest.approx(3.5, abs=0.01)


def test_score_run_running_run_reports_partial(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    definition = dag.put_definition(workflow_catalog.get_entry("dataset-profile")["definition"])
    run = dag.create_run(definition, {"actor": "tester", "role": "OWNER"})
    card = workflow_catalog.score_run(run)
    assert card["terminal"] is False
    assert card["completion_rate"] == 0.0
    assert card["wall_time_s"] is None


# ---------- endpoints ----------

def test_catalog_endpoints(client):
    res = client.get("/v1/workflows/catalog")
    assert res.status_code == 200
    domains = {e["domain"] for e in res.json()["catalog"]}
    assert "research" in domains and "finance" in domains

    entry = client.get("/v1/workflows/catalog/incident-triage").json()
    assert entry["definition"]["schema"] == dag.DAG_SCHEMA
    assert client.get("/v1/workflows/catalog/nope").status_code == 404

    install = client.post("/v1/workflows/catalog/incident-triage/install")
    assert install.status_code == 200
    name = install.json()["definition"]["name"]
    assert client.get(f"/v1/workflows/dag/{name}").status_code == 200


def test_run_scorecard_endpoint(client):
    definition = dag.put_definition(workflow_catalog.get_entry("ops-review")["definition"])
    run = dag.create_run(definition, {"actor": "tester", "role": "OWNER"})
    run["status"] = "completed"
    for st in run["nodes"].values():
        st["status"] = "completed"
        st["task_id"] = "t-1"
        st["started_at"], st["ended_at"] = time.time(), time.time() + 2
    dag.save_run(run)

    res = client.get(f"/v1/workflows/dag/runs/{run['run_id']}/scorecard")
    assert res.status_code == 200
    card = res.json()["scorecard"]
    assert card["terminal"] is True and card["completion_rate"] == 1.0
    assert client.get("/v1/workflows/dag/runs/wfr_missing/scorecard").status_code == 404


def test_workflows_spec_honest_scoring():
    spec = workflows_spec()
    assert spec["schema"] == WORKFLOWS_SPEC_SCHEMA
    s = spec["summary"]
    assert s["unsupported"] == 2  # marketing + finance
    assert s["partial"] == 0
    statuses = {c["capability"]: c["status"] for c in spec["capabilities"]}
    assert statuses["marketing_workflow"] == "unsupported"
    assert statuses["finance_workflow"] == "unsupported"
    assert statuses["measurable_scorecards"] == "supported"
    coverage = spec["domain_coverage"]
    assert set(coverage["unimplemented"]) == {"finance", "marketing"}
