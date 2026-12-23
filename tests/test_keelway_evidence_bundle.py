"""Evidence bundle produce/verify — the artifact contract.

Every tamper class must fail `verify_bundle`: event edit, chain truncation,
reorder, signature flip, wrong key, schema mismatch.
"""
import pytest

from keelway_evidence.bundle import (
    BUNDLE_SCHEMA, EvidencePolicy, EvidenceSource, produce_bundle, verify_bundle,
)
from keelway_evidence.signing import generate_keypair, load_private_key


def _events():
    return [
        {"seq": 0, "ts": "t0", "type": "session_start", "data": {"session_id": "s1"}, "content_sha256": "a" * 64},
        {"seq": 1, "ts": "t1", "type": "tool_call", "data": {"tool": "exec", "command": "ls"}, "content_sha256": "b" * 64},
        {"seq": 2, "ts": "t2", "type": "tool_result", "data": {"call_id": "c1"}, "content_sha256": "c" * 64},
        {"seq": 3, "ts": "t3", "type": "task_complete", "data": {"turn_id": "t"}, "content_sha256": "d" * 64},
    ]


@pytest.fixture
def bundle(tmp_path):
    priv_path, _ = generate_keypair(tmp_path / "k.pem")
    b = produce_bundle(
        _events(),
        source=EvidenceSource(kind="test", detail={"file": "fixture"}),
        policy=EvidencePolicy(bundle_id="kb-1", org_id="org1", allowed_tools=["exec"]),
        private_key=load_private_key(priv_path),
    )
    return b.model_dump()


def test_roundtrip_verifies(bundle):
    ok, findings = verify_bundle(bundle)
    assert ok, findings
    assert findings == ["verified"]


def test_signed_fields_present(bundle):
    assert bundle["schema_version"] == BUNDLE_SCHEMA
    assert bundle["signature"] and bundle["public_key_pem"].startswith("-----BEGIN PUBLIC KEY-----")
    assert len(bundle["chain_leaves"]) == 4
    assert len(bundle["merkle_root"]) == 64


def test_event_edit_fails(bundle):
    bundle["events"][1]["data"]["command"] = "rm -rf /"
    ok, findings = verify_bundle(bundle)
    assert not ok and "chain_integrity_fail" in findings[0]


def test_truncate_fails(bundle):
    bundle["events"] = bundle["events"][:-1]
    ok, _ = verify_bundle(bundle)
    assert not ok


def test_reorder_fails(bundle):
    bundle["events"][1], bundle["events"][2] = bundle["events"][2], bundle["events"][1]
    ok, _ = verify_bundle(bundle)
    assert not ok


def test_signature_flip_fails(bundle):
    sig = bundle["signature"]
    bundle["signature"] = ("00" if not sig.startswith("00") else "ff") + sig[2:]
    ok, findings = verify_bundle(bundle)
    assert not ok


def test_root_flip_fails(bundle):
    root = bundle["merkle_root"]
    bundle["merkle_root"] = ("ff" if not root.startswith("ff") else "00") + root[2:]
    ok, _ = verify_bundle(bundle)
    assert not ok


def test_schema_mismatch_fails(bundle):
    bundle["schema_version"] = "keelway-evidence/v999"
    ok, findings = verify_bundle(bundle)
    assert not ok and "schema_version_mismatch" in findings[0]


def test_garbage_input_fails():
    ok, findings = verify_bundle({"nope": True})
    assert not ok and "schema_invalid" in findings[0]


def test_zero_events_rejected(tmp_path):
    priv_path, _ = generate_keypair(tmp_path / "k.pem")
    with pytest.raises(ValueError):
        produce_bundle(
            [],
            source=EvidenceSource(kind="test"),
            policy=EvidencePolicy(bundle_id="kb-1", org_id="o"),
            private_key=load_private_key(priv_path),
        )
