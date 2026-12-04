"""KEEL-COMP-001 WS-C — compute provider capability spec + selection.

Emits a deterministic ``keelway.compute-spec/v1`` document describing every
compute backend Keelway can execute agent work on, plus planned providers
from the WS-C mandate (self-hosted workers, remote dev machines, managed
cloud, enterprise infra). Mirrors the honesty contract of
``core.agents.external.harness_spec``: ``supported`` requires committed
code; every cell carries verifiable evidence.

Also provides ``select_compute_provider`` — deterministic capability-based
selection over implemented providers. Selection never fabricates a node:
it returns ``None`` when no implemented provider satisfies the request.

Dimensions:
    capability_probe, provisioning, isolation, network_policy,
    resource_limits, persistence, remote_execution, health_checks,
    usage_metering
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Sequence

from core.agents.sandbox import BubblewrapBackend, SeatbeltBackend
from core.runner.environments import DockerRunnerBackend

COMPUTE_SPEC_SCHEMA = "keelway.compute-spec/v1"

CAPABILITY_DIMENSIONS = (
    "capability_probe",
    "provisioning",
    "isolation",
    "network_policy",
    "resource_limits",
    "persistence",
    "remote_execution",
    "health_checks",
    "usage_metering",
)

# WS-C mandated providers with no implementation yet.
PLANNED_PROVIDERS = (
    {"provider_id": "self_hosted_worker", "display_name": "Self-Hosted Worker",
     "note": "No implementation; awaiting authorized integration."},
    {"provider_id": "remote_dev_machine", "display_name": "Remote Dev Machine",
     "note": "No implementation; awaiting authorized pairing protocol (WS-I)."},
    {"provider_id": "managed_cloud", "display_name": "Managed Cloud Compute",
     "note": "No implementation; awaiting commercial architecture (WS-S)."},
    {"provider_id": "enterprise_infra", "display_name": "Enterprise Infrastructure",
     "note": "No implementation; awaiting enterprise deployment workstream."},
)

_PROVIDER_MATRIX: Dict[str, Dict[str, Any]] = {
    "docker_runner": {
        "capability_probe": ("supported", "DockerRunnerBackend.available() + diagnostic_reason()"),
        "provisioning": ("supported", "create/destroy/list_environments over docker CLI"),
        "isolation": ("supported", "container isolation, --network none default, bind-mounted workspace only"),
        "network_policy": ("supported", "create(network=...) param; default 'none' = no egress"),
        "resource_limits": ("supported", "cgroup memory_mb/cpus/pids_limit via _resource_args"),
        "persistence": ("supported", "snapshot/restore via docker commit + RunnerEnvironment records"),
        "remote_execution": ("unsupported", "local docker daemon only; no remote node protocol"),
        "health_checks": ("supported", "available() probes `docker info`"),
        "usage_metering": ("partial", "docker stats snapshot per exec -> .keelway/usage/exec-usage.jsonl (core/platform/usage_meter.py); instantaneous, not billing-grade"),
    },
    "seatbelt_sandbox": {
        "capability_probe": ("supported", "SeatbeltBackend.available() (macOS only)"),
        "provisioning": ("unsupported", "wrap-based executor; no environment lifecycle"),
        "isolation": ("supported", "macOS Seatbelt SBPL profile, workspace-scoped, read_roots"),
        "network_policy": ("partial", "profile denies by default; explicit network rules not exposed"),
        "resource_limits": ("supported", "rlimits via resource_limits_report/_rlimits"),
        "persistence": ("unsupported", "ephemeral per-invocation sandbox"),
        "remote_execution": ("unsupported", "local process execution only"),
        "health_checks": ("supported", "available() + Sandbox.diagnose()"),
        "usage_metering": ("partial", "rusage children CPU/wall deltas per exec -> usage log (core/platform/usage_meter.py); ru_maxrss is largest-child peak"),
    },
    "bubblewrap_sandbox": {
        "capability_probe": ("supported", "BubblewrapBackend.available() (Linux only)"),
        "provisioning": ("unsupported", "wrap-based executor; no environment lifecycle"),
        "isolation": ("supported", "Linux bubblewrap namespaces, hidden_roots, workspace-scoped"),
        "network_policy": ("partial", "unshared netns by default; explicit policy knobs limited"),
        "resource_limits": ("supported", "rlimits via resource_limits_report/_rlimits"),
        "persistence": ("unsupported", "ephemeral per-invocation sandbox"),
        "remote_execution": ("unsupported", "local process execution only"),
        "health_checks": ("supported", "available() + diagnostic_reason()"),
        "usage_metering": ("partial", "rusage children CPU/wall deltas per exec -> usage log (core/platform/usage_meter.py); ru_maxrss is largest-child peak"),
    },
    "local_process": {
        "capability_probe": ("supported", "core.agents.external.runner.run_agent_process + scrub_env"),
        "provisioning": ("unsupported", "no environment lifecycle"),
        "isolation": ("unsupported", "env-scrubbed launch only (core.security.env_scrub); no OS sandbox"),
        "network_policy": ("unsupported", "inherits host network; no policy layer"),
        "resource_limits": ("unsupported", "no rlimits/cgroup enforcement"),
        "persistence": ("unsupported", "ephemeral process only"),
        "remote_execution": ("unsupported", "local process execution only"),
        "health_checks": ("supported", "AgentRunResult returncode/error surface (core.agents.external.runner)"),
        "usage_metering": ("partial", "rusage children CPU/wall deltas per agent run -> usage log (core/platform/usage_meter.py)"),
    },
}

# Deterministic preference order for capability-based selection:
# strongest isolation first, local fallbacks last. Selection only returns
# implemented providers — never a planned one.
_SELECTION_ORDER = ("docker_runner", "bubblewrap_sandbox", "seatbelt_sandbox", "local_process")

# How each provider executes work — callers filter on this so e.g. the
# wrap-executor Sandbox never selects a container environment.
_EXECUTION_MODEL = {
    "docker_runner": "container_env",
    "bubblewrap_sandbox": "wrap_exec",
    "seatbelt_sandbox": "wrap_exec",
    "local_process": "process",
}


def _dims(matrix: Dict[str, Any]) -> Dict[str, Dict[str, str]]:
    return {dim: {"status": matrix[dim][0], "evidence": matrix[dim][1]}
            for dim in CAPABILITY_DIMENSIONS}


def _summary(dims: Dict[str, Dict[str, str]]) -> Dict[str, int]:
    statuses = [c["status"] for c in dims.values()]
    return {"supported": statuses.count("supported"),
            "partial": statuses.count("partial"),
            "unsupported": statuses.count("unsupported")}


def _provider_entry(provider_id: str, display_name: str, matrix: Dict[str, Any],
                    *, probe: bool) -> Dict[str, Any]:
    dims = _dims(matrix)
    entry: Dict[str, Any] = {
        "provider_id": provider_id,
        "display_name": display_name,
        "status": "implemented",
        "execution_model": _EXECUTION_MODEL[provider_id],
        "dimensions": dims,
        "summary": _summary(dims),
        "selectable": True,
    }
    if probe:
        entry["detection"] = _probe_provider(provider_id)
    return entry


def _probe_provider(provider_id: str) -> Dict[str, Any]:
    try:
        if provider_id == "docker_runner":
            return {"available": DockerRunnerBackend.available(),
                    "detail": DockerRunnerBackend.diagnostic_reason()}
        if provider_id == "seatbelt_sandbox":
            return {"available": SeatbeltBackend.available()}
        if provider_id == "bubblewrap_sandbox":
            return {"available": BubblewrapBackend.available(),
                    "detail": BubblewrapBackend.diagnostic_reason()}
        if provider_id == "local_process":
            return {"available": True}
    except Exception as exc:
        return {"available": False, "detail": f"probe error: {exc}"}
    return {"available": False, "detail": "unknown provider"}


def build_compute_spec(*, probe: bool = False) -> Dict[str, Any]:
    """Return the ``keelway.compute-spec/v1`` capability document."""
    names = {
        "docker_runner": "Docker Runner",
        "seatbelt_sandbox": "macOS Seatbelt Sandbox",
        "bubblewrap_sandbox": "Linux Bubblewrap Sandbox",
        "local_process": "Local Process (env-scrubbed, unsandboxed)",
    }
    providers = [
        _provider_entry(pid, names[pid], _PROVIDER_MATRIX[pid], probe=probe)
        for pid in _SELECTION_ORDER
    ]
    for planned in PLANNED_PROVIDERS:
        providers.append({
            "provider_id": planned["provider_id"],
            "display_name": planned["display_name"],
            "status": "not_implemented",
            "note": planned["note"],
            "selectable": False,
            "dimensions": {dim: {"status": "not_implemented",
                                 "evidence": "no provider implemented"}
                           for dim in CAPABILITY_DIMENSIONS},
        })
    return {
        "schema": COMPUTE_SPEC_SCHEMA,
        "provider_count": len(providers),
        "capability_dimensions": list(CAPABILITY_DIMENSIONS),
        "detection": "live" if probe else "static",
        "providers": providers,
    }


def select_compute_provider(
    requirements: Optional[Sequence[str]] = None,
    *,
    kind: str = "exec",
    execution_model: Optional[str] = None,
    probe: bool = False,
) -> Optional[Dict[str, Any]]:
    """Deterministically select an implemented compute provider.

    ``requirements`` is a sequence of capability-dimension names that must
    be ``supported`` (e.g. ``("isolation", "resource_limits")``).
    ``kind="exec"`` requires command execution capability (every current
    provider has it); ``kind="environment"`` additionally requires
    provisioning+persistence (docker_runner only today).
    ``execution_model`` filters to ``"container_env"``, ``"wrap_exec"``,
    or ``"process"`` providers. ``probe=True`` skips providers whose live
    availability check fails (cached by each backend).

    Returns a provider descriptor ``{"provider_id", "display_name",
    "execution_model", "matched_requirements"}`` or ``None`` — never a
    planned provider.
    """
    required = set(requirements or ())
    for pid in _SELECTION_ORDER:
        if execution_model is not None and _EXECUTION_MODEL[pid] != execution_model:
            continue
        if probe and not _probe_provider(pid).get("available"):
            continue
        matrix = _PROVIDER_MATRIX[pid]
        dims = {dim: matrix[dim][0] for dim in CAPABILITY_DIMENSIONS}
        if kind == "environment" and not (
            dims["provisioning"] == "supported" and dims["persistence"] == "supported"
        ):
            continue
        if kind not in ("exec", "environment"):
            return None
        if all(dims.get(req) == "supported" for req in required):
            return {
                "provider_id": pid,
                "display_name": {
                    "docker_runner": "Docker Runner",
                    "seatbelt_sandbox": "macOS Seatbelt Sandbox",
                    "bubblewrap_sandbox": "Linux Bubblewrap Sandbox",
                    "local_process": "Local Process (env-scrubbed, unsandboxed)",
                }[pid],
                "execution_model": _EXECUTION_MODEL[pid],
                "matched_requirements": sorted(required),
                "note": "availability is machine-dependent; call probe before use",
            }
    return None
