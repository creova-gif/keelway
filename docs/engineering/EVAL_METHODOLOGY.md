# Keelway Evaluation Methodology (WS-T)

> Permanent benchmark framework — how Keelway attributes, scores, and reports
> quality. This document is the published methodology referenced by
> `keelway.eval-spec/v1` (`GET /v1/platform/eval/spec`).

## 1. Layer attribution

Every eval result is attributed to exactly one quality layer:

| Layer | What it measures | Backing substrate |
|-------|------------------|-------------------|
| `model` | Model quality, latency, cost per benchmark dimension | `HybridBenchmarkRunner` (7 dimensions, deterministic mock mode for CI) |
| `harness` | External agent-adapter interface conformance | `EXTERNAL_AGENT_ADAPTERS` mandatory-method probe |
| `platform` | Keelway subsystem correctness | `GoldenEvalSuite` — 22 probes over storage, RBAC, P-10, vault, DLP, sandbox |
| `infra` | Runtime durability & store health | WAL journal-mode + write/read roundtrip probe |
| `ui` | Operator-surface quality | **Unmeasured** — no committed workload; the scorecard reports `unmeasured=True` rather than implying health |

## 2. Workloads

- A **workload** (`LabWorkload`) is the smallest comparable unit: `workload_id`
  + `version` + `layer` + `executor`.
- Re-registering a `workload_id` requires a **version bump** — results stay
  comparable because history is keyed by `(workload_id, version)` pairs, never
  silently redefined.
- `EvalLab.history(workload_id)` returns cross-run results for regression and
  trend analysis.

## 3. Scoring & verdicts

- Each run yields `score ∈ [0,1]` and `passed: bool` per workload, plus freeform
  `evidence` and structured `metrics`.
- A run emits a **SHA-256-sealed receipt** (canonical JSON of all verdicts)
  persisted alongside results — the same convention as `GoldenEvalSuite`.
- Layer rollups report `workloads / passed / failed / pass_rate / mean_score`.

## 4. Honest failure reporting (structural, not aspirational)

- Executor exceptions become **failed rows with the error preserved** — a
  crashing workload scores 0 and reports its exception type + message.
- A layer with no registered workloads is `unmeasured=True` in the scorecard —
  never excluded, never implied healthy.
- Running a layer or workload set that selects nothing raises `400`, not a
  vacuous pass.
- Mock-mode benchmarks are labeled mock in evidence; they exercise scoring
  infrastructure deterministically and are not claimed as live-model results.

## 5. Surfaces

- `POST /v1/platform/evals/lab/run` — run all workloads, one layer, or a named set.
- `GET /v1/platform/evals/lab/workloads` — registered workload inventory.
- `GET /v1/platform/evals/lab/scorecard` — per-layer attribution rollup.
- `GET /v1/platform/evals/lab/history?workload_id=` — comparable run history.
- `GET /v1/platform/eval/spec` — this methodology's capability scorecard.

## 6. Known limits

- `ui` attribution is unmeasured until a committed UI workload exists
  (a11y probe, visual regression, or interaction eval).
- `harness` measures interface conformance, not live task success rates.
- `infra` covers durability only; no latency/CPU/memory benchmarks yet.
