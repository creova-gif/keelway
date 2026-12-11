"""KEEL-COMP-001 WS-I — device pairing registry + connectivity spec tests."""
from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from core.api.governance_routes import (
    get_governance_engine,
    router as governance_router,
    set_approval_rules_store,
    set_device_registry,
)
from core.security.approval_rules import ApprovalRuleStore
from core.security.connectivity_spec import CONNECTIVITY_CAPABILITIES, connectivity_spec
from core.security.device_registry import DeviceRegistry
from core.security.tenant_governance import TenantGovernanceEngine


@pytest.fixture
def engine() -> TenantGovernanceEngine:
    return TenantGovernanceEngine()


@pytest.fixture
def registry(engine: TenantGovernanceEngine, tmp_path) -> DeviceRegistry:
    return DeviceRegistry(tmp_path, engine)


@pytest.fixture
def api_client(engine: TenantGovernanceEngine, registry: DeviceRegistry, tmp_path) -> TestClient:
    set_approval_rules_store(ApprovalRuleStore(tmp_path))
    set_device_registry(registry)
    test_app = FastAPI()
    test_app.include_router(governance_router)
    test_app.dependency_overrides[get_governance_engine] = lambda: engine
    with TestClient(test_app) as client:
        yield client
    set_device_registry(None)


def test_register_mints_scoped_credential(registry: DeviceRegistry) -> None:
    rec, raw = registry.register(
        "office-mac", ["agent.execute", "audit.view"], endpoint="https://cloud.example.test", fingerprint="fp:abc"
    )
    assert rec.device_id.startswith("dev_") and rec.status == "active"
    assert raw.startswith("kw_live_")
    assert rec.key_prefix == raw[: len(rec.key_prefix)]
    # registry persists no raw credential
    raw_json = registry.path.read_text()
    assert raw not in raw_json and rec.key_id in raw_json
    # underlying scoped key authenticates for its scopes only
    engine = registry._engine
    assert engine.verify_key(raw, required_scope="agent.execute").valid
    assert not engine.verify_key(raw, required_scope="tenant.manage").valid


def test_revoked_device_key_fails_closed(registry: DeviceRegistry) -> None:
    rec, raw = registry.register("old-laptop", ["audit.view"])
    registry.revoke(rec.device_id)
    assert not registry._engine.verify_key(raw, required_scope="audit.view").valid
    assert registry.get(rec.device_id).status == "revoked"
    assert registry.list_devices() == []
    assert registry.get(rec.device_id) in registry.list_devices(include_revoked=True)


def test_device_lifecycle_audited(registry: DeviceRegistry) -> None:
    rec, _ = registry.register("audit-check", ["audit.view"])
    registry.revoke(rec.device_id)
    actions = [e.action for e in registry._engine.audit_log.list_entries()]
    assert "device.register" in actions and "device.revoke" in actions


def test_reload_persists_devices(engine: TenantGovernanceEngine, tmp_path) -> None:
    reg1 = DeviceRegistry(tmp_path, engine)
    rec, _ = reg1.register("persisted", ["audit.view"])
    reg2 = DeviceRegistry(tmp_path, engine)
    assert reg2.get(rec.device_id).name == "persisted"


def test_device_endpoints_roundtrip(api_client: TestClient) -> None:
    res = api_client.post(
        "/v1/governance/devices",
        json={"name": "cloud-relay", "scopes": ["agent.execute", "audit.view"], "endpoint": "https://relay.test"},
    )
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["reveal_once"] and body["credential"].startswith("kw_live_")
    device_id = body["device"]["device_id"]

    listed = api_client.get("/v1/governance/devices").json()
    assert listed["total"] == 1 and listed["devices"][0]["device_id"] == device_id

    # in-scope action allowed through the unified engine
    ok = api_client.post(f"/v1/governance/devices/{device_id}/authorize", json={"action": "audit.view"})
    assert ok.status_code == 200 and ok.json()["allowed"], ok.text
    # governed exec action allowed when model params satisfy preflight
    ok_exec = api_client.post(
        f"/v1/governance/devices/{device_id}/authorize",
        json={
            "action": "agent.execute",
            "model": "keelway-core:7b",
            "provider": "local",
            "category": "open_weight",
        },
    )
    assert ok_exec.status_code == 200 and ok_exec.json()["allowed"], ok_exec.text
    # out-of-scope action denied by the scoped-key layer
    denied = api_client.post(f"/v1/governance/devices/{device_id}/authorize", json={"action": "tenant.manage"})
    assert denied.status_code == 200 and not denied.json()["allowed"]

    # revoke → authorize fails closed with 403
    assert api_client.delete(f"/v1/governance/devices/{device_id}").json()["revoked"]
    post_revoke = api_client.post(f"/v1/governance/devices/{device_id}/authorize", json={"action": "audit.view"})
    assert post_revoke.status_code == 403

    audit = api_client.get("/v1/governance/audit").json()
    assert audit["chain_valid"] is True
    assert any("device." in e["action"] for e in audit["entries"])


def test_connectivity_spec_scoring() -> None:
    spec = connectivity_spec()
    assert spec["schema"] == "keelway.connectivity-spec/v1"
    assert len(spec["capabilities"]) == len(CONNECTIVITY_CAPABILITIES) == 8
    for cap in spec["capabilities"]:
        assert cap["status"] in ("supported", "partial", "unsupported")
        assert cap["substrate"] is not None
    by_name = {c["capability"]: c for c in spec["capabilities"]}
    # honest scoring: cloud counterpart does not exist (WS-H scope)
    assert by_name["cloud_counterpart_handshake"]["status"] == "unsupported"
    assert spec["summary"]["supported"] == 7
    assert spec["summary"]["unsupported"] == 1
