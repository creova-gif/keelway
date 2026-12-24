"""Tests for the P4 console evidence routes — thin adapter over verify_bundle.

These tests exercise the REAL `keelway_evidence` verification ladder: bundles
are built and signed in-test with `produce_bundle` + a genuine ed25519 keypair,
and org trust is pinned through real `<org_id>.pub` files under a tmp
KEELWAY_EVIDENCE_KEYS_DIR. No verification logic is stubbed.
"""
import copy
import sys
import tempfile
from pathlib import Path

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from fastapi.testclient import TestClient

# keelway-evidence is a repo-local package (pkgs/), not a core dependency —
# same resolution rule as core/api/console_evidence_routes.py.
_PKG_DIR = Path(__file__).resolve().parents[1] / "pkgs" / "keelway-evidence"
if _PKG_DIR.is_dir() and str(_PKG_DIR) not in sys.path:
    sys.path.append(str(_PKG_DIR))

from keelway_evidence.bundle import EvidencePolicy, EvidenceSource, produce_bundle  # noqa: E402
from keelway_evidence.signing import public_key_pem  # noqa: E402

from core.api.console_evidence_routes import EVIDENCE_KEYS_DIR_ENV  # noqa: E402
from core.main import app  # noqa: E402
from core.security.auth import launch_token  # noqa: E402

pytestmark = pytest.mark.auth

ORG = "test-org"


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def owner():
    return bearer(launch_token())


def mint(client, owner, role):
    resp = client.post("/v1/auth/tokens", json={"name": f"{role}-bot", "role": role}, headers=owner)
    assert resp.status_code == 201, resp.text
    return bearer(resp.json()["token"])


def make_bundle(private_key, org_id=ORG):
    """Build + sign a genuine evidence bundle via the package's own APIs."""
    events = [
        {"type": "run_started", "ts": "2026-12-22T10:00:00Z", "actor": "codex"},
        {"type": "tool_call", "ts": "2026-12-22T10:00:03Z", "tool": "shell", "command": "pytest -q", "exit_code": 0},
        {"type": "run_finished", "ts": "2026-12-22T10:00:41Z", "result": "16 passed"},
    ]
    return produce_bundle(
        events,
        source=EvidenceSource(kind="codex_rollout", detail={"agent": "codex"}),
        policy=EvidencePolicy(
            bundle_id="KW-TEST-1", org_id=org_id, version=1,
            allowed_tools=["shell"], allowed_repos=["creova-gif/keelway"],
        ),
        private_key=private_key,
    ).model_dump()


@pytest.fixture
def pinned_keys(tmp_path, monkeypatch):
    """A real pinned-keys dir: <org>.pub PEM for `ORG`, env pointed at it."""
    priv = Ed25519PrivateKey.generate()
    keys_dir = tmp_path / "keys"
    keys_dir.mkdir()
    (keys_dir / f"{ORG}.pub").write_text(public_key_pem(priv.public_key()))
    monkeypatch.setenv(EVIDENCE_KEYS_DIR_ENV, str(keys_dir))
    return priv


def test_status_reports_verifier_and_trust(client, owner, pinned_keys):
    resp = client.get("/v1/console/evidence/status", headers=owner)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["verifier_available"] is True
    assert body["trust_configured"] is True
    assert body["pinned_orgs"] == [ORG]


def test_status_reports_unconfigured_trust(client, owner, monkeypatch):
    monkeypatch.delenv(EVIDENCE_KEYS_DIR_ENV, raising=False)
    body = client.get("/v1/console/evidence/status", headers=owner).json()
    assert body["verifier_available"] is True
    assert body["trust_configured"] is False
    assert body["pinned_orgs"] == []


def test_valid_signed_bundle_verifies(client, owner, pinned_keys):
    bundle = make_bundle(pinned_keys)
    resp = client.post("/v1/console/evidence/verify", json={"bundle": bundle}, headers=owner)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["ok"] is True
    assert body["findings"] == ["verified"]
    assert body["org_id"] == ORG
    assert body["bundle_id"] == "KW-TEST-1"
    assert body["merkle_root"] == bundle["merkle_root"]
    assert body["event_count"] == 3


def test_tampered_event_fails_chain_integrity(client, owner, pinned_keys):
    bundle = make_bundle(pinned_keys)
    tampered = copy.deepcopy(bundle)
    tampered["events"][1]["exit_code"] = 1  # one-field edit breaks the hash chain
    body = client.post(
        "/v1/console/evidence/verify", json={"bundle": tampered}, headers=owner
    ).json()
    assert body["ok"] is False
    assert body["findings"] == [
        "chain_integrity_fail: events hash-chain does not reproduce stored leaves"
    ]


def test_wrong_signer_fails_pinning_not_signature(client, owner, pinned_keys):
    """Same events honestly re-signed by a different keypair: steps 1–5 pass,
    only signer pinning (step 6) fails — the trust-boundary proof."""
    wrong_key = Ed25519PrivateKey.generate()
    bundle = make_bundle(wrong_key)
    body = client.post(
        "/v1/console/evidence/verify", json={"bundle": bundle}, headers=owner
    ).json()
    assert body["ok"] is False
    assert body["findings"] == ["signer_key_mismatch: bundle signer is not the pinned key"]


def test_unpinned_org_is_rejected_before_verify(client, owner, pinned_keys):
    """A well-formed bundle signed for an org with no pinned key is rejected
    at the trust gate — the verification ladder never runs."""
    other_priv = Ed25519PrivateKey.generate()
    bundle = make_bundle(other_priv, org_id="unknown-org")
    body = client.post(
        "/v1/console/evidence/verify", json={"bundle": bundle}, headers=owner
    ).json()
    assert body["ok"] is False
    assert body["findings"] == ["untrusted_org_id: unknown-org (not pinned server-side)"]


def test_missing_or_non_dict_bundle_is_untrusted(client, owner, pinned_keys):
    resp = client.post("/v1/console/evidence/verify", json={"bundle": "not-a-dict"}, headers=owner)
    assert resp.status_code == 200
    body = resp.json()
    assert body["ok"] is False
    assert body["findings"] == ["untrusted_org_id: missing (not pinned server-side)"]

    resp = client.post("/v1/console/evidence/verify", json={"bundle": {}}, headers=owner)
    assert resp.json()["findings"] == ["untrusted_org_id: missing (not pinned server-side)"]


def test_unconfigured_trust_store_verdicts_honestly(client, owner, pinned_keys, monkeypatch):
    bundle = make_bundle(pinned_keys)
    monkeypatch.delenv(EVIDENCE_KEYS_DIR_ENV, raising=False)
    body = client.post(
        "/v1/console/evidence/verify", json={"bundle": bundle}, headers=owner
    ).json()
    assert body["ok"] is False
    assert body["findings"] == [
        f"signer_trust_unconfigured: {EVIDENCE_KEYS_DIR_ENV} not set or contains no .pub keys"
    ]

    # Empty dir (no .pub files) verdicts the same way.
    with tempfile.TemporaryDirectory() as d:
        monkeypatch.setenv(EVIDENCE_KEYS_DIR_ENV, d)
        body = client.post(
            "/v1/console/evidence/verify", json={"bundle": bundle}, headers=owner
        ).json()
    assert body["ok"] is False
    assert body["findings"][0].startswith("signer_trust_unconfigured")


def test_unavailable_verifier_is_verdict_shaped(client, owner, pinned_keys, monkeypatch):
    import core.api.console_evidence_routes as routes

    monkeypatch.setattr(routes, "verify_bundle", None)
    bundle = make_bundle(pinned_keys)
    resp = client.post("/v1/console/evidence/verify", json={"bundle": bundle}, headers=owner)
    assert resp.status_code == 200  # verdict-shaped, not a transport error
    body = resp.json()
    assert body["ok"] is False
    assert body["findings"] == ["verifier_unavailable: keelway-evidence package not importable"]


def test_verify_attempt_is_audited(client, owner, pinned_keys):
    bundle = make_bundle(pinned_keys)
    client.post("/v1/console/evidence/verify", json={"bundle": bundle}, headers=owner)
    events = client.get("/v1/audit?limit=10", headers=owner).json()
    verify_entries = [e for e in events if e["action"] == "evidence_bundle_verify"]
    assert verify_entries, "expected an evidence_bundle_verify audit entry"
    assert "ok=True" in verify_entries[0]["resource"]
    assert f"org={ORG}" in verify_entries[0]["resource"]


def test_endpoints_require_authentication(client):
    assert client.get("/v1/console/evidence/status").status_code == 401
    assert client.post("/v1/console/evidence/verify", json={"bundle": {}}).status_code == 401


def test_role_without_audit_permission_is_forbidden(client, owner):
    # PHONE holds only approve_agent_steps — no view_audit_logs. It is refused
    # by the paired-phone route gate before the permission check runs.
    phone = mint(client, owner, "phone")
    resp = client.get("/v1/console/evidence/status", headers=phone)
    assert resp.status_code == 403
    resp = client.post("/v1/console/evidence/verify", json={"bundle": {}}, headers=phone)
    assert resp.status_code == 403


def test_engineer_and_auditor_can_verify(client, owner, pinned_keys):
    for role in ("engineer", "auditor"):
        auth = mint(client, owner, role)
        assert client.get("/v1/console/evidence/status", headers=auth).status_code == 200
        bundle = make_bundle(pinned_keys)
        resp = client.post("/v1/console/evidence/verify", json={"bundle": bundle}, headers=auth)
        assert resp.status_code == 200
        assert resp.json()["ok"] is True
