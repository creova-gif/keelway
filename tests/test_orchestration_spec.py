"""Tests for the KEEL-COMP-001 WS-F orchestration spec."""

from fastapi.testclient import TestClient

from core.main import app
from core.orchestration.orchestration_spec import (
    ORCHESTRATION_CAPABILITIES,
    orchestration_spec,
    spec_statuses,
)


def test_schema_and_shape():
    spec = orchestration_spec()
    assert spec["schema"] == "keelway.orchestration-spec/v1"
    assert len(spec["capabilities"]) == len(ORCHESTRATION_CAPABILITIES) == 12
    for cap in spec["capabilities"]:
        assert cap["status"] in spec_statuses()
        assert cap["capability"]
        assert cap["evidence"]
        assert cap["substrate"]


def test_budget_allocation_supported_with_honest_scope():
    spec = orchestration_spec()
    budget = next(c for c in spec["capabilities"]
                  if c["capability"] == "budget_allocation")
    assert budget["status"] == "supported"
    # honest scoping: tool-call budgets only — token/cost budgets disclosed as missing
    assert "max_tool_calls" in budget["evidence"]
    assert "NOT" in budget["notes"] or "not" in budget["notes"].lower()


def test_no_unsupported_capabilities_remain():
    spec = orchestration_spec()
    assert spec["summary"]["unsupported"] == 0


def test_core_orchestration_supported():
    spec = orchestration_spec()
    by_cap = {c["capability"]: c for c in spec["capabilities"]}
    for name in ("sequential_execution", "dag_definition", "observability", "scheduling",
                 "loop_guards", "budget_allocation", "parallel_execution", "worktree_isolation",
                 "context_handoff", "durability", "cancellation", "supervisor_worker"):
        assert by_cap[name]["status"] == "supported", name


def test_supervisor_worker_supported_with_honest_scope():
    spec = orchestration_spec()
    by_cap = {c["capability"]: c for c in spec["capabilities"]}
    sup = by_cap["supervisor_worker"]
    assert sup["status"] == "supported"
    assert "_spawn_declared_workers" in sup["evidence"]
    # honest scoping: deterministic spec-driven spawning, not LLM-planned
    # decomposition or separate agent processes
    assert "deterministic" in sup["notes"] or "spec-driven" in sup["notes"]


def test_durability_supported_with_honest_resume_scope():
    spec = orchestration_spec()
    dur = next(c for c in spec["capabilities"] if c["capability"] == "durability")
    assert dur["status"] == "supported"
    assert "team-plans" in dur["evidence"]
    # honest scoping: resume continues pending work, does not retry failed nodes
    assert "not retry" in dur["notes"] or "never" in dur["notes"]


def test_summary_counts_match():
    spec = orchestration_spec()
    s = spec["summary"]
    assert s["supported"] + s["partial"] + s["unsupported"] == s["total"] == 12


def test_deterministic():
    assert orchestration_spec() == orchestration_spec()


def test_platform_endpoint():
    with TestClient(app) as client:
        resp = client.get("/v1/platform/orchestration/spec")
        assert resp.status_code == 200
        body = resp.json()
        assert body["schema"] == "keelway.orchestration-spec/v1"
        assert len(body["capabilities"]) == 12
