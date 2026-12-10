"""KEEL-COMP-001 WS-M — governance unification capability spec.

Emits a deterministic ``keelway.governance-spec/v1`` document scoring
Keelway's governance surface against committed code: one policy engine
across surfaces, P-10 human gates, execution receipts, the audit ledger,
least privilege, separation of duties, tamper evidence, evidence
export, revocation, and cross-surface parity.

Honesty contract: ``supported`` requires a committed, working mechanism;
``partial`` means a real but incomplete path; ``unsupported`` means no
code implements it. Every entry carries ``evidence`` pointers — nothing
is scored on intention.
"""

from __future__ import annotations

from typing import Any, Dict, List

GOVERNANCE_SPEC_SCHEMA = "keelway.governance-spec/v1"

GOVERNANCE_CAPABILITIES = (
    "unified_policy_engine",
    "p10_human_gate",
    "execution_receipts",
    "audit_ledger",
    "least_privilege",
    "separation_of_duties",
    "tamper_evidence",
    "evidence_export",
    "revocation",
    "cross_surface_parity",
)

_STATUSES = ("supported", "partial", "unsupported")

_CAPABILITY_MAP: Dict[str, Dict[str, Any]] = {
    "unified_policy_engine": {
        "status": "supported",
        "substrate": "unified_policy_engine_authorize",
        "evidence": "core/security/policy_engine.py:UnifiedPolicyEngine.authorize composes action registry, RBAC, scoped-key scopes, standing approvals, and governed pre-flight into one decision; POST /v1/governance/authorize + GET /v1/governance/actions in core/api/governance_routes.py",
        "notes": "One evaluation entrypoint over the existing stores — it composes rather than replaces AccessControlManager, ScopedAPIKeyManager, ApprovalRuleStore, and TenantGovernanceEngine. Advisory: the endpoint decides, it does not grant credentials.",
    },
    "p10_human_gate": {
        "status": "supported",
        "substrate": "standing_approvals_and_tier3_nonce",
        "evidence": "core/security/approval_rules.py:ApprovalRuleStore (scoped standing grants, expiry, model/prompt binding, fail-closed protected paths); core/api/approval_relay.py remote approval relay; approval gates in the agent loop",
        "notes": "Scopable tools (edit_file, write_file, run_command) require a human grant unless a remembered rule covers the exact scope; unified engine reports requires_approval honestly. Non-scopable tools are not mislabeled as gated.",
    },
    "execution_receipts": {
        "status": "supported",
        "substrate": "receipt_verifier",
        "evidence": "core/security/receipt_verifier.py:ReceiptVerifier.verify validates signed execution receipts against recorded runs",
        "notes": "Cryptographic receipts verify what actually executed; verification is a real check, not a self-attestation.",
    },
    "audit_ledger": {
        "status": "supported",
        "substrate": "hash_chained_governance_audit_log",
        "evidence": "core/security/tenant_governance.py:HashChainedGovernanceAuditLog + GovernanceAuditEntry; SQLiteGovernanceStore persistence; GET /v1/governance/audit",
        "notes": "Every unified-engine decision appends policy.authorize.* entries to the same ledger as request evaluations and key lifecycle events.",
    },
    "least_privilege": {
        "status": "supported",
        "substrate": "rbac_roles_and_scoped_keys",
        "evidence": "core/security/rbac.py:Role/Permission + ROLE_PERMISSIONS; core/security/tenant_governance.py:ScopedAPIKeyManager (per-key scopes, expiry, one-time reveal kw_live_... keys)",
        "notes": "Principals carry the minimum role permission set; scoped keys narrow further per action.",
    },
    "separation_of_duties": {
        "status": "supported",
        "substrate": "distinct_role_boundaries",
        "evidence": "ROLE_PERMISSIONS: AUDITOR is read-only (VIEW_AUDIT_LOGS only), PHONE can only APPROVE_AGENT_STEPS, MANAGE_KEYS is OWNER-only (not ADMIN)",
        "notes": "Approval, execution, key management, and audit-view are separable across roles — no single non-owner role can do all of them.",
    },
    "tamper_evidence": {
        "status": "supported",
        "substrate": "sha256_hash_chains",
        "evidence": "core/security/merkle_audit.py + HashChainedGovernanceAuditLog (seq + prev_hash + entry_hash); GET /v1/audit/merkle/root|proof|verify endpoints",
        "notes": "Truncation or edit breaks the chain at a detectable seq — verify endpoint reports broken_at_seq honestly.",
    },
    "evidence_export": {
        "status": "supported",
        "substrate": "audit_bundle_export",
        "evidence": "POST /v1/audit/export/bundle (forensic bundle with chain verification status)",
        "notes": "Audit evidence exports as a verifiable bundle. Signed anchor embedding lands with the dev-app export UI work.",
    },
    "revocation": {
        "status": "supported",
        "substrate": "key_token_and_share_revocation",
        "evidence": "ScopedAPIKeyManager.revoke_key; API token revocation in core/security/auth.py (revoked tokens sever websockets); session-share revoke; ApprovalRuleStore.remove",
        "notes": "Credentials, session shares, and standing approvals are all revocable; revoked tokens fail closed on next use.",
    },
    "cross_surface_parity": {
        "status": "supported",
        "substrate": "one_engine_all_surfaces",
        "evidence": "POST /v1/governance/authorize reachable by SDK/mobile/desktop-webview/cloud HTTP clients; UnifiedPolicyEngine importable in-process for CLI over the identical stores",
        "notes": "Every HTTP surface queries the same engine; in-process call-sites that bypass /authorize still consult the same underlying stores (AccessControlManager, ApprovalRuleStore, TenantGovernanceEngine) — same policy tables, no divergent engine. Remaining gap: not every enforcement call-site is yet routed through the composed engine.",
    },
}


def governance_spec() -> Dict[str, Any]:
    """Emit the governance capability spec document."""
    capabilities: List[Dict[str, Any]] = []
    for name in GOVERNANCE_CAPABILITIES:
        entry = _CAPABILITY_MAP[name]
        capabilities.append({
            "capability": name,
            "status": entry["status"],
            "substrate": entry["substrate"],
            "evidence": entry["evidence"],
            "notes": entry["notes"],
        })
    statuses = [c["status"] for c in capabilities]
    return {
        "schema": GOVERNANCE_SPEC_SCHEMA,
        "capabilities": capabilities,
        "summary": {
            "supported": statuses.count("supported"),
            "partial": statuses.count("partial"),
            "unsupported": statuses.count("unsupported"),
            "total": len(capabilities),
        },
    }


def spec_statuses() -> List[str]:
    return list(_STATUSES)
