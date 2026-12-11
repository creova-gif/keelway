"""KEEL-COMP-001 WS-K — universal agent builder capability spec.

Emits a deterministic ``keelway.builder-spec/v1`` document scoring the
mandated builder dimensions: the three authoring modes converging on one
executable platform definition, unified compile, manifest validation,
scaffold+register with a test-harness gate, and portable packaging.

Honesty contract: ``supported`` means committed code implements it today;
``partial`` a real but incomplete path; ``unsupported`` no such capability.
"""

from __future__ import annotations

from typing import Any, Dict, List

BUILDER_SPEC_SCHEMA = "keelway.builder-spec/v1"

BUILDER_CAPABILITIES: List[Dict[str, Any]] = [
    {
        "capability": "no_code_mode",
        "status": "supported",
        "substrate": "core/agents/builder.py BUILTIN_TEMPLATES + AgentBuilder.create_from_template (template_id + overrides → AgentSpec)",
        "evidence": "tests/test_agent_compile.py; POST /v1/agent/builder/scaffold",
        "notes": "Pick a shipped template, override parameters, no spec authoring required.",
    },
    {
        "capability": "low_code_mode",
        "status": "supported",
        "substrate": "core/agents/spec.py AgentSpec (keelway.spec/v1) → to_manifest_dict",
        "evidence": "tests/test_agent_compile.py",
        "notes": "Structured spec authoring: instructions, tools, permissions, budget, evaluation criteria.",
    },
    {
        "capability": "developer_mode",
        "status": "supported",
        "substrate": "core/agents/compile.py developer branch → am.validate on a hand-written keelway.agent/v1 manifest",
        "evidence": "tests/test_agent_compile.py",
        "notes": "Raw manifests compile directly without an AgentSpec round-trip.",
    },
    {
        "capability": "unified_compile",
        "status": "supported",
        "substrate": "core/agents/compile.py compile_agent_definition(mode, payload)",
        "evidence": "POST /v1/agent/builder/compile",
        "notes": "Single dry-run entry: validates and returns the compiled manifest + errors/warnings without side effects.",
    },
    {
        "capability": "single_executable_definition",
        "status": "supported",
        "substrate": "All three modes converge on keelway.agent/v1 (core/agents/manifest.py AgentManifest)",
        "evidence": "tests/test_agent_compile.py — all modes validate against one schema",
        "notes": "One canonical definition regardless of authoring mode.",
    },
    {
        "capability": "manifest_validation",
        "status": "supported",
        "substrate": "am.validate → Report(errors, warnings) incl. tool/permission/sandbox cross-rules",
        "evidence": "tests/test_agent_compile.py",
        "notes": "Fail-closed: invalid manifests return enumerated errors; risky-but-valid configs return warnings.",
    },
    {
        "capability": "scaffold_and_register",
        "status": "supported",
        "substrate": "AgentBuilder.build_and_register — artifacts, DB registration, sealed AgentBuildReceipt",
        "evidence": "POST /v1/agent/builder/scaffold",
        "notes": "Generates runner/manifest/spec/test artifacts and registers the manifest.",
    },
    {
        "capability": "test_harness_gate",
        "status": "supported",
        "substrate": "build_and_register runs the generated unittest harness with a scrubbed env; tests_passed lands on the receipt",
        "evidence": "AgentBuildReceipt.tests_passed",
        "notes": "Every scaffold executes a generated validation harness; failures surface on the sealed receipt.",
    },
    {
        "capability": "portable_packaging",
        "status": "supported",
        "substrate": "spec_bundle.py Ed25519-signed bundles + AgentBundlePacker pack/unpack + template export/install",
        "evidence": "POST /v1/agent/builder/pack|unpack|templates/export|install",
        "notes": "Signed, verifiable, portable agent distribution.",
    },
    {
        "capability": "natural_language_builder",
        "status": "unsupported",
        "substrate": "none — no NL→spec generation exists",
        "evidence": "honest gap",
        "notes": "No-code means 'pick a template', not 'describe the agent in prose'; NL compilation is future scope.",
    },
]


def builder_spec() -> Dict[str, Any]:
    supported = sum(1 for c in BUILDER_CAPABILITIES if c["status"] == "supported")
    partial = sum(1 for c in BUILDER_CAPABILITIES if c["status"] == "partial")
    unsupported = sum(1 for c in BUILDER_CAPABILITIES if c["status"] == "unsupported")
    return {
        "schema": BUILDER_SPEC_SCHEMA,
        "generated_by": "core.agents.builder_spec",
        "capabilities": BUILDER_CAPABILITIES,
        "summary": {
            "total": len(BUILDER_CAPABILITIES),
            "supported": supported,
            "partial": partial,
            "unsupported": unsupported,
        },
    }
