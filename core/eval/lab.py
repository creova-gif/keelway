"""KEEL-COMP-001 WS-T — Evaluation laboratory.

A permanent benchmark framework over versioned, comparable workloads with
explicit quality attribution across five layers:

    model     — model quality/latency/cost (HybridBenchmarkRunner)
    harness   — external agent-adapter interface conformance
    platform  — Keelway subsystem correctness (GoldenEvalSuite)
    infra     — runtime durability & store health
    ui        — operator-surface quality (no workload yet — honestly unmeasured)

Each workload is a versioned ``LabWorkload``; every run persists one row per
workload plus a SHA-256-sealed receipt so runs are comparable over time
(``history()``). Honest failure reporting is structural: executor exceptions
become failed rows with the error preserved, and a layer with no registered
workloads reports ``unmeasured=True`` — never implied healthy.
"""

from __future__ import annotations

import asyncio
import concurrent.futures
from dataclasses import dataclass, field
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sqlite3
import threading
import time
from typing import Any, Callable, Dict, List, Optional
import uuid

from core.platform.vault import _resolve_sqlite_target

QUALITY_LAYERS = ("model", "harness", "platform", "infra", "ui")


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _run_coroutine_safely(coro: Any) -> Any:
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


@dataclass(frozen=True)
class LabOutcome:
    """What one workload execution produced."""

    score: float
    passed: bool
    evidence: str = ""
    metrics: Dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class LabWorkload:
    """A versioned, comparable unit of evaluation."""

    workload_id: str
    version: int
    layer: str
    title: str
    description: str
    executor: Callable[[], LabOutcome]

    def to_dict(self) -> Dict[str, Any]:
        return {
            "workload_id": self.workload_id,
            "version": self.version,
            "layer": self.layer,
            "title": self.title,
            "description": self.description,
        }


class EvalLab:
    """Runs registered workloads, persists attributed results, seals receipts."""

    def __init__(self, db_path: Optional[Path] = None) -> None:
        self._lock = threading.RLock()
        self._workloads: Dict[str, LabWorkload] = {}
        self._db_path, connect_target = _resolve_sqlite_target(db_path)
        self._conn = sqlite3.connect(connect_target, check_same_thread=False, timeout=30.0)
        self._conn.row_factory = sqlite3.Row
        with self._lock:
            self._conn.execute("PRAGMA journal_mode=WAL")
            self._conn.execute("PRAGMA synchronous=NORMAL")
            with self._conn:
                self._conn.executescript(
                    "CREATE TABLE IF NOT EXISTS eval_lab_results ("
                    "result_id TEXT PRIMARY KEY, run_id TEXT NOT NULL, "
                    "workload_id TEXT NOT NULL, workload_version INTEGER NOT NULL, "
                    "layer TEXT NOT NULL, score REAL NOT NULL, passed INTEGER NOT NULL, "
                    "evidence TEXT NOT NULL, metrics_json TEXT NOT NULL, "
                    "duration_ms REAL NOT NULL, created_at TEXT NOT NULL); "
                    "CREATE INDEX IF NOT EXISTS idx_eval_lab_run ON eval_lab_results(run_id); "
                    "CREATE INDEX IF NOT EXISTS idx_eval_lab_workload ON eval_lab_results(workload_id); "
                    "CREATE TABLE IF NOT EXISTS eval_lab_receipts ("
                    "run_id TEXT PRIMARY KEY, payload_json TEXT NOT NULL, "
                    "receipt_sha256 TEXT NOT NULL, created_at TEXT NOT NULL);"
                )

    @property
    def journal_mode(self) -> str:
        with self._lock:
            row = self._conn.execute("PRAGMA journal_mode").fetchone()
        return str(row[0]).lower() if row else "unknown"

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    # ------------------------------------------------------------------ #
    # Workload registry
    # ------------------------------------------------------------------ #

    def register(self, workload: LabWorkload) -> None:
        if workload.layer not in QUALITY_LAYERS:
            raise ValueError(f"Unknown quality layer '{workload.layer}'.")
        if not workload.workload_id.strip():
            raise ValueError("workload_id must be non-empty.")
        with self._lock:
            existing = self._workloads.get(workload.workload_id)
            if existing and workload.version <= existing.version:
                raise ValueError(
                    f"Workload '{workload.workload_id}' already registered at "
                    f"version {existing.version}; bump `version` to replace."
                )
            self._workloads[workload.workload_id] = workload

    def list_workloads(self) -> List[Dict[str, Any]]:
        with self._lock:
            items = sorted(self._workloads.values(), key=lambda w: (w.layer, w.workload_id))
        return [w.to_dict() for w in items]

    # ------------------------------------------------------------------ #
    # Execution
    # ------------------------------------------------------------------ #

    def run(
        self,
        *,
        layer: Optional[str] = None,
        workload_ids: Optional[List[str]] = None,
        run_by: str = "system",
    ) -> Dict[str, Any]:
        with self._lock:
            selected = list(self._workloads.values())
        if layer is not None:
            if layer not in QUALITY_LAYERS:
                raise ValueError(f"Unknown quality layer '{layer}'.")
            selected = [w for w in selected if w.layer == layer]
        if workload_ids is not None:
            wanted = {w.strip() for w in workload_ids}
            unknown = wanted - {w.workload_id for w in selected}
            if unknown:
                raise ValueError(f"Unknown workload ids: {sorted(unknown)}.")
            selected = [w for w in selected if w.workload_id in wanted]
        if not selected:
            raise ValueError("No workloads selected for this run.")

        run_id = f"lab-{uuid.uuid4().hex[:12]}"
        created_at = _utc_now()
        results: List[Dict[str, Any]] = []

        for workload in sorted(selected, key=lambda w: (w.layer, w.workload_id)):
            t0 = time.perf_counter()
            try:
                outcome = workload.executor()
                score = float(outcome.score)
                passed = bool(outcome.passed)
                evidence = outcome.evidence
                metrics = dict(outcome.metrics)
            except Exception as exc:
                score, passed = 0.0, False
                evidence = f"{type(exc).__name__}: {exc}"
                metrics = {}
            duration_ms = round((time.perf_counter() - t0) * 1000.0, 3)
            score = min(1.0, max(0.0, score))
            row = {
                "result_id": f"res-{uuid.uuid4().hex[:12]}",
                "run_id": run_id,
                "workload_id": workload.workload_id,
                "workload_version": workload.version,
                "layer": workload.layer,
                "score": round(score, 4),
                "passed": passed,
                "evidence": evidence,
                "metrics": metrics,
                "duration_ms": duration_ms,
                "created_at": created_at,
            }
            with self._lock, self._conn:
                self._conn.execute(
                    "INSERT INTO eval_lab_results (result_id, run_id, workload_id, "
                    "workload_version, layer, score, passed, evidence, metrics_json, "
                    "duration_ms, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        row["result_id"], run_id, workload.workload_id, workload.version,
                        workload.layer, row["score"], int(passed), evidence,
                        json.dumps(metrics, sort_keys=True), duration_ms, created_at,
                    ),
                )
            results.append(row)

        receipt_body = {
            "created_at": created_at,
            "run_by": run_by,
            "run_id": run_id,
            "verdicts": sorted(
                (r["workload_id"], r["workload_version"], r["passed"], r["score"])
                for r in results
            ),
        }
        receipt_sha256 = hashlib.sha256(
            json.dumps(receipt_body, sort_keys=True, separators=(",", ":")).encode("utf-8")
        ).hexdigest()
        with self._lock, self._conn:
            self._conn.execute(
                "INSERT INTO eval_lab_receipts (run_id, payload_json, receipt_sha256, "
                "created_at) VALUES (?,?,?,?)",
                (run_id, json.dumps(receipt_body, sort_keys=True), receipt_sha256, created_at),
            )

        return {
            "run_id": run_id,
            "run_by": run_by,
            "created_at": created_at,
            "results": results,
            "receipt_sha256": receipt_sha256,
            "summary": self._rollup(results),
        }

    # ------------------------------------------------------------------ #
    # Reporting
    # ------------------------------------------------------------------ #

    def _rollup(self, results: List[Dict[str, Any]]) -> Dict[str, Any]:
        per_layer: Dict[str, Dict[str, Any]] = {}
        for r in results:
            bucket = per_layer.setdefault(
                r["layer"], {"workloads": 0, "passed": 0, "failed": 0, "scores": []}
            )
            bucket["workloads"] += 1
            bucket["passed" if r["passed"] else "failed"] += 1
            bucket["scores"].append(r["score"])
        return {
            layer: {
                "workloads": b["workloads"],
                "passed": b["passed"],
                "failed": b["failed"],
                "pass_rate": round(b["passed"] / b["workloads"], 4),
                "mean_score": round(sum(b["scores"]) / len(b["scores"]), 4),
            }
            for layer, b in per_layer.items()
        }

    def history(self, workload_id: str, limit: int = 20) -> List[Dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM eval_lab_results WHERE workload_id=? "
                "ORDER BY rowid DESC LIMIT ?",
                (workload_id, max(1, min(int(limit), 200))),
            ).fetchall()
        return [
            {
                "result_id": r["result_id"], "run_id": r["run_id"],
                "workload_id": r["workload_id"], "workload_version": r["workload_version"],
                "layer": r["layer"], "score": r["score"], "passed": bool(r["passed"]),
                "evidence": r["evidence"], "metrics": json.loads(r["metrics_json"]),
                "duration_ms": r["duration_ms"], "created_at": r["created_at"],
            }
            for r in rows
        ]

    def scorecard(self) -> Dict[str, Any]:
        """Per-layer attribution rollup. Unmeasured layers are marked, not hidden."""
        with self._lock:
            workloads = list(self._workloads.values())
            rows = self._conn.execute(
                "SELECT layer, COUNT(*) AS runs, SUM(passed) AS passed, "
                "AVG(score) AS avg_score, MAX(created_at) AS latest "
                "FROM eval_lab_results GROUP BY layer"
            ).fetchall()
        ran = {r["layer"]: r for r in rows}
        layers: Dict[str, Any] = {}
        for layer in QUALITY_LAYERS:
            registered = [w for w in workloads if w.layer == layer]
            stat = ran.get(layer)
            layers[layer] = {
                "workloads_registered": len(registered),
                "runs": int(stat["runs"]) if stat else 0,
                "passed": int(stat["passed"] or 0) if stat else 0,
                "avg_score": round(float(stat["avg_score"]), 4) if stat else None,
                "latest_run": stat["latest"] if stat else None,
                "unmeasured": not registered,
            }
        return {"layers": layers, "schema": "keelway.eval-scorecard/v1"}


# ---------------------------------------------------------------------- #
# Built-in workloads — thin wrappers over committed eval substrate
# ---------------------------------------------------------------------- #


def _workload_platform_golden() -> LabOutcome:
    from core.eval.golden_suite import golden_eval_suite

    report = golden_eval_suite.run_suite(workspace_id="eval-lab", category="all")
    return LabOutcome(
        score=float(report["pass_rate"]),
        passed=report["failed_cases"] == 0,
        evidence=f"Golden suite {report['eval_run_id']}: "
        f"{report['passed_cases']}/{report['total_cases']} passed.",
        metrics={
            "eval_run_id": report["eval_run_id"],
            "passed_cases": report["passed_cases"],
            "failed_cases": report["failed_cases"],
            "total_cases": report["total_cases"],
        },
    )


def _workload_model_benchmark() -> LabOutcome:
    from core.eval.hybrid_benchmark import HybridBenchmarkRunner
    from core.models.registry import model_registry

    models = model_registry.list_models()
    if not models:
        return LabOutcome(score=0.0, passed=False, evidence="No active models registered.")
    model_id = models[0].id
    results = _run_coroutine_safely(
        HybridBenchmarkRunner().run_model_benchmark(model_id=model_id, mock_mode=True)
    )
    scored = [r.quality_score for r in results if r.success]
    failed = [r for r in results if not r.success]
    mean = sum(scored) / len(scored) if scored else 0.0
    return LabOutcome(
        score=mean,
        passed=not failed and mean > 0.0,
        evidence=f"Mock-mode benchmark of '{model_id}': "
        f"{len(scored)}/{len(results)} tasks scored, mean {mean:.2f}.",
        metrics={"model_id": model_id, "tasks": len(results), "failures": len(failed)},
    )


def _workload_harness_conformance() -> LabOutcome:
    from core.agents.external.hosts import EXTERNAL_AGENT_ADAPTERS

    required = ("capabilities", "detect", "build_launch", "parse_hook_payload")
    conformant, gaps = 0, []
    for agent_id, adapter in EXTERNAL_AGENT_ADAPTERS.items():
        missing = [name for name in required if not callable(getattr(adapter, name, None))]
        if missing:
            gaps.append(f"{agent_id}: missing {missing}")
        else:
            conformant += 1
    total = len(EXTERNAL_AGENT_ADAPTERS)
    score = conformant / total if total else 0.0
    return LabOutcome(
        score=score,
        passed=conformant == total and total > 0,
        evidence="; ".join(gaps) if gaps else f"{conformant}/{total} adapters conformant.",
        metrics={"adapters": total, "conformant": conformant, "gaps": gaps},
    )


def _workload_infra_durability(lab: "EvalLab") -> Callable[[], LabOutcome]:
    def _exec() -> LabOutcome:
        mode = lab.journal_mode
        with lab._lock, lab._conn:
            lab._conn.execute(
                "CREATE TABLE IF NOT EXISTS eval_lab_probe (k TEXT PRIMARY KEY, v TEXT)"
            )
            lab._conn.execute(
                "INSERT OR REPLACE INTO eval_lab_probe (k, v) VALUES ('probe','ok')"
            )
            v = lab._conn.execute(
                "SELECT v FROM eval_lab_probe WHERE k='probe'"
            ).fetchone()
        durable = mode == "wal" and v is not None and str(v["v"]) == "ok"
        return LabOutcome(
            score=1.0 if durable else 0.0,
            passed=durable,
            evidence=f"journal_mode={mode}, write+read roundtrip {'ok' if v else 'failed'}.",
            metrics={"journal_mode": mode},
        )

    return _exec


BUILTIN_WORKLOAD_TITLES = {
    "platform-golden-suite": ("Platform subsystem golden suite", "22-probe platform verification"),
    "model-benchmark-mock": ("Model benchmark (deterministic mock)", "7-dimension model quality probe"),
    "harness-interface-conformance": ("Harness adapter conformance", "Mandatory interface dimensions per registered adapter"),
    "infra-store-durability": ("Infra store durability", "WAL journal mode + write/read roundtrip"),
}


def register_builtin_workloads(lab: EvalLab) -> None:
    """Seed the built-in workload set onto a lab instance."""
    lab.register(LabWorkload(
        workload_id="platform-golden-suite", version=1, layer="platform",
        title=BUILTIN_WORKLOAD_TITLES["platform-golden-suite"][0],
        description=BUILTIN_WORKLOAD_TITLES["platform-golden-suite"][1],
        executor=_workload_platform_golden,
    ))
    lab.register(LabWorkload(
        workload_id="model-benchmark-mock", version=1, layer="model",
        title=BUILTIN_WORKLOAD_TITLES["model-benchmark-mock"][0],
        description=BUILTIN_WORKLOAD_TITLES["model-benchmark-mock"][1],
        executor=_workload_model_benchmark,
    ))
    lab.register(LabWorkload(
        workload_id="harness-interface-conformance", version=1, layer="harness",
        title=BUILTIN_WORKLOAD_TITLES["harness-interface-conformance"][0],
        description=BUILTIN_WORKLOAD_TITLES["harness-interface-conformance"][1],
        executor=_workload_harness_conformance,
    ))
    lab.register(LabWorkload(
        workload_id="infra-store-durability", version=1, layer="infra",
        title=BUILTIN_WORKLOAD_TITLES["infra-store-durability"][0],
        description=BUILTIN_WORKLOAD_TITLES["infra-store-durability"][1],
        executor=_workload_infra_durability(lab),
    ))


eval_lab = EvalLab()
register_builtin_workloads(eval_lab)
