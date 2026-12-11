"""KEEL-COMP-001 WS-E — governed agent learning capability spec.

Emits a deterministic ``keelway.learning-spec/v1`` document scoring the
learning loop against committed code: outcome evaluation, skill
extraction, versioned artifacts, eval-gated promotion, rollback, the
no-self-weakening invariant, audit, and automated mining.

Honesty contract: ``supported`` requires a committed, working mechanism;
``partial`` means a real but incomplete path; ``unsupported`` means no
code implements it. Every entry carries ``evidence`` pointers — nothing
is scored on intention.
"""

from __future__ import annotations

from typing import Any, Dict, List

LEARNING_SPEC_SCHEMA = "keelway.learning-spec/v1"

LEARNING_CAPABILITIES = (
    "outcome_evaluation",
    "skill_extraction",
    "versioned_artifacts",
    "eval_gated_promotion",
    "rollback",
    "no_self_policy_weakening",
    "audit",
    "automated_skill_mining",
)

_STATUSES = ("supported", "partial", "unsupported")

_CAPABILITY_MAP: Dict[str, Dict[str, Any]] = {
    "outcome_evaluation": {
        "status": "supported",
        "substrate": "outcome_telemetry",
        "evidence": "core/models/outcome_telemetry.py:OutcomeTelemetry records per-provider per-task-class attempt outcomes with percentiles + error classes; core/platform/shadow_distillation.py parity scoring",
        "notes": "Real recorded telemetry feeds eval evidence on proposed candidates.",
    },
    "skill_extraction": {
        "status": "supported",
        "substrate": "governed_candidate_proposal",
        "evidence": "core/security/learning_governance.py:GovernedLearningPipeline.propose binds a skill artifact to its source task_class/provider + eval evidence",
        "notes": "Candidates carry provenance — which outcomes they were extracted from and the eval numbers justifying them.",
    },
    "versioned_artifacts": {
        "status": "supported",
        "substrate": "promoted_artifact_versions",
        "evidence": "promotion writes .keelway/kstack/promoted/<name>.v<N>.md with monotonically increasing versions; candidate record pins artifact_path",
        "notes": "Every promoted skill is a versioned, reviewable artifact on disk — not an ephemeral in-memory change.",
    },
    "eval_gated_promotion": {
        "status": "supported",
        "substrate": "threshold_gated_status",
        "evidence": "candidates with eval_score >= min_eval_score enter eval_gated; promote() rejects any other status (409); threshold configurable per pipeline",
        "notes": "Promotion requires demonstrated eval evidence — vibes don't ship.",
    },
    "rollback": {
        "status": "supported",
        "substrate": "promoted_skill_revocation",
        "evidence": "GovernedLearningPipeline.rollback → KStackRegistry.revoke_skill (skill leaves the live catalog) + rolled_back status + reason recorded",
        "notes": "A bad promotion is reversible and leaves a complete audit trail.",
    },
    "no_self_policy_weakening": {
        "status": "supported",
        "substrate": "tier3_gate_and_proposer_exclusion",
        "evidence": "promote/reject/rollback endpoints require Permission.APPROVE_TIER3 (OWNER+ADMIN only — PHONE/ENGINEER excluded); pipeline.promote rejects when approver == proposed_by",
        "notes": "Two independent checks: the API role gate and the pipeline's proposer-exclusion rule. An agent can propose improvements but can never ship them itself.",
    },
    "audit": {
        "status": "supported",
        "substrate": "hash_chained_learning_events",
        "evidence": "learning.propose / learning.promote / learning.reject / learning.rollback append to the shared HashChainedGovernanceAuditLog",
        "notes": "Every learning lifecycle transition is tamper-evident and attributable (proposer + approver both recorded).",
    },
    "automated_skill_mining": {
        "status": "unsupported",
        "substrate": "none",
        "evidence": "No component automatically mines outcome telemetry into proposed candidates — extraction is caller-driven today",
        "notes": "The eval substrate (telemetry, parity scoring) and the governance path exist, but nothing generates candidates autonomously. Scored honestly as missing rather than implied by the pipeline.",
    },
}


def learning_spec() -> Dict[str, Any]:
    """Emit the learning capability spec document."""
    capabilities: List[Dict[str, Any]] = []
    for name in LEARNING_CAPABILITIES:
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
        "schema": LEARNING_SPEC_SCHEMA,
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
