"""KEEL-COMP-001 WS-D — durable execution capability spec.

Emits a deterministic ``keelway.durable-exec/v1`` document describing how
Keelway's mandated durable-execution entity model maps onto committed code:
definition, revision, task, workflow, run, attempt, event,
tool_invocation, artifact, approval, checkpoint — plus the cross-cutting
capabilities (restart/resume, idempotency, replay, tamper evidence,
cross-process durability).

Honesty contract: every entity and capability is scored
``supported`` / ``partial`` / ``unsupported`` against real code paths only.
``supported`` requires committed persistence plus a working recovery path;
``partial`` means a real but incomplete mechanism exists (for example,
session snapshots resume only within one workspace and one process model);
``unsupported`` means no code implements it. Where an entity has no
first-class record today the spec names the nearest real substrate and
marks the gap explicitly — nothing is back-filled with implied support.
"""

from __future__ import annotations

from typing import Any, Dict, List

DURABLE_SPEC_SCHEMA = "keelway.durable-exec/v1"

# Mandated durable-execution entities (KEEL-COMP-001 WS-D).
DURABLE_ENTITIES = (
    "definition",
    "revision",
    "task",
    "workflow",
    "run",
    "attempt",
    "event",
    "tool_invocation",
    "artifact",
    "approval",
    "checkpoint",
)

# Cross-cutting durable-execution capabilities.
DURABLE_CAPABILITIES = (
    "restart_resume",
    "idempotency",
    "replay",
    "tamper_evidence",
    "cross_process_durability",
    "multi_tenant_isolation",
)

_STATUSES = ("supported", "partial", "unsupported")

# entity -> (status, substrate, evidence, notes)
_ENTITY_MAP: Dict[str, Dict[str, Any]] = {
    "definition": {
        "status": "supported",
        "substrate": "agent_manifest",
        "evidence": "core/agents/manifest.py:AgentManifest (versioned, signable declarative agent description)",
        "notes": "Manifest carries semver version, digest, and signature; loop_from_manifest rebuilds a runnable loop from it.",
    },
    "revision": {
        "status": "supported",
        "substrate": "manifest_registry_revisions",
        "evidence": "core/agents/registry.py:register_manifest (immutable name@version) + list_manifest_revisions; GET /v1/agents/registry/{name}/revisions",
        "notes": "Registry stores immutable per-version records with content digests; rollback = pin an older name@version ref. No semantic diff view between revisions.",
    },
    "task": {
        "status": "supported",
        "substrate": "task_id_session_snapshot",
        "evidence": "core/orchestration/agent_sessions.py:snapshot_agent/save_session; core/api/routes.py:POST /v1/agent/resume/{task_id}",
        "notes": "task_id keys a JSON session snapshot under .keelway/sessions plus a hash-chained flight tape under .keelway/recordings.",
    },
    "workflow": {
        "status": "supported",
        "substrate": "durable_dag_definitions_runs",
        "evidence": "core/orchestration/dag.py:keelway.workflow-dag/v1 + keelway.workflow-run/v1 under .keelway/workflows|workflow-runs; POST /v1/workflows/dag, /{name}/run, /runs/{id}/reconcile; advancement hooked in _publish_agent",
        "notes": "User-defined immutable DAGs of agent-run nodes with per-node durable status; deps gate launches, failures skip dependents. Single-host filesystem durability; interrupted nodes need manual agent-task resume (reconcile marks them honestly). Fixed-template runners + FlowScheduler remain alongside.",
    },
    "run": {
        "status": "supported",
        "substrate": "agent_loop_session",
        "evidence": "core/orchestration/agent_loop.py:AutonomousAgentLoop; session snapshot state carries goal/plan/status",
        "notes": "One run == one task_id session; state snapshot is written on every publish and survives process restart.",
    },
    "attempt": {
        "status": "supported",
        "substrate": "agent_attempt_records",
        "evidence": "core/orchestration/attempts.py:begin_attempt/finish_open_attempt; GET /v1/agent/attempts/{task_id}",
        "notes": "Each initial run and explicit/policy-gated resume opens a keelway.agent-attempt/v1 record under .keelway/attempts/, finalized on terminal lifecycle. Opt-in retry policy (core/orchestration/retry_policy.py) can auto-resume failed runs in-process.",
    },
    "event": {
        "status": "supported",
        "substrate": "flight_recorder_tape",
        "evidence": "core/orchestration/flight_recorder.py:FlightRecorder/FlightPlayer; .keelway/recordings/<task_id>.flight.json",
        "notes": "Append-only, hash-chained event tape with SHA-256 integrity verification (FlightPlayer.verify_integrity).",
    },
    "tool_invocation": {
        "status": "supported",
        "substrate": "tape_tool_events",
        "evidence": "tape events with event_type 'tool:<name>' carrying arguments + result payloads; core/orchestration/tape_replay.py re-executes them",
        "notes": "Recorded as tape events rather than a dedicated table; replay coverage is limited to workspace-pure tools.",
    },
    "artifact": {
        "status": "supported",
        "substrate": "tape_derived_artifact_registry",
        "evidence": "core/orchestration/artifacts.py:sync_artifacts/list_artifacts; GET /v1/agent/artifacts/{task_id}; synced in _publish_agent",
        "notes": "Content-addressed per-(task,path) records derived from tape file-mutating tool events; covers write_file/edit_file only — shell/model/external outputs are not artifacts.",
    },
    "approval": {
        "status": "supported",
        "substrate": "pending_approval_tape_fingerprint",
        "evidence": "core/orchestration/agent_sessions.py:pending_fingerprint/pending_matches_tape; core/api/approval_relay.py",
        "notes": "Pending approvals are fingerprinted against the tape's last approval_requested event; resume restores them only on exact match (fail-closed).",
    },
    "checkpoint": {
        "status": "supported",
        "substrate": "workspace_checkpoints_resume_binding",
        "evidence": "core/storage/workspace_fs.py:create_checkpoint(task_id)/latest_checkpoint_for_task/restore_checkpoint; POST /v1/agent/resume/{task_id} checkpoint_id|restore_checkpoint",
        "notes": "Git-stash + untracked-file checkpoints link to task_id and can be restored explicitly during resume (never implicit). EnvSnapshot container snapshots remain separate.",
    },
}

# capability -> (status, evidence, notes)
_CAPABILITY_MAP: Dict[str, Dict[str, Any]] = {
    "restart_resume": {
        "status": "supported",
        "evidence": "agent_sessions snapshot + POST /v1/agent/resume/{task_id}; tape-seeded recorder continuation via adopt_taped_recorder",
        "notes": "Explicit, audited resume only — loops never auto-resume unless a per-task retry policy sets auto_retry (core/orchestration/retry_policy.py). Resume is single-process/single-workspace; no leader election or distributed resume.",
    },
    "idempotency": {
        "status": "partial",
        "evidence": "core/api/idempotency.py + routes helpers: keys on POST /v1/agent/run, space-scoped runs, /v1/agent/step (explicit key or step_id), /v1/agent/approve, /v1/agent/cancel, /v1/agent/quorum-approve; core/billing/entitlements.py:billing dedup",
        "notes": "All agent mutating endpoints are idempotent (same key+payload replays with live state, different payload 409s); non-agent platform endpoints still lack keys.",
    },
    "replay": {
        "status": "partial",
        "evidence": "core/orchestration/tape_replay.py:areplay_tape — integrity-gated deterministic replay of workspace-pure tool events",
        "notes": "Replay verifies tape integrity and re-executes read/write/edit/list tools; model calls, shell commands, and external side effects are honestly reported skipped_not_replayable.",
    },
    "tamper_evidence": {
        "status": "supported",
        "evidence": "flight_recorder hash chain + FlightPlayer.verify_integrity; audit hash chain per AGENTS.md §6.5",
        "notes": "Any tape modification breaks the SHA-256 chain; replay refuses integrity_failed tapes outright.",
    },
    "cross_process_durability": {
        "status": "partial",
        "evidence": ".keelway/sessions + .keelway/recordings JSON files; SQLite WAL runtime",
        "notes": "State survives process restart on one host/workspace; there is no replication, remote worker handoff, or multi-node durability.",
    },
    "multi_tenant_isolation": {
        "status": "partial",
        "evidence": "core/security/tenant_governance.py; workspace-scoped sessions under .keelway/",
        "notes": "Tenant governance and workspace scoping exist; session/tape storage is per-workspace filesystem, not a tenant-keyed durable store.",
    },
}


def _entity_entry(name: str, spec: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "entity": name,
        "status": spec["status"],
        "substrate": spec.get("substrate"),
        "evidence": spec.get("evidence"),
        "notes": spec.get("notes", ""),
    }


def durable_execution_spec() -> Dict[str, Any]:
    """Return the deterministic ``keelway.durable-exec/v1`` document."""
    return {
        "schema": DURABLE_SPEC_SCHEMA,
        "entities": [_entity_entry(n, _ENTITY_MAP[n]) for n in DURABLE_ENTITIES],
        "capabilities": [
            {
                "capability": name,
                "status": _CAPABILITY_MAP[name]["status"],
                "evidence": _CAPABILITY_MAP[name]["evidence"],
                "notes": _CAPABILITY_MAP[name].get("notes", ""),
            }
            for name in DURABLE_CAPABILITIES
        ],
        "summary": {
            "entities_supported": sum(1 for n in DURABLE_ENTITIES if _ENTITY_MAP[n]["status"] == "supported"),
            "entities_partial": sum(1 for n in DURABLE_ENTITIES if _ENTITY_MAP[n]["status"] == "partial"),
            "entities_unsupported": sum(1 for n in DURABLE_ENTITIES if _ENTITY_MAP[n]["status"] == "unsupported"),
            "capabilities_supported": sum(1 for n in DURABLE_CAPABILITIES if _CAPABILITY_MAP[n]["status"] == "supported"),
            "capabilities_partial": sum(1 for n in DURABLE_CAPABILITIES if _CAPABILITY_MAP[n]["status"] == "partial"),
            "capabilities_unsupported": sum(1 for n in DURABLE_CAPABILITIES if _CAPABILITY_MAP[n]["status"] == "unsupported"),
        },
    }


def spec_statuses() -> List[str]:
    """All status values used across entities and capabilities (for validation)."""
    return list(_STATUSES)
