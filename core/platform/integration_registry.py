"""Unified integration registry catalog (KEEL-COMP-001 §8 / WS-B, WS-C).

Aggregates Keelway's real integration surfaces — external coding-agent
harness adapters, model providers, compute/sandbox backends, and MCP
server/tool bridges — into a single deterministic
``keelway.integration-catalog/v1`` document for marketplace, webapp, and
developer surfaces.

Honesty contract: entries describe only integrations with real,
committed implementation. ``status`` is ``implemented`` for shipped
subsystems; ``detect_harnesses`` / ``probe_compute`` optionally attach
live environment probes (which are machine-dependent and therefore off by
default so the catalog stays canonical).
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from core.agents.external.hosts import EXTERNAL_AGENT_ADAPTERS
from core.agents.sandbox import BubblewrapBackend, SeatbeltBackend
from core.models.registry import model_registry
from core.runner.environments import DockerRunnerBackend

INTEGRATION_CATALOG_SCHEMA = "keelway.integration-catalog/v1"
STATUS_IMPLEMENTED = "implemented"


def _entry(
    kind: str,
    integration_id: str,
    name: str,
    *,
    status: str = STATUS_IMPLEMENTED,
    capabilities: Optional[Dict[str, Any]] = None,
    evidence: Optional[str] = None,
    detection: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    entry: Dict[str, Any] = {
        "kind": kind,
        "id": integration_id,
        "name": name,
        "status": status,
    }
    if capabilities:
        entry["capabilities"] = capabilities
    if evidence:
        entry["evidence"] = evidence
    if detection is not None:
        entry["detection"] = detection
    return entry


def _harness_entries(*, detect: bool) -> List[Dict[str, Any]]:
    entries: List[Dict[str, Any]] = []
    for agent_id, adapter in sorted(EXTERNAL_AGENT_ADAPTERS.items()):
        detection = None
        if detect:
            try:
                det = adapter.detect()
                detection = {
                    "installed": det.installed,
                    "binary_path": det.binary_path,
                    "version": det.version,
                    "detail": det.detail,
                }
            except Exception as exc:  # detection must never break the catalog
                detection = {"installed": False, "detail": f"detection error: {exc}"}
        entries.append(
            _entry(
                "harness_adapter",
                agent_id,
                adapter.display_name or agent_id,
                capabilities=adapter.capabilities(),
                evidence="core/agents/external/",
                detection=detection,
            )
        )
    return entries


def _model_provider_entries() -> List[Dict[str, Any]]:
    grouped: Dict[str, Dict[str, Any]] = {}
    for meta in model_registry.list_models():
        provider = meta.provider.value
        slot = grouped.setdefault(
            provider,
            {"model_count": 0, "deployments": set(), "categories": set(), "families": set()},
        )
        slot["model_count"] += 1
        slot["deployments"].add(meta.deployment.value)
        slot["categories"].add(meta.category.value)
        slot["families"].add(meta.family.value)
    return [
        _entry(
            "model_provider",
            provider,
            provider.replace("_", " ").title(),
            capabilities={
                "model_count": slot["model_count"],
                "deployments": sorted(slot["deployments"]),
                "categories": sorted(slot["categories"]),
                "families": sorted(slot["families"]),
            },
            evidence="core/models/registry.py",
        )
        for provider, slot in sorted(grouped.items())
    ]


def _compute_entries(*, probe: bool) -> List[Dict[str, Any]]:
    detection = None
    if probe:
        try:
            detection = {"available": DockerRunnerBackend.available()}
        except Exception as exc:
            detection = {"available": False, "detail": f"probe error: {exc}"}
    return [
        _entry(
            "compute_provider",
            "docker_runner",
            "Docker Executor",
            capabilities={
                "env_create": True,
                "exec": True,
                "snapshot_restore": True,
                "cgroup_limits": True,
            },
            evidence="core/runner/environments.py",
            detection=detection,
        ),
        _entry(
            "compute_provider",
            "seatbelt_sandbox",
            "macOS Seatbelt Sandbox",
            capabilities={"command_exec": True, "resource_rlimits": True, "workspace_scoped": True},
            evidence="core/agents/sandbox.py",
        ),
        _entry(
            "compute_provider",
            "bubblewrap_sandbox",
            "Linux Bubblewrap Sandbox",
            capabilities={"command_exec": True, "resource_rlimits": True, "workspace_scoped": True},
            evidence="core/agents/sandbox.py",
        ),
    ]


def _mcp_entries() -> List[Dict[str, Any]]:
    return [
        _entry(
            "mcp_integration",
            "keelway-core-mcp",
            "Keelway Core Workspace MCP",
            capabilities={
                "builtin_server": True,
                "transports": ["builtin"],
                "sovereign_tools": True,
                "protocol_version": "2025-06-18",
            },
            evidence="core/platform/mcp_registry.py",
        ),
        _entry(
            "mcp_integration",
            "external-mcp-servers",
            "External MCP Servers (SSE / stdio)",
            capabilities={
                "transports": ["sse", "stdio"],
                "tool_bridge": True,
                "ssrf_defense": True,
                "stdio_injection_defense": True,
                "output_redaction": True,
            },
            evidence="core/platform/mcp_registry.py",
        ),
    ]


def build_integration_catalog(
    *,
    detect_harnesses: bool = False,
    probe_compute: bool = False,
) -> Dict[str, Any]:
    """Return the unified integration catalog.

    Deterministic by default: live host detection and compute probes are
    opt-in because their results depend on the machine, not the codebase.
    """
    harness = _harness_entries(detect=detect_harnesses)
    providers = _model_provider_entries()
    compute = _compute_entries(probe=probe_compute)
    mcp = _mcp_entries()
    integrations = harness + providers + compute + mcp
    return {
        "schema": INTEGRATION_CATALOG_SCHEMA,
        "integration_count": len(integrations),
        "by_kind": {
            kind: sum(1 for e in integrations if e["kind"] == kind)
            for kind in ("harness_adapter", "model_provider", "compute_provider", "mcp_integration")
        },
        "integrations": integrations,
    }
