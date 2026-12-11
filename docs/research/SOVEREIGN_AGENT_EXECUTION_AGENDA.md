# Sovereign Agent Execution — Research Agenda

> **Status**: agenda published alongside verified implementation evidence
> (KEEL-MOAT-001 M0–M5). Claims below cite shipped, tested mechanisms — not
> aspirations. Sections marked *hypothesis* are open research questions.

## 1. Thesis

Agent infrastructure moats are won on **verifiable execution**, not model
quality or interface polish. A platform that can prove what its agents did —
cryptographically, replayably, under declared resource and policy bounds —
has a defensible position that survives model commoditization. Keelway's
claim: sovereign, local-first agent execution with receipts.

## 2. Verified substrate (evidence, not claims)

Each item below is implemented and covered by the 22-probe signed-receipt
golden eval suite (`core/eval/golden_suite.py`) and/or dedicated tests.

| Capability | Mechanism | Evidence |
|---|---|---|
| Emergency shutdown | Global kill-switch persisted in governance-store meta, audited on hash-chained log, enforced fail-closed at request evaluation and both agent-loop tool-dispatch paths | M1a, PR #418; probe `rr-recovery-emergency-stop` |
| Resource governance | POSIX rlimits (CPU/FSIZE/NPROC always; AS on Linux — macOS honestly reported unenforced) + Docker cgroup flags | M1b, PR #419; probe `rr-resource-limits` |
| Outcome-informed routing | Local-only opt-in telemetry demotes providers with ≥5 attempts & <50% success per task class; never overrides explicit model/preferred provider/privacy path | M2, PR #420 |
| Reliability eval suite | 22 deterministic zero-egress probes across workspace/governance/security/routing/runtime-resilience | M3–M5, PRs #422/#423/#425 |
| Deterministic replay | Sealed flight tapes re-execute workspace-state tool calls byte-identically in a fresh root; tampered tapes refused | M4, PR #423; `core/orchestration/tape_replay.py`; probe `rr-replay-determinism` |
| Portable agent specs | `keelway.agent-bundle/v1` Ed25519-signed export/import with fail-closed verification chain | M5, PR #425; `core/agents/spec_bundle.py`; probe `rr-bundle-roundtrip` |
| Execution sandbox | Seatbelt/bubblewrap confinement; honest exit-code propagation (0/3/127) | Pre-existing; probe `rr-tool-failure-honest` |
| Audit integrity | SHA-256 hash-chained governance WAL; tamper detection verified | Pre-existing; probe `gov-wal-tamper-detect` |

## 3. Research questions (open)

1. **Replay scope**: tool-level replay is proven for workspace-state tools.
   *Hypothesis*: extending replayability to sandboxed `run_command` requires
   environment fingerprinting (OS, tool versions, fs state) — measure how
   often real tapes are fully replayable vs partially.
2. **Learned routing convergence**: outcome telemetry currently demotes
   failing providers. *Hypothesis*: with enough local telemetry, per-task-class
   cost/latency/success Pareto fronts beat static local-first policy on
   cost-per-successful-task — needs the benchmark lab (KEEL-COMP-001 WS-T).
3. **Bundle ecosystem network effects**: signed portable specs + marketplace
   validator may enable a skill/agent package economy. *Hypothesis*: template
   reuse measurably reduces cost-per-successful-task on repeated workflow
   classes.
4. **Governance portability**: policies are currently workspace-local.
   *Hypothesis*: org-scoped signed policy bundles (extending M5's format)
   enable enterprise governance without cloud dependence.
5. **Cross-harness orchestration**: provider-neutral harness adapters
   (KEEL-COMP-001 WS-B) — which third-party harnesses can be integrated
   lawfully and with what fidelity?

## 4. Benchmark methodology (commitment)

- Comparable workloads across Keelway native harness vs supported third-party
  harnesses where lawful; identical tasks, model configs, budgets.
- Separate attribution: model quality / harness quality / orchestration /
  infrastructure / UX — never conflated.
- Metrics: task success rate, cost per successful task, time-to-first-success,
  human interventions, recovery rate, tool-failure rate, token usage,
  security violations, resource utilization.
- Publish methodology + failures. No cherry-picking, no unequal-condition
  superiority claims.

## 5. Publication plan

1. **Now**: this agenda + `docs/audits/MOAT_M0_SOVEREIGNTY_AUDIT.md` +
   golden-suite evidence → internal research record.
2. **After benchmark lab (WS-T)**: methodology paper / engineering blog on
   verifiable agent execution — receipts, replay, resource governance.
3. **After cross-harness results**: comparative study with honest gaps.
4. All public claims gated on reproducible evidence per AGENTS.md §2.

## 6. Explicit non-claims

- No claim of air-gapping, compliance certification, or hardware attestation
  (none implemented).
- No claim of superiority over AgentRun/Cursor/Conductor/Factory/Devin/Codex —
  competitive gaps are documented, not asserted away (KEEL-COMP-001 §10).
- "Deterministic replay" covers recorded workspace-state tool calls; model
  inference is not bit-reproducible and is not claimed to be.
