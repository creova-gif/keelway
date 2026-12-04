"""KEEL-COMP-001 WS-B — provider-neutral harness adapter capability spec.

Emits a deterministic ``keelway.harness-spec/v1`` document describing every
harness integration Keelway claims: the six registered external adapters
(``core.agents.external.hosts``), the Keelway native agent loop, and the
mandated-but-not-yet-implemented hosts (Pi, Factory Droid, Antigravity,
Copilot CLI).

Honesty contract: a dimension is only ``supported`` when committed code
implements it today. ``partial`` means a real but incomplete path exists;
``unsupported`` means the adapter contract has no such capability;
``not_implemented`` means no adapter exists at all. Detection is opt-in
(``detect=True``) because binary probing is machine-dependent.

Dimensions (WS-B mandated interface):
    capability_discovery, session_init, task_submission, streaming,
    tools, permissions, cancellation, recovery, artifacts, usage, errors
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from core.agents.external.base import AgentHostAdapter
from core.agents.external.hosts import EXTERNAL_AGENT_ADAPTERS

HARNESS_SPEC_SCHEMA = "keelway.harness-spec/v1"

CAPABILITY_DIMENSIONS = (
    "capability_discovery",
    "session_init",
    "task_submission",
    "streaming",
    "tools",
    "permissions",
    "cancellation",
    "recovery",
    "artifacts",
    "usage",
    "errors",
)

# Hosts mandated by WS-B that have no adapter yet. Listed explicitly so the
# spec is a complete competitive inventory, not just a mirror of the registry.
PLANNED_HOSTS = (
    {"agent_id": "pi", "display_name": "Pi", "note": "No adapter; awaiting authorized integration."},
    {"agent_id": "factory_droid", "display_name": "Factory Droid", "note": "No adapter; awaiting authorized integration."},
    {"agent_id": "antigravity", "display_name": "Antigravity", "note": "No adapter; awaiting authorized integration."},
    {"agent_id": "copilot_cli", "display_name": "GitHub Copilot CLI", "note": "No adapter; awaiting authorized integration."},
)

# Per-adapter capability matrix. Evidence keys point at the implementing
# modules so reviewers can verify each "supported" claim.
_ADAPTER_MATRIX: Dict[str, Dict[str, Any]] = {
    "claude_code": {
        "capability_discovery": ("supported", "core.agents.external.hosts._detect_binary"),
        "session_init": ("unsupported", "host owns its session; Keelway governance is hook-intercept only"),
        "task_submission": ("unsupported", "no Keelway->CLI task channel; hooks observe, never submit"),
        "streaming": ("partial", "core.agents.external.runner drains stdout/stderr into AgentRunEvent stream"),
        "tools": ("supported", "PreToolUse hook payload -> NormalizedToolCall -> co-harness policy"),
        "permissions": ("supported", "audit_only + enforce modes via SQLiteAgentCoharnessEngine"),
        "cancellation": ("partial", "process kill on timeout in run_agent_process; no mid-run cancel API"),
        "recovery": ("unsupported", "no session resume/reconnect path"),
        "artifacts": ("partial", "stdout/stderr tails + tape spans via run_result_to_tape_span"),
        "usage": ("unsupported", "no token/cost accounting from host output"),
        "errors": ("partial", "AgentRunError + scrubbed_summary surface failures"),
    },
    "codex_cli": {
        "capability_discovery": ("supported", "core.agents.external.hosts._detect_binary"),
        "session_init": ("unsupported", "host owns its session; hook-intercept governance only"),
        "task_submission": ("unsupported", "no Keelway->CLI task channel"),
        "streaming": ("partial", "core.agents.external.runner event stream"),
        "tools": ("supported", "PreToolUse hook (Claude-style or nested tool/input) -> NormalizedToolCall"),
        "permissions": ("supported", "audit_only + enforce modes"),
        "cancellation": ("partial", "process kill on timeout only"),
        "recovery": ("unsupported", "no session resume"),
        "artifacts": ("partial", "stream tails + tape spans"),
        "usage": ("unsupported", "no usage accounting"),
        "errors": ("partial", "AgentRunError + scrubbed_summary"),
    },
    "cursor": {
        "capability_discovery": ("supported", "core.agents.external.hosts._detect_binary"),
        "session_init": ("unsupported", "host owns its session"),
        "task_submission": ("unsupported", "no Keelway->CLI task channel"),
        "streaming": ("partial", "core.agents.external.runner event stream"),
        "tools": ("supported", "Cursor preToolUse payload (lowercase events, workspace_roots authoritative)"),
        "permissions": ("partial", "hook schema version-sensitive; audit_only until contract-tested on pinned CLI"),
        "cancellation": ("partial", "process kill on timeout only"),
        "recovery": ("unsupported", "no session resume"),
        "artifacts": ("partial", "stream tails + tape spans"),
        "usage": ("unsupported", "no usage accounting"),
        "errors": ("partial", "AgentRunError + scrubbed_summary"),
    },
    "opencode": {
        "capability_discovery": ("supported", "core.agents.external.hosts._detect_binary"),
        "session_init": ("unsupported", "host owns its session"),
        "task_submission": ("unsupported", "no Keelway->CLI task channel"),
        "streaming": ("partial", "core.agents.external.runner event stream"),
        "tools": ("supported", "generated TS plugin -> tool.execute.before -> canonical payload"),
        "permissions": ("supported", "plugin throws to block DENY/HOLD verdicts"),
        "cancellation": ("partial", "process kill on timeout only"),
        "recovery": ("unsupported", "no session resume"),
        "artifacts": ("partial", "stream tails + tape spans"),
        "usage": ("unsupported", "no usage accounting"),
        "errors": ("partial", "AgentRunError + scrubbed_summary"),
    },
    "gemini_cli": {
        "capability_discovery": ("supported", "core.agents.external.hosts._detect_binary"),
        "session_init": ("supported", "AcpClient.initialize + session_new (core.agents.external.acp)"),
        "task_submission": ("supported", "AcpClient.prompt / run_prompt"),
        "streaming": ("supported", "session/update normalized to canonical events (acp.normalize_session_update) + event_sink"),
        "tools": ("supported", "session/request_permission -> NormalizedToolCall -> policy"),
        "permissions": ("supported", "ACP permission request auto-answered by policy verdict"),
        "cancellation": ("supported", "AcpClient.cancel sends session/cancel notification then closes"),
        "recovery": ("partial", "session/load implemented; gated on agent loadSession capability, falls back to session/new"),
        "artifacts": ("partial", "AcpSessionResult text + permission decision log"),
        "usage": ("partial", "acp.extract_usage surfaces agent-reported usage from prompt result/updates; none synthesized"),
        "errors": ("partial", "AcpSessionResult carries stop_reason/error surface"),
    },
    "hermes_acp": {
        "capability_discovery": ("supported", "binary probe + `hermes-acp --check` health gate"),
        "session_init": ("supported", "AcpClient.initialize + session_new"),
        "task_submission": ("supported", "AcpClient.prompt / run_prompt"),
        "streaming": ("supported", "session/update normalized to canonical events + event_sink"),
        "tools": ("supported", "session/request_permission -> NormalizedToolCall"),
        "permissions": ("supported", "policy-answered permission requests"),
        "cancellation": ("supported", "AcpClient.cancel sends session/cancel notification then closes"),
        "recovery": ("partial", "session/load implemented; gated on agent loadSession capability"),
        "artifacts": ("partial", "AcpSessionResult + decision log"),
        "usage": ("partial", "acp.extract_usage surfaces agent-reported usage; none synthesized"),
        "errors": ("partial", "AcpSessionResult error surface"),
    },
}

_NATIVE_MATRIX: Dict[str, Any] = {
    "capability_discovery": ("supported", "core.orchestration.agent_loop + core.agents.manifest registry"),
    "session_init": ("supported", "agent loop session/step lifecycle in core.orchestration.agent_loop"),
    "task_submission": ("supported", "POST /v1/tasks + step_agent; kstack_execute for skills"),
    "streaming": ("supported", "SSE execution stream + flight recorder tape events"),
    "tools": ("supported", "sandboxed tool runner + co-harness interception"),
    "permissions": ("supported", "P-10 approval gate, RBAC, emergency stop, autonomy tiers"),
    "cancellation": ("partial", "step/task abort paths; no mid-tool-call cancel primitive"),
    "recovery": ("partial", "execution_stream checkpoints + self_healing worktree loops; cross-process resume unverified"),
    "artifacts": ("supported", "flight tapes, receipts, audit ledger, tape spans"),
    "usage": ("supported", "core.models.cost_ledger token/cost accounting"),
    "errors": ("supported", "structured step statuses + scrubbed error surfaces"),
}


def _dims_from_matrix(matrix: Dict[str, Any]) -> Dict[str, Dict[str, str]]:
    return {
        dim: {"status": matrix[dim][0], "evidence": matrix[dim][1]}
        for dim in CAPABILITY_DIMENSIONS
    }


def _adapter_entry(adapter: AgentHostAdapter) -> Dict[str, Any]:
    matrix = _ADAPTER_MATRIX.get(adapter.agent_id)
    caps = adapter.capabilities()
    entry: Dict[str, Any] = {
        "agent_id": adapter.agent_id,
        "display_name": adapter.display_name,
        "binary_name": adapter.binary_name,
        "hook_event": adapter.hook_event,
        "supported_modes": list(adapter.supported_modes),
        "transport": "acp" if getattr(adapter, "acp_args", None) is not None and adapter.hook_event == "session/request_permission" else "hook",
        "adapter_capabilities": caps,
    }
    if matrix is not None:
        entry["dimensions"] = _dims_from_matrix(matrix)
        statuses = [v["status"] for v in entry["dimensions"].values()]
        entry["summary"] = {
            "supported": statuses.count("supported"),
            "partial": statuses.count("partial"),
            "unsupported": statuses.count("unsupported"),
        }
    return entry


def build_harness_spec(*, detect: bool = False) -> Dict[str, Any]:
    """Return the ``keelway.harness-spec/v1`` capability document.

    ``detect=True`` attaches live ``AgentDetection`` results per adapter
    (machine-dependent; never raises — detection failures are reported
    as ``installed: false`` with detail).
    """
    detections: Dict[str, Any] = {}
    if detect:
        for agent_id, adapter in EXTERNAL_AGENT_ADAPTERS.items():
            try:
                det = adapter.detect()
                detections[agent_id] = {
                    "installed": det.installed,
                    "binary_path": det.binary_path,
                    "version": det.version,
                    "detail": det.detail,
                }
            except Exception as exc:
                detections[agent_id] = {"installed": False, "detail": f"detection error: {exc}"}

    harnesses: List[Dict[str, Any]] = [
        {
            "agent_id": "keelway_native",
            "display_name": "Keelway Native Harness",
            "transport": "native",
            "dimensions": _dims_from_matrix(_NATIVE_MATRIX),
            "summary": {
                "supported": sum(1 for v in _NATIVE_MATRIX.values() if v[0] == "supported"),
                "partial": sum(1 for v in _NATIVE_MATRIX.values() if v[0] == "partial"),
                "unsupported": 0,
            },
        }
    ]
    for agent_id in sorted(EXTERNAL_AGENT_ADAPTERS):
        entry = _adapter_entry(EXTERNAL_AGENT_ADAPTERS[agent_id])
        if detect:
            entry["detection"] = detections.get(agent_id)
        harnesses.append(entry)
    for planned in PLANNED_HOSTS:
        harnesses.append(
            {
                "agent_id": planned["agent_id"],
                "display_name": planned["display_name"],
                "status": "not_implemented",
                "note": planned["note"],
                "dimensions": {dim: {"status": "not_implemented", "evidence": "no adapter registered"} for dim in CAPABILITY_DIMENSIONS},
            }
        )

    return {
        "schema": HARNESS_SPEC_SCHEMA,
        "harness_count": len(harnesses),
        "capability_dimensions": list(CAPABILITY_DIMENSIONS),
        "detection": "live" if detect else "static",
        "harnesses": harnesses,
    }
