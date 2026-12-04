"""Tests for the KEEL-COMP-001 WS-D durable execution spec."""

from fastapi.testclient import TestClient

from core.main import app
from core.orchestration.durable_spec import (
    DURABLE_CAPABILITIES,
    DURABLE_ENTITIES,
    durable_execution_spec,
    spec_statuses,
)


def test_schema_and_shape():
    spec = durable_execution_spec()
    assert spec["schema"] == "keelway.durable-exec/v1"
    assert len(spec["entities"]) == len(DURABLE_ENTITIES) == 11
    assert len(spec["capabilities"]) == len(DURABLE_CAPABILITIES) == 6
    for ent in spec["entities"]:
        assert ent["status"] in spec_statuses()
        assert ent["entity"]
    for cap in spec["capabilities"]:
        assert cap["status"] in spec_statuses()
        assert cap["capability"]


def test_attempt_entity_supported_with_records():
    spec = durable_execution_spec()
    attempt = next(e for e in spec["entities"] if e["entity"] == "attempt")
    assert attempt["status"] == "supported"
    assert attempt["substrate"] == "agent_attempt_records"


def test_core_durability_supported():
    spec = durable_execution_spec()
    by_entity = {e["entity"]: e for e in spec["entities"]}
    for name in ("task", "run", "event", "tool_invocation", "approval", "definition"):
        assert by_entity[name]["status"] == "supported", name
    by_cap = {c["capability"]: c for c in spec["capabilities"]}
    assert by_cap["restart_resume"]["status"] == "supported"
    assert by_cap["tamper_evidence"]["status"] == "supported"


def test_summary_counts_match():
    spec = durable_execution_spec()
    s = spec["summary"]
    assert s["entities_supported"] + s["entities_partial"] + s["entities_unsupported"] == len(DURABLE_ENTITIES)
    assert s["capabilities_supported"] + s["capabilities_partial"] + s["capabilities_unsupported"] == len(DURABLE_CAPABILITIES)


def test_deterministic():
    assert durable_execution_spec() == durable_execution_spec()


def test_supported_claims_have_evidence():
    spec = durable_execution_spec()
    for item in spec["entities"] + spec["capabilities"]:
        if item["status"] == "supported":
            assert item["evidence"], item


def test_platform_endpoint():
    with TestClient(app) as client:
        resp = client.get("/v1/platform/durable/spec")
        assert resp.status_code == 200
        body = resp.json()
        assert body["schema"] == "keelway.durable-exec/v1"
        assert len(body["entities"]) == 11
