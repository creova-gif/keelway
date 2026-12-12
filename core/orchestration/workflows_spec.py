"""KEEL-COMP-001 WS-L — horizontal workflows capability spec.

Emits a deterministic ``keelway.workflows-spec/v1`` document scoring the
mandated horizontal-workflow dimensions: durable versioned DAG definitions,
reconciled runs, a shipped catalog of real workflows across domains, and
measurable outcomes.

Honesty contract: ``supported`` means committed code implements it today;
``partial`` a real but incomplete path; ``unsupported`` no such capability.
Finance and marketing are honestly unsupported — no billing/CRM/email
substrate exists, and WS-L forbids advertised hypotheticals.
"""

from __future__ import annotations

from typing import Any, Dict, List

from core.orchestration.workflow_catalog import UNIMPLEMENTED_DOMAINS

WORKFLOWS_SPEC_SCHEMA = "keelway.workflows-spec/v1"

WORKFLOWS_CAPABILITIES: List[Dict[str, Any]] = [
    {
        "capability": "durable_dag_definitions",
        "status": "supported",
        "substrate": "core/orchestration/dag.py — keelway.workflow-dag/v1 validate + immutable name@version persistence",
        "evidence": "POST/GET /v1/workflows/dag",
        "notes": "Validated (cycles, deps, budgets, isolation) and content-digested; re-put with different content fails closed.",
    },
    {
        "capability": "durable_runs_reconciled",
        "status": "supported",
        "substrate": "keelway.workflow-run/v1 records + _reconcile_dag_run against live agent tasks",
        "evidence": "GET /v1/workflows/dag/runs[/.../reconcile|cancel]",
        "notes": "Per-node status durable on disk; reconcile launches newly-ready nodes; cancel is propagated.",
    },
    {
        "capability": "research_workflow",
        "status": "supported",
        "substrate": "workflow_catalog research-brief: gather → synthesize → cite",
        "evidence": "GET /v1/workflows/catalog/research-brief",
        "notes": "Real executable DAG; every claim must cite a gathered source.",
    },
    {
        "capability": "docs_workflow",
        "status": "supported",
        "substrate": "workflow_catalog doc-sync-audit: inventory → verify → report",
        "evidence": "GET /v1/workflows/catalog/doc-sync-audit",
        "notes": "Verifies documentation obligations (handoffs, ADRs, task docs) against a change.",
    },
    {
        "capability": "compliance_workflow",
        "status": "supported",
        "substrate": "workflow_catalog compliance-scan: secrets sweep → audit-chain verify → findings",
        "evidence": "GET /v1/workflows/catalog/compliance-scan",
        "notes": "DLP-pattern credential sweep + hash-chain integrity verdict; evidence pointers only, never copied secrets.",
    },
    {
        "capability": "data_analysis_workflow",
        "status": "supported",
        "substrate": "workflow_catalog dataset-profile: profile → quality → summarize",
        "evidence": "GET /v1/workflows/catalog/dataset-profile",
        "notes": "Schema/cardinality profiling with enumerated quality findings.",
    },
    {
        "capability": "support_workflow",
        "status": "supported",
        "substrate": "workflow_catalog incident-triage: collect → classify → respond",
        "evidence": "GET /v1/workflows/catalog/incident-triage",
        "notes": "Severity classification with an evidence-backed escalate-or-handle decision.",
    },
    {
        "capability": "business_ops_workflow",
        "status": "supported",
        "substrate": "workflow_catalog ops-review: collect-status → anomalies → brief",
        "evidence": "GET /v1/workflows/catalog/ops-review",
        "notes": "Rolls up real platform telemetry (runs, cost ledger, queues) into ranked anomalies.",
    },
    {
        "capability": "marketing_workflow",
        "status": "unsupported",
        "substrate": "none — no campaign/CRM/email substrate",
        "evidence": "workflow_catalog.UNIMPLEMENTED_DOMAINS",
        "notes": "Not shipped; WS-L forbids advertised hypotheticals.",
    },
    {
        "capability": "finance_workflow",
        "status": "unsupported",
        "substrate": "none — cost ledger is read-only telemetry, not a finance workflow",
        "evidence": "workflow_catalog.UNIMPLEMENTED_DOMAINS",
        "notes": "Not shipped; WS-L forbids advertised hypotheticals.",
    },
    {
        "capability": "measurable_scorecards",
        "status": "supported",
        "substrate": "workflow_catalog.score_run — keelway.workflow-scorecard/v1",
        "evidence": "GET /v1/workflows/dag/runs/{run_id}/scorecard",
        "notes": "Completion rate, per-node durations, task linkage, wall time — computed from committed run state.",
    },
    {
        "capability": "catalog_install",
        "status": "supported",
        "substrate": "catalog entries install via dag.put_definition into the same immutable registry",
        "evidence": "POST /v1/workflows/catalog/{id}/install",
        "notes": "Builtin and user-authored workflows share one definition format and execution path.",
    },
]


def workflows_spec() -> Dict[str, Any]:
    """Emit the workflows capability spec with honest supported counts."""
    counts = {"supported": 0, "partial": 0, "unsupported": 0}
    for cap in WORKFLOWS_CAPABILITIES:
        counts[cap["status"]] += 1
    return {
        "schema": WORKFLOWS_SPEC_SCHEMA,
        "workstream": "KEEL-COMP-001 WS-L",
        "summary": counts,
        "capabilities": WORKFLOWS_CAPABILITIES,
        "domain_coverage": {
            "implemented": sorted({c["capability"].rsplit("_", 1)[0] for c in WORKFLOWS_CAPABILITIES if c["status"] == "supported" and c["capability"].endswith("_workflow")}),
            "unimplemented": sorted(UNIMPLEMENTED_DOMAINS),
        },
    }
