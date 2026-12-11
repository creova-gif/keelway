"""KEEL-COMP-001 WS-J — per-entity sync policy + credential exclusion tests."""
from __future__ import annotations

import pytest

from core.sync.engine import SovereignSyncEngine
from core.sync.policy import (
    CREDENTIAL_ENTITY_TYPES,
    SyncEntityPolicy,
    SyncPolicyError,
    SyncPolicyRegistry,
    scan_payload_for_credentials,
)
from core.sync.sync_spec import SYNC_CAPABILITIES, sync_spec


def test_declared_entity_records_cleanly() -> None:
    engine = SovereignSyncEngine()
    rec = engine.record_mutation("task_state", "t1", {"status": "RUNNING"})
    assert rec.entity_type == "task_state" and len(engine.journal) == 1


def test_undeclared_entity_fails_closed() -> None:
    engine = SovereignSyncEngine()
    with pytest.raises(SyncPolicyError):
        engine.record_mutation("mystery_type", "t1", {"x": 1})
    assert engine.journal == []


@pytest.mark.parametrize("entity_type", sorted(CREDENTIAL_ENTITY_TYPES))
def test_credential_entity_types_never_sync(entity_type: str) -> None:
    engine = SovereignSyncEngine()
    with pytest.raises(SyncPolicyError):
        engine.record_mutation(entity_type, "t1", {"safe": "value"})


@pytest.mark.parametrize(
    "payload",
    [
        {"key": "kw_live_abc123_def456789012345678"},
        {"note": "ticket wst_" + "a" * 24},
        {"token": "keelway_launch_abcdef123456"},
        {"auth": "sk-ant-" + "x" * 25},
        {"conn": "postgres://user:hunter2@db.internal:5432/prod"},
        {"pem": "-----BEGIN RSA PRIVATE KEY-----\nMIIxx\n-----END RSA PRIVATE KEY-----"},
    ],
)
def test_credential_payloads_refused_at_journal(payload: dict) -> None:
    engine = SovereignSyncEngine()
    with pytest.raises(SyncPolicyError):
        engine.record_mutation("task_state", "t1", payload)
    assert engine.journal == []
    assert scan_payload_for_credentials(payload), "scanner should flag the payload"


def test_inbound_policy_skip_counts() -> None:
    """A misbehaving peer cannot push credential-bearing records across."""
    permissive = SyncPolicyRegistry(
        policies={
            "task_state": SyncEntityPolicy(
                entity_type="task_state", syncable=True, source_of_truth="shared"
            ),
            "credential": SyncEntityPolicy(
                entity_type="credential",
                syncable=True,
                source_of_truth="shared",
                credential_scan=False,
            ),
        }
    )
    peer = SovereignSyncEngine(org_id="org-x", policy_registry=permissive)
    peer.record_mutation("credential", "t1", {"secret": "kw_live_leak_999888777"})
    peer.record_mutation("task_state", "t1", {"status": "DONE"})
    env = peer.export_envelope()

    local = SovereignSyncEngine(org_id="org-x")
    result = local.import_envelope(env)
    assert result["records_skipped_policy"] == 1
    assert result["new_records_merged"] == 1
    assert all(r.entity_type == "task_state" for r in local.journal)


def test_envelope_roundtrip_and_replay_safe() -> None:
    a = SovereignSyncEngine(org_id="org-x")
    b = SovereignSyncEngine(org_id="org-x")
    a.record_mutation("task_state", "t1", {"status": "PLANNING"})
    a.record_mutation("flight_tape", "t1", {"step": 1})
    env = a.export_envelope()

    first = b.import_envelope(env)
    assert first["new_records_merged"] == 2
    replay = b.import_envelope(env)
    assert replay["new_records_merged"] == 0


def test_cross_org_envelope_denied() -> None:
    a = SovereignSyncEngine(org_id="org-a")
    a.record_mutation("task_state", "t1", {"status": "X"})
    env = a.export_envelope()
    b = SovereignSyncEngine(org_id="org-b")
    with pytest.raises(PermissionError, match="CROSS_ORG_DENIAL"):
        b.import_envelope(env)


def test_source_of_truth_declared_per_entity() -> None:
    reg = SyncPolicyRegistry()
    assert reg.policy_for("flight_tape").source_of_truth == "local"
    assert reg.policy_for("task_state").source_of_truth == "shared"
    assert reg.policy_for("credential").source_of_truth == "none"


def test_sync_spec_scoring() -> None:
    spec = sync_spec()
    assert spec["schema"] == "keelway.sync-spec/v1"
    assert len(spec["capabilities"]) == len(SYNC_CAPABILITIES) == 8
    for cap in spec["capabilities"]:
        assert cap["status"] in ("supported", "partial", "unsupported")
        assert cap["evidence"], f"{cap['capability']} must carry evidence"
    by_name = {c["capability"]: c for c in spec["capabilities"]}
    assert by_name["journal_durability"]["status"] == "unsupported"
    assert spec["summary"]["supported"] == 7
    assert spec["summary"]["unsupported"] == 1
