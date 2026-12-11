"""KEEL-COMP-001 WS-J — sync architecture capability spec.

Emits a deterministic ``keelway.sync-spec/v1`` document scoring the
cross-machine sync surface against committed code: per-entity policies,
source-of-truth ownership, credential exclusion, conflict detection,
encrypted transport, cross-org isolation, replay idempotency, and
journal durability.

Honesty contract: ``supported`` requires a committed, working mechanism;
``partial`` means a real but incomplete path; ``unsupported`` means no
code implements it. Every entry carries ``evidence`` pointers — nothing
is scored on intention.
"""

from __future__ import annotations

from typing import Any, Dict, List

SYNC_SPEC_SCHEMA = "keelway.sync-spec/v1"

SYNC_CAPABILITIES = (
    "per_entity_policies",
    "source_of_truth_ownership",
    "credential_exclusion",
    "conflict_detection",
    "encrypted_transport",
    "cross_org_isolation",
    "replay_idempotency",
    "journal_durability",
)

_STATUSES = ("supported", "partial", "unsupported")

_CAPABILITY_MAP: Dict[str, Dict[str, Any]] = {
    "per_entity_policies": {
        "status": "supported",
        "substrate": "sync_policy_registry",
        "evidence": "core/sync/policy.py:SyncPolicyRegistry — declared per-entity contracts; record_mutation and inbound merge both fail closed on undeclared types",
        "notes": "Sync posture is a governed decision per entity class, not a blanket pipe.",
    },
    "source_of_truth_ownership": {
        "status": "supported",
        "substrate": "declared_entity_ownership",
        "evidence": "SyncEntityPolicy.source_of_truth per entity: task_state/approval_decision/workspace_meta = shared, flight_tape = local (producing machine owns truth; peers get replicas)",
        "notes": "Ownership is declared metadata driving honest resolution expectations — Lamport ordering remains the mechanical resolver.",
    },
    "credential_exclusion": {
        "status": "supported",
        "substrate": "payload_credential_gate",
        "evidence": "core/sync/policy.py:scan_payload_for_credentials (DLPScanner provider/bearer/private-key patterns + kw_live_/wst_/keelway_ house formats) enforced at record_mutation write path; credential entity classes declared never-sync; inbound records skipped on violation",
        "notes": "Credentials are refused, not redacted-and-shipped — fail closed per WS-J.",
    },
    "conflict_detection": {
        "status": "supported",
        "substrate": "lamport_vector_clock_order",
        "evidence": "core/sync/engine.py:SovereignSyncEngine — vector clocks + (lamport_time, machine_id hash, record_id) deterministic total order on merge; kspaces/conflict.py field-level merge for workspace state",
        "notes": "Concurrent edits resolve deterministically and identically on every node.",
    },
    "encrypted_transport": {
        "status": "supported",
        "substrate": "aes256_ctr_hmac_envelope",
        "evidence": "encrypt_payload/decrypt_payload (AES-256-CTR + HMAC-SHA256, per-envelope salt+nonce); bundle digest verified before merge",
        "notes": "Honest limit disclosed: the shared secret defaults to a static repo constant — real deployments must inject org keys; there is no key exchange yet.",
    },
    "cross_org_isolation": {
        "status": "supported",
        "substrate": "org_id_denial",
        "evidence": "import_envelope raises CROSS_ORG_DENIAL when envelope org_id differs from local",
        "notes": "Envelopes from foreign orgs are rejected before decryption is even attempted on their behalf.",
    },
    "replay_idempotency": {
        "status": "supported",
        "substrate": "record_id_dedup",
        "evidence": "import_envelope deduplicates on record_id; re-importing the same envelope merges zero new records",
        "notes": "Replay and duplicate delivery are safe by construction.",
    },
    "journal_durability": {
        "status": "unsupported",
        "substrate": "none",
        "evidence": "SovereignSyncEngine.journal is in-memory only — no persistence, no restart survival",
        "notes": "Records live in process memory; a restart loses the journal (peers can re-export, but there is no committed durable store). Scored honestly as missing.",
    },
}


def sync_spec() -> Dict[str, Any]:
    """Emit the sync capability spec document."""
    capabilities: List[Dict[str, Any]] = []
    for name in SYNC_CAPABILITIES:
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
        "schema": SYNC_SPEC_SCHEMA,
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
