"""KEEL-COMP-001 WS-K — universal agent builder unified compile tests."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from core.agents.builder_spec import BUILDER_CAPABILITIES, builder_spec
from core.agents.compile import BUILDER_MODES, CompileError, compile_agent_definition
from core.main import app

LOW_CODE_SPEC = {
    "schema": "keelway.spec/v1",
    "name": "docs-refresher",
    "author": "tester",
    "description": "Keeps docs in sync with code.",
    "instructions": "Read changed files and update the matching doc sections.",
    "tools": ["read_file", "edit_file", "list_dir"],
    "permissions": {
        "autonomy": "confirm_mutation",
        "read_paths": ["**"],
        "write_paths": ["docs/**"],
        "network": "none",
    },
    "budget": {"max_usd_per_run": 0.25, "max_steps": 20},
}

DEV_MANIFEST = {
    "schema": "keelway.agent/v1",
    "name": "raw-auditor",
    "version": "1.0.0",
    "owner": "tester",
    "instructions": "Audit the workspace.",
    "tools": ["read_file", "list_dir"],
    "permissions": {"autonomy": "autonomous", "read_paths": ["**"], "network": "none"},
    "budget": {"max_usd_per_run": 0.5, "max_steps": 30},
    "sandbox": "worktree",
}


def test_no_code_mode_compiles_to_manifest() -> None:
    res = compile_agent_definition(
        "no_code", {"template_id": "test-fixer", "name": "my-fixer"}, author="tester"
    )
    assert res.ok, res.errors
    assert res.mode == "no_code"
    assert res.manifest["schema"] == "keelway.agent/v1"
    assert res.manifest["name"] == "my-fixer"
    assert res.manifest["owner"] == "tester"
    assert res.spec is not None and res.spec["name"] == "my-fixer"


def test_no_code_overrides_apply() -> None:
    res = compile_agent_definition(
        "no_code",
        {"template_id": "code-reviewer", "name": "strict-reviewer",
         "overrides": {"budget": {"max_usd_per_run": 0.1}}},
        author="tester",
    )
    assert res.ok, res.errors
    assert res.manifest["budget"]["max_usd_per_run"] == 0.1


def test_low_code_mode_compiles_to_manifest() -> None:
    res = compile_agent_definition("low_code", {"spec": LOW_CODE_SPEC}, author="tester")
    assert res.ok, res.errors
    assert res.manifest["schema"] == "keelway.agent/v1"
    assert res.manifest["tools"] == ["read_file", "edit_file", "list_dir"]
    assert res.manifest["permissions"]["write_paths"] == ["docs/**"]


def test_developer_mode_compiles_raw_manifest() -> None:
    res = compile_agent_definition("developer", {"manifest": DEV_MANIFEST}, author="tester")
    assert res.ok, res.errors
    assert res.manifest["schema"] == "keelway.agent/v1"
    assert res.manifest["name"] == "raw-auditor"
    assert res.spec is None  # developer mode does not round-trip through AgentSpec


def test_developer_mode_reports_manifest_errors() -> None:
    bad = dict(DEV_MANIFEST, tools=["read_file", "edit_file"])  # mutating tool w/o write_paths
    res = compile_agent_definition("developer", {"manifest": bad}, author="tester")
    assert not res.ok
    assert any("write_paths" in e for e in res.errors)


def test_all_modes_converge_on_one_schema() -> None:
    modes = [
        compile_agent_definition("no_code", {"template_id": "test-fixer", "name": "m1"}, author="t"),
        compile_agent_definition("low_code", {"spec": LOW_CODE_SPEC}, author="t"),
        compile_agent_definition("developer", {"manifest": DEV_MANIFEST}, author="t"),
    ]
    assert all(r.ok for r in modes)
    assert {r.manifest["schema"] for r in modes} == {"keelway.agent/v1"}


def test_compile_rejects_bad_mode_and_payloads() -> None:
    with pytest.raises(CompileError):
        compile_agent_definition("telepathic", {}, author="t")
    with pytest.raises(CompileError):
        compile_agent_definition("no_code", {"name": "x"}, author="t")  # missing template_id
    with pytest.raises(CompileError):
        compile_agent_definition("low_code", {}, author="t")  # missing spec
    with pytest.raises(CompileError):
        compile_agent_definition("developer", {}, author="t")  # missing manifest
    assert set(BUILDER_MODES) == {"no_code", "low_code", "developer"}


def test_compile_endpoint_roundtrip() -> None:
    with TestClient(app) as client:
        ok = client.post(
            "/v1/agent/builder/compile",
            json={"mode": "developer", "manifest": DEV_MANIFEST},
        )
        assert ok.status_code == 200, ok.text
        body = ok.json()
        assert body["ok"] is True and body["manifest"]["schema"] == "keelway.agent/v1"

        flat = client.post(
            "/v1/agent/builder/compile",
            json={"mode": "no_code", "template_id": "test-fixer", "name": "flat-fixer"},
        )
        assert flat.status_code == 200 and flat.json()["manifest"]["name"] == "flat-fixer"

        bad = client.post("/v1/agent/builder/compile", json={"mode": "wrong"})
        assert bad.status_code == 400


def test_builder_spec_scoring() -> None:
    spec = builder_spec()
    assert spec["schema"] == "keelway.builder-spec/v1"
    assert len(spec["capabilities"]) == len(BUILDER_CAPABILITIES) == 10
    by_name = {c["capability"]: c for c in spec["capabilities"]}
    assert by_name["natural_language_builder"]["status"] == "unsupported"
    assert spec["summary"] == {"total": 10, "supported": 9, "partial": 0, "unsupported": 1}
