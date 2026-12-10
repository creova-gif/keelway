"""KEEL-COMP-001 WS-M — unified policy engine tests."""
from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import core.api.governance_routes as governance_routes
from core.api.governance_routes import (
    get_governance_engine,
    router as governance_router,
    set_approval_rules_store,
)
from core.security.approval_rules import ApprovalRuleStore
from core.security.auth import Principal
from core.security.governance_spec import GOVERNANCE_CAPABILITIES, governance_spec
from core.security.policy_engine import UnifiedPolicyEngine, registered_actions
from core.security.rbac import Role
from core.security.tenant_governance import TenantGovernanceEngine


@pytest.fixture
def engine() -> TenantGovernanceEngine:
    return TenantGovernanceEngine()


@pytest.fixture
def policy(engine: TenantGovernanceEngine, tmp_path) -> UnifiedPolicyEngine:
    return UnifiedPolicyEngine(engine, approval_rules=ApprovalRuleStore(tmp_path))


@pytest.fixture
def api_client(engine: TenantGovernanceEngine, tmp_path) -> TestClient:
    original = governance_routes._approval_rules_store
    set_approval_rules_store(ApprovalRuleStore(tmp_path))
    test_app = FastAPI()
    test_app.include_router(governance_router)
    test_app.dependency_overrides[get_governance_engine] = lambda: engine
    with TestClient(test_app) as client:
        yield client
    set_approval_rules_store(original)


OWNER = Principal(actor="owner@local", role=Role.OWNER)
AUDITOR = Principal(actor="audit@local", role=Role.AUDITOR)
PHONE = Principal(actor="phone@paired", role=Role.PHONE)


def test_owner_authorize_simple_action_allows_and_audits(
    engine: TenantGovernanceEngine, policy: UnifiedPolicyEngine
) -> None:
    decision = policy.authorize(OWNER, "audit.view")
    assert decision.allowed and decision.status_code == 200
    assert not decision.requires_approval
    outcomes = {c["layer"]: c["outcome"] for c in decision.checks}
    assert outcomes["registry"] == "pass" and outcomes["rbac"] == "pass"
    assert outcomes["key_scope"] == "skipped"  # not a scoped-key principal
    assert decision.audit_event_id is not None
    # The decision landed on the shared governance ledger.
    entries = engine.audit_log.list_entries()
    assert any(e.action == "policy.authorize.audit.view" and e.outcome == "allow" for e in entries)


def test_unregistered_action_fails_closed(
    engine: TenantGovernanceEngine, policy: UnifiedPolicyEngine
) -> None:
    decision = policy.authorize(OWNER, "root.everything")
    assert not decision.allowed and decision.status_code == 403
    assert decision.checks[0]["layer"] == "registry" and decision.checks[0]["outcome"] == "deny"
    assert "not a registered" in decision.reason
    assert any(
        e.action == "policy.authorize.root.everything" and e.outcome == "deny"
        for e in engine.audit_log.list_entries()
    )


def test_rbac_denies_permission_gap(policy: UnifiedPolicyEngine) -> None:
    denied = policy.authorize(AUDITOR, "agent.execute")
    assert not denied.allowed
    assert any(c["layer"] == "rbac" and c["outcome"] == "deny" for c in denied.checks)

    # Separation of duties: auditor CAN view the audit log.
    assert policy.authorize(AUDITOR, "audit.view").allowed
    # PHONE can approve agent steps but nothing else.
    assert policy.authorize(PHONE, "agent.step.approve").allowed
    assert not policy.authorize(PHONE, "key.manage").allowed


def test_scoped_key_scope_gate(policy: UnifiedPolicyEngine) -> None:
    denied = policy.authorize(OWNER, "dataset.export", key_scopes=["audit.view"])
    assert not denied.allowed
    assert any(c["layer"] == "key_scope" and c["outcome"] == "deny" for c in denied.checks)

    allowed = policy.authorize(OWNER, "dataset.export", key_scopes=["dataset.export"])
    assert allowed.allowed
    wildcard = policy.authorize(OWNER, "dataset.export", key_scopes=["*"])
    assert wildcard.allowed


def test_tool_invoke_requires_approval_then_standing_grant(
    policy: UnifiedPolicyEngine, tmp_path
) -> None:
    args = {"path": "src/app.py"}
    pending = policy.authorize(
        OWNER, "tool.invoke", tool_name="edit_file", tool_arguments=args
    )
    assert not pending.allowed and pending.requires_approval
    assert pending.approval_rule_id is None
    assert any(
        c["layer"] == "standing_approval" and c["outcome"] == "pending_approval"
        for c in pending.checks
    )

    rules = ApprovalRuleStore(tmp_path)
    rule, _ = rules.add("edit_file", "src/app.py", "tester")
    # The engine was constructed with its own store on the same path —
    # rebuild it to pick up the on-disk rule.
    policy_with_rules = UnifiedPolicyEngine(policy._governance, approval_rules=rules)
    covered = policy_with_rules.authorize(
        OWNER, "tool.invoke", tool_name="edit_file", tool_arguments=args
    )
    assert covered.allowed and not covered.requires_approval
    assert covered.approval_rule_id == rule.id

    # A different path is not covered by the standing grant.
    other = policy_with_rules.authorize(
        OWNER, "tool.invoke", tool_name="edit_file", tool_arguments={"path": "src/other.py"}
    )
    assert other.requires_approval and not other.allowed


def test_governed_preflight_denies_unknown_tenant(policy: UnifiedPolicyEngine) -> None:
    denied = policy.authorize(
        OWNER,
        "agent.execute",
        tenant_id="ghost-tenant",
        model="m",
        provider="local",
        category="open_weight",
    )
    assert not denied.allowed
    assert any(c["layer"] == "preflight" and c["outcome"] == "deny" for c in denied.checks)


def test_governed_preflight_allows_seeded_default_tenant(policy: UnifiedPolicyEngine) -> None:
    allowed = policy.authorize(
        OWNER,
        "agent.execute",
        model="keelway-core:7b",
        provider="local",
        category="open_weight",
    )
    assert allowed.allowed
    assert any(c["layer"] == "preflight" and c["outcome"] == "pass" for c in allowed.checks)


def test_authorize_endpoint_roundtrip(api_client: TestClient) -> None:
    actions = api_client.get("/v1/governance/actions").json()
    assert "agent.execute" in actions["actions"] and actions["total"] == len(registered_actions())

    res = api_client.post("/v1/governance/authorize", json={"action": "audit.view"})
    assert res.status_code == 200
    body = res.json()
    assert body["schema"] == "keelway.policy-decision/v1"
    assert body["allowed"] and body["actor"]

    denied = api_client.post("/v1/governance/authorize", json={"action": "nope"})
    assert denied.status_code == 200  # advisory endpoint; decision carries the denial
    assert not denied.json()["allowed"]

    audit = api_client.get("/v1/governance/audit").json()
    assert audit["chain_valid"] is True
    assert any("policy.authorize" in e["action"] for e in audit["entries"])


def test_governance_spec_scores_ten_capabilities() -> None:
    spec = governance_spec()
    assert spec["schema"] == "keelway.governance-spec/v1"
    assert len(spec["capabilities"]) == len(GOVERNANCE_CAPABILITIES) == 10
    for cap in spec["capabilities"]:
        assert cap["capability"] in GOVERNANCE_CAPABILITIES
        assert cap["status"] in ("supported", "partial", "unsupported")
        assert cap["evidence"], f"{cap['capability']} must carry evidence"
    assert spec["summary"]["total"] == 10
    assert spec["summary"]["supported"] + spec["summary"]["partial"] + spec["summary"]["unsupported"] == 10
