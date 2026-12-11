"""KEEL-COMP-001 WS-E — governed agent learning pipeline tests."""
from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from core.api.governance_routes import (
    get_governance_engine,
    router as governance_router,
    set_learning_pipeline,
)
from core.kstack.registry import KStackRegistry
from core.security.auth import Principal, current_principal
from core.security.learning_governance import GovernedLearningPipeline
from core.security.learning_spec import LEARNING_CAPABILITIES, learning_spec
from core.security.rbac import Role
from core.security.tenant_governance import GovernanceError, TenantGovernanceEngine

SKILL_MD = """---
name: flaky-retry
role: engineer
description: Retry transient test flakes with backoff
permissions: []
inputs: {}
outputs: {}
---
Re-run failed tests once before declaring a real failure.
"""


@pytest.fixture
def engine() -> TenantGovernanceEngine:
    return TenantGovernanceEngine()


@pytest.fixture
def skills(tmp_path) -> KStackRegistry:
    return KStackRegistry(storage_dir=tmp_path / "kstack")


@pytest.fixture
def pipeline(engine: TenantGovernanceEngine, skills: KStackRegistry, tmp_path) -> GovernedLearningPipeline:
    return GovernedLearningPipeline(tmp_path, engine, skills_registry=skills, min_eval_score=0.7)


def test_propose_gates_on_eval_score(pipeline: GovernedLearningPipeline) -> None:
    low = pipeline.propose("weak-skill", SKILL_MD, eval_score=0.3, actor="agent-1")
    assert low.status == "proposed"
    high = pipeline.propose("strong-skill", SKILL_MD, eval_score=0.9, actor="agent-1")
    assert high.status == "eval_gated"


def test_below_threshold_cannot_promote(pipeline: GovernedLearningPipeline) -> None:
    cand = pipeline.propose("premature", SKILL_MD, eval_score=0.2, actor="agent-1")
    with pytest.raises(GovernanceError) as exc:
        pipeline.promote(cand.candidate_id, approver="operator")
    assert exc.value.status_code == 409


def test_proposer_cannot_self_approve(pipeline: GovernedLearningPipeline) -> None:
    cand = pipeline.propose("selfish-skill", SKILL_MD, eval_score=0.95, actor="agent-1")
    with pytest.raises(GovernanceError) as exc:
        pipeline.promote(cand.candidate_id, approver="agent-1")
    assert exc.value.status_code == 403


def test_promotion_versions_artifact_and_imports(
    pipeline: GovernedLearningPipeline, skills: KStackRegistry
) -> None:
    cand = pipeline.propose("flaky-retry", SKILL_MD, eval_score=0.85, actor="agent-1")
    promoted = pipeline.promote(cand.candidate_id, approver="operator")
    assert promoted.status == "promoted" and promoted.version == 1
    assert promoted.artifact_path and promoted.artifact_path.endswith(".v1.md")
    # live in the skill registry
    assert skills.get_skill("flaky-retry") is not None


def test_rollback_revokes_live_skill(
    pipeline: GovernedLearningPipeline, skills: KStackRegistry
) -> None:
    cand = pipeline.propose("flaky-retry", SKILL_MD, eval_score=0.85, actor="agent-1")
    pipeline.promote(cand.candidate_id, approver="operator")
    rolled = pipeline.rollback(cand.candidate_id, approver="operator", reason="regression")
    assert rolled.status == "rolled_back" and rolled.decision_reason == "regression"
    assert skills.get_skill("flaky-retry").revoked


def test_lifecycle_is_audited(pipeline: GovernedLearningPipeline) -> None:
    cand = pipeline.propose("audited", SKILL_MD, eval_score=0.9, actor="agent-1")
    pipeline.promote(cand.candidate_id, approver="operator")
    pipeline.rollback(cand.candidate_id, approver="operator", reason="test")
    actions = [e.action for e in pipeline._engine.audit_log.list_entries()]
    assert "learning.propose" in actions
    assert "learning.promote" in actions
    assert "learning.rollback" in actions


@pytest.fixture
def api_client(
    engine: TenantGovernanceEngine, pipeline: GovernedLearningPipeline
) -> TestClient:
    set_learning_pipeline(pipeline)
    test_app = FastAPI()
    test_app.include_router(governance_router)
    test_app.dependency_overrides[get_governance_engine] = lambda: engine
    with TestClient(test_app) as client:
        yield client
    set_learning_pipeline(None)


def test_learning_endpoints_roundtrip(api_client: TestClient) -> None:
    res = api_client.post(
        "/v1/governance/learning/candidates",
        json={"name": "flaky-retry", "skill_markdown": SKILL_MD, "eval_score": 0.9,
              "eval_evidence": {"samples": 42, "method": "parity"}},
    )
    assert res.status_code == 201, res.text
    cand_id = res.json()["candidate"]["candidate_id"]
    assert res.json()["candidate"]["status"] == "eval_gated"

    listed = api_client.get("/v1/governance/learning/candidates").json()
    assert listed["total"] == 1

    promoted = api_client.post(f"/v1/governance/learning/candidates/{cand_id}/promote")
    assert promoted.status_code == 200, promoted.text
    assert promoted.json()["candidate"]["status"] == "promoted"

    rolled = api_client.post(
        f"/v1/governance/learning/candidates/{cand_id}/rollback", json={"reason": "regression"}
    )
    assert rolled.status_code == 200 and rolled.json()["candidate"]["status"] == "rolled_back"

    audit = api_client.get("/v1/governance/audit").json()
    assert audit["chain_valid"] is True
    assert any("learning." in e["action"] for e in audit["entries"])


def test_promote_requires_tier3_role(api_client: TestClient) -> None:
    """PHONE/ENGINEER principals cannot promote — APPROVE_TIER3 is owner/admin only."""
    res = api_client.post(
        "/v1/governance/learning/candidates",
        json={"name": "flaky-retry", "skill_markdown": SKILL_MD, "eval_score": 0.9},
    )
    cand_id = res.json()["candidate"]["candidate_id"]
    api_client.app.dependency_overrides[current_principal] = lambda: Principal(actor="eng", role=Role.ENGINEER)
    denied = api_client.post(f"/v1/governance/learning/candidates/{cand_id}/promote")
    assert denied.status_code == 403


def test_learning_spec_scoring() -> None:
    spec = learning_spec()
    assert spec["schema"] == "keelway.learning-spec/v1"
    assert len(spec["capabilities"]) == len(LEARNING_CAPABILITIES) == 8
    by_name = {c["capability"]: c for c in spec["capabilities"]}
    assert by_name["automated_skill_mining"]["status"] == "unsupported"
    assert spec["summary"]["supported"] == 7
    assert spec["summary"]["unsupported"] == 1
