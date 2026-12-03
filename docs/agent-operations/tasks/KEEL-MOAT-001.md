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
