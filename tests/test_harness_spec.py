"""KEEL-COMP-001 WS-B — harness adapter capability spec tests."""

import pytest

from core.agents.external.harness_spec import (
    CAPABILITY_DIMENSIONS,
    HARNESS_SPEC_SCHEMA,
    PLANNED_HOSTS,
    build_harness_spec,
)
from core.agents.external.hosts import EXTERNAL_AGENT_ADAPTERS


class TestHarnessSpecShape:
    def test_schema_and_dimensions(self):
        spec = build_harness_spec()
        assert spec["schema"] == HARNESS_SPEC_SCHEMA
        assert spec["capability_dimensions"] == list(CAPABILITY_DIMENSIONS)
        assert spec["detection"] == "static"
        assert spec["harness_count"] == len(spec["harnesses"])

    def test_all_registered_adapters_present(self):
        spec = build_harness_spec()
        by_id = {h["agent_id"]: h for h in spec["harnesses"]}
        for agent_id in EXTERNAL_AGENT_ADAPTERS:
            assert agent_id in by_id, f"missing adapter {agent_id}"
        assert "keelway_native" in by_id
        for planned in PLANNED_HOSTS:
            assert planned["agent_id"] in by_id

    def test_every_dimension_scored_for_implemented(self):
        spec = build_harness_spec()
        for h in spec["harnesses"]:
            if h.get("status") == "not_implemented":
                continue
            dims = h["dimensions"]
            assert set(dims.keys()) == set(CAPABILITY_DIMENSIONS)
            for dim, cell in dims.items():
                assert cell["status"] in {"supported", "partial", "unsupported"}
                assert cell["evidence"]

    def test_not_implemented_hosts_all_not_implemented(self):
        spec = build_harness_spec()
        for h in spec["harnesses"]:
            if h.get("status") == "not_implemented":
                for cell in h["dimensions"].values():
                    assert cell["status"] == "not_implemented"

    def test_acp_adapters_have_session_capabilities(self):
        spec = build_harness_spec()
        by_id = {h["agent_id"]: h for h in spec["harnesses"]}
        for agent_id in ("gemini_cli", "hermes_acp"):
            dims = by_id[agent_id]["dimensions"]
            assert dims["session_init"]["status"] == "supported"
            assert dims["task_submission"]["status"] == "supported"
            assert by_id[agent_id]["transport"] == "acp"

    def test_hook_adapters_are_intercept_only(self):
        spec = build_harness_spec()
        by_id = {h["agent_id"]: h for h in spec["harnesses"]}
        for agent_id in ("claude_code", "codex_cli", "cursor", "opencode"):
            dims = by_id[agent_id]["dimensions"]
            assert dims["capability_discovery"]["status"] == "supported"
            assert dims["tools"]["status"] == "supported"
            assert dims["task_submission"]["status"] == "unsupported"
            assert by_id[agent_id]["transport"] == "hook"

    def test_summary_counts_match_dimensions(self):
        spec = build_harness_spec()
        for h in spec["harnesses"]:
            if "summary" not in h:
                continue
            statuses = [c["status"] for c in h["dimensions"].values()]
            assert h["summary"]["supported"] == statuses.count("supported")
            assert h["summary"]["partial"] == statuses.count("partial")
            assert h["summary"]["unsupported"] == statuses.count("unsupported")

    def test_deterministic(self):
        assert build_harness_spec() == build_harness_spec()


class TestHarnessSpecDetection:
    def test_detect_attaches_detection_block(self, monkeypatch):
        from core.agents.external import harness_spec
        from core.agents.external.base import AgentDetection

        monkeypatch.setattr(
            EXTERNAL_AGENT_ADAPTERS["claude_code"],
            "detect",
            lambda: AgentDetection(agent_id="claude_code", installed=True,
                                   binary_path="/usr/local/bin/claude",
                                   version="1.0.0", detail="detected"),
        )
        spec = build_harness_spec(detect=True)
        assert spec["detection"] == "live"
        by_id = {h["agent_id"]: h for h in spec["harnesses"]}
        det = by_id["claude_code"]["detection"]
        assert det["installed"] is True
        assert det["binary_path"] == "/usr/local/bin/claude"

    def test_detect_never_raises_on_adapter_error(self, monkeypatch):
        def _boom():
            raise RuntimeError("probe failed")

        monkeypatch.setattr(EXTERNAL_AGENT_ADAPTERS["codex_cli"], "detect", _boom)
        spec = build_harness_spec(detect=True)
        by_id = {h["agent_id"]: h for h in spec["harnesses"]}
        det = by_id["codex_cli"]["detection"]
        assert det["installed"] is False
        assert "detection error" in det["detail"]


class TestHarnessSpecEndpoint:
    def test_endpoint_returns_spec(self):
        pytest.importorskip("fastapi")
        from fastapi.testclient import TestClient
        from core.api.routes import router
        from fastapi import FastAPI

        app = FastAPI()
        app.include_router(router)
        # Endpoint is behind current_principal; test the handler directly instead.
        import asyncio
        from core.api.routes import get_harness_spec

        result = asyncio.run(get_harness_spec(detect=False))
        assert result["schema"] == HARNESS_SPEC_SCHEMA
