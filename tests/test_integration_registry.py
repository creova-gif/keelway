"""Unified integration catalog tests (KEEL-COMP-001 §8 integration registry)."""

import pytest
from fastapi.testclient import TestClient

from core.agents.external.hosts import EXTERNAL_AGENT_ADAPTERS
from core.main import app
from core.platform.integration_registry import (
    INTEGRATION_CATALOG_SCHEMA,
    build_integration_catalog,
)


def test_catalog_schema_and_kind_coverage() -> None:
    catalog = build_integration_catalog()
    assert catalog["schema"] == INTEGRATION_CATALOG_SCHEMA
    assert catalog["by_kind"] == {
        "harness_adapter": len(EXTERNAL_AGENT_ADAPTERS),
        "model_provider": catalog["by_kind"]["model_provider"],
        "compute_provider": 3,
        "mcp_integration": 2,
    }
    assert catalog["integration_count"] == len(catalog["integrations"])
    kinds = {e["kind"] for e in catalog["integrations"]}
    assert kinds == {"harness_adapter", "model_provider", "compute_provider", "mcp_integration"}
    assert all(e["status"] == "implemented" for e in catalog["integrations"])
    assert all(e["id"] and e["name"] and e["evidence"] for e in catalog["integrations"])


def test_catalog_covers_all_registered_harness_adapters() -> None:
    catalog = build_integration_catalog()
    harness = [e for e in catalog["integrations"] if e["kind"] == "harness_adapter"]
    assert {e["id"] for e in harness} == set(EXTERNAL_AGENT_ADAPTERS)
    for entry in harness:
        assert entry["capabilities"]["process_launch"] is True
    # Default catalog carries no machine-dependent detection blocks.
    assert all("detection" not in e for e in harness)


def test_catalog_is_deterministic() -> None:
    assert build_integration_catalog() == build_integration_catalog()


def test_detect_and_probe_flags_attach_live_results() -> None:
    catalog = build_integration_catalog(detect_harnesses=True, probe_compute=True)
    harness = [e for e in catalog["integrations"] if e["kind"] == "harness_adapter"]
    assert all("detection" in e for e in harness)
    assert all(isinstance(e["detection"].get("installed"), bool) for e in harness)
    docker = next(e for e in catalog["integrations"] if e["id"] == "docker_runner")
    assert "detection" in docker
    assert isinstance(docker["detection"].get("available"), bool)


def test_integration_catalog_api_endpoint() -> None:
    with TestClient(app) as client:
        res = client.get("/v1/platform/integrations/catalog")
        assert res.status_code == 200
        data = res.json()
        assert data["schema"] == INTEGRATION_CATALOG_SCHEMA
        assert data["integration_count"] >= 10
        res_probe = client.get("/v1/platform/integrations/catalog?detect=true&probe=true")
        assert res_probe.status_code == 200
        assert res_probe.json()["integration_count"] == data["integration_count"]
