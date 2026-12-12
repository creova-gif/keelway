"""KEEL-COMP-001 WS-L — horizontal workflow catalog + measurable scorecards.

A catalog entry is a versioned ``keelway.workflow-dag/v1`` definition shipped
with the platform, tagged to a horizontal domain (research, docs, compliance,
data analysis, support, business ops). Every entry is a *real* executable
workflow: it validates through :func:`dag.validate_definition`, installs via
:func:`dag.put_definition`, and runs through the durable DAG engine — the
same path as user-authored workflows. Nothing in the catalog is an advertised
hypothetical.

Measurability: :func:`score_run` derives a ``keelway.workflow-scorecard/v1``
record from a run record — completion rate, per-node durations, task linkage,
wall time — so workflow outcomes are quantified, not vibes.

Honesty contract: domains without real substrate (finance, marketing) are
declared :data:`UNIMPLEMENTED_DOMAINS` and surfaced as unsupported in the
capability spec rather than shipped as thin placeholder DAGs.
"""

from __future__ import annotations

import time
from collections import Counter
from typing import Any, Dict, List, Optional

from core.orchestration import dag

CATALOG_SCHEMA = "keelway.workflow-catalog/v1"
SCORECARD_SCHEMA = "keelway.workflow-scorecard/v1"

#: Horizontal domains named by WS-L that have no real substrate today.
UNIMPLEMENTED_DOMAINS: Dict[str, str] = {
    "marketing": "no campaign/CRM/email substrate exists; a placeholder DAG would be an advertised hypothetical",
    "finance": "no billing/ledger-mutation substrate exists; cost telemetry is read-only and not a finance workflow",
}

MAX_STEPS_TEXT = 4000


def _node(nid: str, goal: str, *, deps: Optional[List[str]] = None, steps: Optional[List[str]] = None,
          max_tool_calls: int = 12) -> Dict[str, Any]:
    node: Dict[str, Any] = {"id": nid, "goal": goal, "depends_on": deps or [], "budget": {"max_tool_calls": max_tool_calls}}
    if steps:
        node["steps"] = steps
    return node


def _entry(workflow_id: str, domain: str, description: str, nodes: List[Dict[str, Any]],
           *, version: str = "1.0.0", max_concurrency: int = 2) -> Dict[str, Any]:
    return {
        "schema": CATALOG_SCHEMA,
        "workflow_id": workflow_id,
        "domain": domain,
        "implemented": True,
        "metrics": ["completion_rate", "node_durations_s", "task_linkage", "wall_time_s"],
        "definition": {
            "schema": dag.DAG_SCHEMA,
            "name": workflow_id,
            "version": version,
            "description": description,
            "max_concurrency": max_concurrency,
            "nodes": nodes,
        },
    }


BUILTIN_WORKFLOWS: List[Dict[str, Any]] = [
    _entry(
        "research-brief", "research",
        "Gather workspace sources on a topic, synthesize findings, emit a cited brief.",
        [
            _node("gather", "Collect the relevant sources for the research question from the workspace and any permitted retrieval tools; record each source's origin.", max_tool_calls=16),
            _node("synthesize", "Synthesize the gathered sources into key findings; resolve contradictions and note confidence.", deps=["gather"]),
            _node("cite", "Emit the research brief with a citation for every claim back to a gathered source; flag any unsupported claim.", deps=["synthesize"], max_tool_calls=8),
        ],
    ),
    _entry(
        "doc-sync-audit", "docs",
        "Verify that a change's documentation obligations were met: touched docs, handoff currency, gap report.",
        [
            _node("inventory", "Inventory the docs surfaces the change touches (task docs, ADRs, handoff records, API docs) and list what each must reflect."),
            _node("verify", "Check each inventoried surface for currency against the change: stale claims, missing handoffs, undocumented endpoints.", deps=["inventory"]),
            _node("report", "Emit the doc-sync gap report: confirmed-current surfaces and an enumerated list of gaps with owning file.", deps=["verify"], max_tool_calls=8),
        ],
    ),
    _entry(
        "compliance-scan", "compliance",
        "Credential-pattern sweep + audit-chain integrity check + findings report.",
        [
            _node("scan-secrets", "Sweep the workspace for credential patterns (API keys, bearer tokens, private keys, .env contents) using the DLP pattern set; record file:line evidence without copying secret values.", max_tool_calls=16),
            _node("audit-chain", "Verify the tamper-evident audit hash chain end-to-end; report any broken link with the first divergent event id.", deps=["scan-secrets"]),
            _node("findings", "Emit the compliance findings report: findings by severity with evidence pointers and the audit-chain verdict.", deps=["audit-chain"], max_tool_calls=8),
        ],
    ),
    _entry(
        "dataset-profile", "data_analysis",
        "Profile workspace data files: schema, cardinalities, quality checks, summary.",
        [
            _node("profile", "Profile the target dataset(s): row counts, column types, cardinalities, value distributions.", max_tool_calls=16),
            _node("quality", "Run data-quality checks over the profile: nulls, duplicates, outliers, invariant violations; enumerate each with affected counts.", deps=["profile"]),
            _node("summarize", "Emit the analysis summary: dataset shape, quality findings ranked by severity, and recommended next steps.", deps=["quality"], max_tool_calls=8),
        ],
    ),
    _entry(
        "incident-triage", "support",
        "Collect error signals, classify severity, draft the response + escalation decision.",
        [
            _node("collect", "Collect the error signals for the incident: failing runs, audit denials, error logs within the incident window.", max_tool_calls=16),
            _node("classify", "Classify the incident severity from blast radius and signal rate; name the suspected failing component.", deps=["collect"]),
            _node("respond", "Draft the user-facing response and the escalation decision (handle locally vs escalate) with the evidence that justifies it.", deps=["classify"], max_tool_calls=8),
        ],
    ),
    _entry(
        "ops-review", "business_ops",
        "Roll up run telemetry, cost ledger, and task state into an ops review with anomalies.",
        [
            _node("collect-status", "Roll up the operating picture: recent agent runs, workflow runs, cost ledger totals, and queue depth.", max_tool_calls=16),
            _node("anomalies", "Detect anomalies in the rollup: failed-run spikes, cost regressions, stalled tasks; rank by impact.", deps=["collect-status"]),
            _node("brief", "Emit the ops brief: headline metrics, ranked anomalies, and one recommended action per anomaly.", deps=["anomalies"], max_tool_calls=8),
        ],
    ),
]

_ENTRIES = {e["workflow_id"]: e for e in BUILTIN_WORKFLOWS}


def catalog() -> List[Dict[str, Any]]:
    """Summary view of every builtin entry plus honestly-declared gaps."""
    out = []
    for e in BUILTIN_WORKFLOWS:
        definition = dag.validate_definition(e["definition"])
        out.append({
            "workflow_id": e["workflow_id"],
            "domain": e["domain"],
            "description": definition["description"],
            "version": definition["version"],
            "node_count": len(definition["nodes"]),
            "metrics": e["metrics"],
            "implemented": True,
        })
    for domain, reason in UNIMPLEMENTED_DOMAINS.items():
        out.append({"workflow_id": None, "domain": domain, "implemented": False, "reason": reason})
    return out


def get_entry(workflow_id: str) -> Optional[Dict[str, Any]]:
    """Full catalog entry with the validated definition, or None."""
    entry = _ENTRIES.get(workflow_id)
    if entry is None:
        return None
    validated = dag.validate_definition(entry["definition"])
    return {
        "workflow_id": entry["workflow_id"],
        "domain": entry["domain"],
        "implemented": True,
        "metrics": entry["metrics"],
        "definition": validated,
    }


def install(workflow_id: str) -> Dict[str, Any]:
    """Register a catalog workflow as an immutable DAG definition."""
    entry = get_entry(workflow_id)
    if entry is None:
        raise KeyError(workflow_id)
    return dag.put_definition(entry["definition"])


def score_run(run: Dict[str, Any]) -> Dict[str, Any]:
    """Derive a ``keelway.workflow-scorecard/v1`` from a run record.

    Every metric is computed from committed run state — never inferred.
    A running/cancelled run scores its current state and says so.
    """
    nodes = run.get("nodes") or {}
    counts = Counter(str(st.get("status") or "unknown") for st in nodes.values())
    durations: Dict[str, float] = {}
    for nid, st in nodes.items():
        started, ended = st.get("started_at"), st.get("ended_at")
        if isinstance(started, (int, float)) and isinstance(ended, (int, float)):
            durations[nid] = round(ended - started, 3)
    started_all = [st["started_at"] for st in nodes.values() if isinstance(st.get("started_at"), (int, float))]
    ended_all = [st["ended_at"] for st in nodes.values() if isinstance(st.get("ended_at"), (int, float))]
    total = len(nodes)
    completed = counts.get("completed", 0)
    linked = sum(1 for st in nodes.values() if st.get("task_id"))
    status = str(run.get("status") or "unknown")
    return {
        "schema": SCORECARD_SCHEMA,
        "run_id": run.get("run_id"),
        "definition": run.get("definition"),
        "status": status,
        "terminal": status in dag.RUN_TERMINAL,
        "node_count": total,
        "status_counts": dict(counts),
        "completion_rate": round(completed / total, 4) if total else 0.0,
        "task_linkage": {"linked": linked, "total": total},
        "node_durations_s": durations,
        "wall_time_s": round(max(ended_all) - min(started_all), 3) if started_all and ended_all else None,
        "measured_at": time.time(),
    }
