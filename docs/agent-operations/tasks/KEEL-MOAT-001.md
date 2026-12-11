# KEEL-MOAT-001 — Sovereign Agent Infrastructure Moat Engineering

**Status**: IN_PROGRESS · **Branch**: `docs/sovereign-moat` (program doc) · **Agent**: Devin · **Date**: 2026-12-02
**Relationship to KEEL-V3-001**: complementary. V3-001 governs the *experience*
overhaul (P0→P3, Paper reference board, design system). This program governs the
*infrastructure moat* — execution runtime, reliability intelligence, ecosystem,
governance. V3 surface work must tag capabilities honestly against what this
program actually ships.

## Thesis (owner directive, 2026-12-02)

Transform Keelway from an agent management application into a defensible
**sovereign agent infrastructure platform**. The moat must be execution
infrastructure, reliability intelligence, and ecosystem — not the interface or
the ability to call an LLM.

## Scope of audit

Entire repository + local runtime + desktop app + CLI + web platform + MCP
gateway + agent orchestration + security boundaries + distribution + existing
Paper designs. Benchmark against: **Devin, Factory, Antigravity, Cursor,
OpenHands, LangGraph**, and other relevant agent-infrastructure platforms.

## Defensible capabilities to develop

1. **Model-independent, local-first agent execution runtime** — secure
   isolation, resource governance, checkpointing, recovery, deterministic
   replay where feasible.
2. **Execution intelligence engine** — learns from successful and failed
   workflows using authorized local telemetry only.
3. **Proprietary agent reliability evaluation suite** — task completion, tool
   failures, security, recovery, resource consumption, reproducibility.
4. **Portable agent specifications** — reusable skills, organizational
   policies, version-controlled workflow definitions.
5. **Secure agent & skill ecosystem** — signed packages, provenance
   verification, compatibility testing, permission controls.
6. **Intelligent routing** across local models, cloud models, tools, and
   execution environments based on cost, latency, privacy, and successful
   outcomes.
7. **Organizational execution memory** — compounds over time without
   compromising customer sovereignty.
8. **Enterprise governance** — agent identity, secrets, permissions, human
   approvals, auditability, emergency shutdown.

## Counter-positioning

Local ownership, transparent infrastructure costs, optional enterprise
management — explicitly **not** mandatory cloud dependence.

## Benchmarks to establish

Cost per successful task, completion rates, recovery rates, onboarding time,
resource consumption, privacy guarantees.

## Invariants (from AGENTS.md §6, restated as moat constraints)

- Privacy fail-closed: `private`/`air_gap` payloads route local-only;
  `AirGapViolationError` on attempted cloud egress.
- Merkle hash-chained audit tape — append-only, tamper-evident.
- Three-tier autonomy gate with cryptographic human-approval nonce for
  Tier-3 actions.
- Epistemic honesty: simulated/test-mode behavior labeled; no fabricated
  metrics anywhere in product or research outputs.
- Sandbox isolation for agent shell execution (Seatbelt/bubblewrap).

## Execution order (proposed)

- **M0 — Sovereignty audit**: map existing runtime/orchestration/tape/
  governance code against the 8 capabilities; produce gap matrix
  (`docs/audits/`). Identify what already exists (Merkle tape, sandbox,
  approval relay, cost ledger, hybrid model registry) vs. what's missing.
- **M1 — Runtime hardening**: checkpointing/recovery + deterministic replay
  feasibility study; resource governance.
- **M2 — Reliability eval suite**: task completion/tool-failure/security/
  recovery/resource/reproducibility harness on the real `/v1/*` surface.
- **M3 — Portable specs + signed ecosystem**: package format, signing,
  provenance, permission manifest.
- **M4 — Routing + execution memory**: cost/latency/privacy-aware router;
  local-only telemetry compounding.
- **M5 — Enterprise governance pack**: identity, secrets, approvals,
  auditability, emergency shutdown.
- **M6 — Publishable research agenda**: technical write-up of sovereign
  agent execution benchmarked against the competitor set.

## Rules

- No capability claimed IMPLEMENTED until verified against real code + tests
  (AGENTS.md §2 — repository is persistent memory).
- Local-first is architectural, not a feature flag: nothing in this program
  may introduce mandatory cloud dependence.
- Telemetry for the intelligence engine is opt-in and local-only by default.

## Progress log

### 2026-12-02 — M0 sovereignty audit (COMPLETE)

`docs/audits/MOAT_M0_SOVEREIGNTY_AUDIT.md` (branch `docs/sovereign-moat`,
PR #416). ~6/8 capabilities already have real substrate: seatbelt/bubblewrap
sandbox, byte-for-byte flight recorder, Ed25519 manifest signing, marketplace
pre-publish validator, explainable cost+privacy routing, hybrid memory,
16-probe golden eval suite. Hard gaps: emergency shutdown absent, routing
deterministic not learned, replay determinism unproven, eval suite missing
tool-failure/recovery/resource/reproducibility probes. Revised order:
M1a emergency-stop → M1b resource governance → M2 outcome telemetry →
M3 eval expansion → M4 replay proof → M5 bundle round-trip → M6 research.

### 2026-12-02 — M1a emergency stop (SHIPPED, PR #418)

Branch `feat/moat-m1a-emergency-stop`, commit `1f62437`. Global kill-switch:
`TenantGovernanceEngine.engage/release_emergency_stop` persisted in
governance-store meta (survives restart), idempotent, audited on the
SHA-256 hash-chained governance log as `system` tenant events (engage=deny,
release=allow). `evaluate_request`/`enforce_request` fail closed HTTP 503
for all tenants while engaged; `AutonomousAgentLoop` denies tool dispatch on
both direct and pre-approved paths. API: `GET/POST
/v1/governance/emergency-stop{,/engage,/release}`, actor from authenticated
Principal, reason DLP-redacted. +9 tests; 42 adjacent green.

### 2026-12-02 — M1b resource governance (SHIPPED)

Branch `feat/moat-m1b-resource-governance`, commit `24147a4` (stacked on
`feat/moat-m1a-emergency-stop`). `core/agents/sandbox.py`: POSIX rlimits
(RLIMIT_CPU/FSIZE/NPROC always when configured; RLIMIT_AS only on Linux —
macOS accepts but does not enforce it, verified empirically) applied via
`preexec_fn` in the sandboxed child. Config: constructor args >
`KEELWAY_SANDBOX_MAX_*` env vars; memory defaults 2048 MB, rest opt-in,
0/negative disables. `resource_limits_report()` reports enforcement honestly
per platform. `core/runner/environments.py`: DockerRunnerBackend emits
`--memory`/`--cpus`/`--pids-limit` cgroup flags on create/restore;
`KEELWAY_RUNNER_ENV_*` env fallback, memory defaults 2048m. +11 tests
(57 total across sandbox+runner suites green).

### 2026-12-02 — M2 outcome telemetry → learned routing (SHIPPED)

Branch `feat/moat-m2-outcome-telemetry`, commit `888627b` (stacked on M1b).
`core/models/outcome_telemetry.py`: local-only opt-in outcome store —
per-attempt provider/model/task-class success, latency, cost, error class;
JSONL persistence via `KEELWAY_OUTCOME_TELEMETRY_PATH`; task classes from
structured request metadata only (no content/PII). `core/models/gateway.py`:
records success+failure outcomes on `complete`/`chat_complete` when enabled
(`KEELWAY_OUTCOME_TELEMETRY=1`, off by default → static routing unchanged);
`explain_route` demotes providers with ≥5 attempts and <50% observed success
in a task class behind healthy candidates and annotates `routing_reason` with
observed stats. Explicit model/provider preference and the private zero-egress
path are never overridden. `GET /v1/models/outcomes` reports enabled state +
per-provider stats honestly. +11 tests; 45 adjacent green. Known flake:
`test_responses_default_model_local_first_fallback` fails on hosts with a
live Ollama+models (real generate exceeds the adapter's 120s timeout) —
pre-existing environmental issue, unrelated to telemetry (disabled by default).

### 2026-12-02 — M3 eval expansion (SHIPPED)

Branch `feat/moat-m3-eval-expansion` (stacked on M2). `core/eval/golden_suite.py`
grew from 16 → 20 probes with a new `runtime_resilience` category covering the
M0 audit's missing dimensions: `rr-tool-failure-honest` (sandbox propagates
exit codes/127, no fabricated success), `rr-resource-limits` (RLIMIT_FSIZE kills
overwrites; honest per-platform report), `rr-recovery-emergency-stop`
(emergency-stop state + hash-chained audit survive engine restart),
`rr-reproducibility-deterministic` (audit hash/settlement/AST byte-identical on
repeat). All deterministic, zero-egress, signed-receipt persisted. Test
expectations updated (20 cases, per-category 4, honest duration bound — the
pre-existing `rt-mirofish-calibrated` swarm sim takes ~50s on this host).
`tests/test_phase7_mcp_and_golden_evals.py` 5/5 pass (~146s); 11 adjacent
eval tests green.

### 2026-12-02 — M4 replay proof (SHIPPED)

Branch `feat/moat-m4-replay-proof` (stacked on M3). New
`core/orchestration/tape_replay.py`: `replay_tape`/`areplay_tape` verify a
sealed tape's SHA-256 integrity (fail-closed — tampered tapes are never
replayed), then re-execute recorded `tool:<name>` events against a fresh
`WorkspaceFilesystem` and compare normalized results to the recording.
Replayable set is explicit (`read_file`, `write_file`, `edit_file`,
`list_dir` — pure functions of workspace state); `run_command`,
`search_codebase`, and model events report `skipped_not_replayable` honestly.
Volatile fields (mtimes, absolute paths, root binding, durations) are
normalized before comparison; replay materializes real workspace state.
Golden suite grew 20 → 21 probes: `rr-replay-determinism` records a real
autonomous agent-loop tape (write/edit/read/list), replays it into a fresh
root asserting 4/4 byte-identical matches + materialized file content, and
proves a tampered tape is refused. `runtime_resilience` now has 5 probes.
Tests: 3 new tape-replay tests + 5/5 phase-7 golden suite (237s) + 8 phase-16
CLI tests green.

### 2026-12-02 — M5 portable agent-spec bundle round-trip (SHIPPED)

Branch `feat/moat-m5-spec-bundle` (stacked on M4). New
`core/agents/spec_bundle.py` implementing `keelway.agent-bundle/v1`: export
packages a validated `keelway.agent/v1` manifest + payload files into a
deterministic tar.gz whose `bundle_manifest.json` carries an Ed25519
signature — a portable provenance anchor verifiable on any machine trusting
the publisher key (the manifest's workspace-local HMAC signature remains an
origin-scoped attestation, not the portability mechanism). Import is
fail-closed in order: tar-slip scan → bundle manifest schema → Ed25519
verify → agent-spec SHA-256 → per-file digests → full `keelway.agent/v1`
re-validation → only then payload files are written. Golden suite 21 → 22
probes: `rr-bundle-roundtrip` exports a signed bundle, imports it into a
simulated remote root, asserts `VERIFIED_ED25519` + materialized files.
Tests: 5 new spec-bundle tests (round-trip, untrusted signer, tampered
payload, invalid manifest, traversal) + runtime_resilience 6/6.

### 2026-12-02 — M6 research agenda (SHIPPED — PROGRAM COMPLETE)

`docs/research/SOVEREIGN_AGENT_EXECUTION_AGENDA.md`: publishable agenda
grounded in verified evidence — thesis (moats won on verifiable execution),
substrate table citing M0–M5 mechanisms + eval probes, 5 open research
questions (replay scope, routing convergence, bundle network effects,
policy portability, cross-harness), benchmark methodology commitment,
phased publication plan, and explicit non-claims. All 8 moat capabilities
now have shipped, tested substrate or an honest documented gap.

### PROGRAM STATUS: M0–M6 COMPLETE
