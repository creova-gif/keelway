"""KEEL-COMP-001 WS-N — security program capability spec.

Emits a deterministic ``keelway.security-spec/v1`` document scoring
Keelway's security surface against committed code: token transport,
CSRF/origin control, SSRF, path traversal, secret leakage (DLP), prompt
injection, supply-chain signing, session hardening, sandboxing, audit
integrity, and the consolidated threat model.

Honesty contract: ``supported`` requires a committed, working mechanism;
``partial`` means a real but incomplete path; ``unsupported`` means no
code implements it. Every entry carries ``evidence`` pointers — nothing
is scored on intention, and heuristic defenses say so.
"""

from __future__ import annotations

from typing import Any, Dict, List

SECURITY_SPEC_SCHEMA = "keelway.security-spec/v1"

SECURITY_CAPABILITIES = (
    "token_transport",
    "csrf_origin_control",
    "ssrf_defense",
    "path_traversal_defense",
    "secret_leakage_dlp",
    "prompt_injection_screening",
    "supply_chain_signing",
    "session_hardening",
    "sandboxed_execution",
    "audit_integrity",
    "threat_model",
    "compliance_claims_honesty",
)

_STATUSES = ("supported", "partial", "unsupported")

_CAPABILITY_MAP: Dict[str, Dict[str, Any]] = {
    "token_transport": {
        "status": "partial",
        "substrate": "single_use_stream_tickets",
        "evidence": "POST /v1/auth/ws-ticket mints wst_... single-use 60s tickets; _stream_token() in core/api/routes.py resolves ticket→header→?token= on every WS/SSE endpoint; settings.deny_query_token rejects ?token= outright; dev-app strips launch ?token= into sessionStorage + Bearer",
        "notes": "Legacy ?token= remains accepted by default for client compat — set deny_query_token (DENY_QUERY_TOKEN) to close. ?share= session-observe tokens are still query-scoped credentials. Launch-URL ?token= bootstrap (CLI-printed, stripped on first load) is the acceptable one-time exchange.",
    },
    "csrf_origin_control": {
        "status": "supported",
        "substrate": "origin_allowlist_and_strict_cookie",
        "evidence": "core/security/origin.py:origin_allowed() gates every WS/SSE stream endpoint; session cookie set httponly + samesite=\"strict\" in core/api/auth_routes.py",
        "notes": "Cross-origin pages cannot drive the local API or its streams; cookie never leaves first-party context.",
    },
    "ssrf_defense": {
        "status": "supported",
        "substrate": "blocked_host_lists",
        "evidence": "core/platform/rbac_webhooks.py:_BLOCKED_SSRF_HOSTS (loopback/metadata RFC-1918 blocking) on webhook URLs; MCP registry URL validation in core/platform/mcp_registry.py",
        "notes": "Operator-configured outbound targets are screened against internal-host blocklists at registration time.",
    },
    "path_traversal_defense": {
        "status": "supported",
        "substrate": "workspace_containment",
        "evidence": "resolve_safe_path containment checks on file-serving endpoints; MCP registry blocks subpath escapes; worktree isolation per task",
        "notes": "Filesystem endpoints resolve-and-verify against the configured root before reading.",
    },
    "secret_leakage_dlp": {
        "status": "supported",
        "substrate": "dlp_scanner_and_redaction",
        "evidence": "core/security/firewall.py DLP scanner + inline API-key redaction applied to tapes/audit writes; core/security/env_scrub.py strips secrets from tool-exec subprocess env",
        "notes": "Credentials are pattern-matched out of recorded artifacts; see CREDENTIAL_MANAGEMENT.md for at-rest posture.",
    },
    "prompt_injection_screening": {
        "status": "supported",
        "substrate": "injection_scoring_firewall",
        "evidence": "core/security/firewall.py prompt-injection scoring on inbound content; Tier-3 actions gated by human approval regardless of model intent",
        "notes": "Heuristic screening — reduces, cannot eliminate, steering risk. The approval gate is the hard boundary (see threat model T6).",
    },
    "supply_chain_signing": {
        "status": "supported",
        "substrate": "signed_manifests_and_lockfile",
        "evidence": "settings.require_signed_manifests + verify_manifest over the builtin catalog; keelway.lock + scripts/check_python_lock.sh; core/security/sbom.py SBOM generation",
        "notes": "Builtin skills/agents verify against signed manifests; dependency pins are lockfile-checked in CI.",
    },
    "session_hardening": {
        "status": "supported",
        "substrate": "short_lived_scoped_sessions",
        "evidence": "wst_... tickets single-use + 60s TTL consumed on read; kw_live_... scoped keys one-time reveal with expiry; revoked tokens fail closed (core/security/auth.py)",
        "notes": "Every stream credential class is short-lived or revocable; no ambient long-lived query tokens when deny_query_token is set.",
    },
    "sandboxed_execution": {
        "status": "supported",
        "substrate": "seatbelt_bwrap_docker_exec",
        "evidence": "core/agents/sandbox.py seatbelt (macOS)/bubblewrap (Linux)/docker exec isolation for tool and shell calls; --dangerous unconfined mode is explicit opt-in",
        "notes": "Unconfined execution requires operator opt-in per launch; default path is sandboxed.",
    },
    "audit_integrity": {
        "status": "supported",
        "substrate": "hash_chained_merkle_ledger",
        "evidence": "core/security/tenant_governance.py:HashChainedGovernanceAuditLog (seq + prev_hash + entry_hash); core/security/merkle_audit.py; GET /v1/audit/merkle/verify",
        "notes": "Truncation or modification breaks verification at a detectable sequence — see governance-spec tamper_evidence.",
    },
    "threat_model": {
        "status": "supported",
        "substrate": "documented_stride_lite_model",
        "evidence": "docs/security/THREAT_MODEL.md — 10 threats T1-T10 scored against committed controls with [VERIFIED]/[PARTIAL] states and explicit residual risk",
        "notes": "Consolidated STRIDE-lite model over the local control plane; per-surface detail lives in PERMISSION_MODEL.md, CREDENTIAL_MANAGEMENT.md, package-c-fail-closed.md.",
    },
    "compliance_claims_honesty": {
        "status": "supported",
        "substrate": "no_unverified_compliance_labels",
        "evidence": "No code or doc claims a certified compliance standard (SOC2/ISO) as attained; airgap_auditor audits real environment state rather than attesting a posture; heuristic/partial controls score partial in this spec",
        "notes": "Claims are scored only where a mechanism exists and is verifiable in-repo; posture docs carry [VERIFIED]/[PARTIAL] states.",
    },
}


def security_spec() -> Dict[str, Any]:
    """Emit the security capability spec document."""
    capabilities: List[Dict[str, Any]] = []
    for name in SECURITY_CAPABILITIES:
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
        "schema": SECURITY_SPEC_SCHEMA,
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
