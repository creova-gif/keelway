# KEEL-MOAT-001 / M0 — Sovereignty Audit & Capability Gap Matrix

**Date**: 2026-12-02 · **Agent**: Devin · **Branch**: `docs/sovereign-moat`
**Method**: static audit of `core/` against the 8 moat capabilities in
`docs/agent-operations/tasks/KEEL-MOAT-001.md`. Statuses verified against real
modules, not docs. No runtime claims without a cited file.

## Verdict

Keelway is much closer to "sovereign agent infrastructure" than "agent
management app" — the substrate for ~6 of 8 capabilities already exists in
`core/security`, `core/orchestration`, `core/models`, `core/platform`,
`core/eval`. The genuine gaps are: **emergency shutdown/kill-switch**,
**outcome-learning routing** (routing is deterministic policy, not learned),
**deterministic replay completeness** (tapes exist; full time-travel
re-execution is partial), and **eval-suite coverage** of the six mandated
dimensions.

## Capability matrix

| # | Capability | Status | Evidence | Gap |
|---|-----------|--------|----------|-----|
| 1 | Local-first execution runtime | **PARTIAL→strong** | `core/agents/sandbox.py` (seatbelt/bubblewrap, scrubbed env, no net, fail-closed when no backend); `core/runner/environments.py`; `core/orchestration/flight_recorder.py` (byte-for-byte tapes); `core/platform/flight_tape.py` (OTel GenAI persistence, SQLite WAL); `core/platform/persistence.py` + `execution_stream.py` checkpointing; `core/orchestration/self_healing.py` (isolated-worktree repair loops) | Checkpoint→resume across process death unverified; deterministic *replay* (re-execute from tape) exists in `receipt_verifier`/`flight_recorder` but end-to-end re-execution fidelity unproven; resource governance (CPU/mem quotas) absent — sandbox caps output/time, not memory |
| 2 | Execution intelligence engine | **PARTIAL** | `core/security/telemetry.py` (OTel `gen_ai.*`, privacy-safe, prompt-scrubbed unless opted in); `core/models/cost_ledger.py` (append-only economics, p50/p90/p95/p99); `core/platform/flight_tape.py` (trace→eval-dataset promotion); `core/platform/shadow_distillation.py` | No closed learning loop: telemetry is captured but nothing yet *learns* routing/policy from success-vs-failure outcomes. Shadow distillation is adjacent but unverified as an outcome learner |
| 3 | Reliability eval suite | **PARTIAL** | `core/eval/golden_suite.py` — 16 deterministic zero-egress probes across workspace/governance/redteam/routing-pricing, signed SHA-256 receipts; `core/eval/hybrid_benchmark.py` — 7 dims incl. tool-calling, injection resistance, cost/latency/reliability; `core/eval/evidence_room.py`, `mirofish_swarm.py` | Mandated six dimensions (completion, tool failures, security, recovery, resource consumption, reproducibility) only partially covered — no dedicated tool-failure/recovery/resource-consumption suite; no published benchmark vs competitors |
| 4 | Portable agent specs | **STRONG PARTIAL** | `core/agents/spec.py` + `manifest.py`; `core/kstack/` (SKILL.md typed skills, `SkillContract`/`SkillDefinition`, permission tiers, provenance); `core/plugins/manifest.py` (permission envelopes: read/write paths, network none/loopback/full, commands); `core/kflow/` workflow models | Version-controlled workflow *distribution* format exists (`keelway.package/v1` in marketplace) but cross-install portability story (export/import bundle round-trip) needs verification — `core/security/bundle_exporter.py` exists, round-trip untested end-to-end |
| 5 | Secure agent & skill ecosystem | **STRONG PARTIAL** | `core/platform/signing.py` (Ed25519, RFC 8032/8410 fallback); `core/platform/marketplace.py` (pre-publication validator: prompt-injection, exfil hooks, permission scope, hardcoded secrets); `core/security/sbom.py`; `core/cli_supply_chain.py`; `core/security/record_export.py` | Signing exists for manifests; package *signature verification on install* path and compatibility-testing gate need verification in `core/plugins/manager.py` + marketplace install flow |
| 6 | Intelligent routing | **PARTIAL** | `core/models/gateway.py` — `explain_route()` (local-first $0 default, cheapest-in-budget cloud, `max_cost_usd` cap, `privacy_level=="private"` → zero cloud egress), `resolve_provider_order`, automated failover, cost ledger integration; `core/models/registry.py` capability metadata | Routing is **deterministic policy**, not outcome-learned: no routing decision records feeding back from task success/failure (capability #2 dependency). Latency-aware routing unverified |
| 7 | Organizational execution memory | **PARTIAL** | `core/storage/memory.py` (hybrid semantic+lexical RAG, SQLite); `core/kbrain/` store/models; `core/orchestration/session_shares.py`; `core/platform/persistence.py` | "Compounds without compromising sovereignty" = local-only by construction (SQLite WAL), but no explicit org-scoped memory tier, no export/deletion sovereignty controls verified, no compounding-quality metric |
| 8 | Enterprise governance | **PARTIAL — one hard gap** | `core/security/rbac.py`, `tenant_governance.py`, `governance_store.py`, `approval_rules.py` (P-10 gate), `auth.py`, `airgap.py` + `airgap_auditor.py`, `merkle_audit.py` (inclusion proofs), `receipt_verifier.py`, `core/platform/enterprise_identity_siem.py` | **Emergency shutdown / kill-switch: ABSENT** — no `emergency`/`kill switch`/`panic` primitive found anywhere in `core/`. Agent identity exists (manifests) but no org-level revoke-all-execution control. This is the single hardest gap |

## Cross-cutting observations

- **Distribution**: desktop sidecar + DMG landed (PR #409); CLI (`cli.py`,
  `core/cli_*.py` ~20 modules); web console + studio; MCP gateway
  (`core/orchestration/mcp.py`, `mcp_client.py`, `platform/mcp_registry.py`).
  Coherence across surfaces is a V3-001 concern, not blocking here.
- **Honesty invariant holds in code**: cost ledger labels local inference
  "no billed external API tokens"; simulated paths labeled (V3 P0 audit).
- **Determinism is a stated design goal** in flight recorder, receipt
  verifier, golden suite — the culture supports the moat thesis.

## Recommended M1–M6 priorities (revised by audit)

1. **M1a — Emergency shutdown primitive** (highest leverage, smallest diff):
   global halt flag in governance store + enforcement at agent-loop/tool-dispatch
   boundary + audited `emergency_stop` Merkle event. Closes capability #8 gap.
2. **M1b — Resource governance**: memory/CPU caps in `core/agents/sandbox.py`
   backends (rlimits / seatbelt extensions).
3. **M2 — Outcome-learning telemetry loop**: persist routing decisions +
   task outcomes (already partially in flight tapes + cost ledger) into a
   local routing-policy store; start with cost/latency outcome stats before
   any ML.
4. **M3 — Eval suite expansion**: add tool-failure, recovery, and
   resource-consumption probe categories to `golden_suite.py`.
5. **M4 — Replay fidelity proof**: deterministic replay test — execute a
   recorded tape twice, assert identical receipts (receipt_verifier already
   computes digests; needs the re-execution harness).
6. **M5 — Portable bundle round-trip test**: export→import→verify signature
   for `keelway.package/v1`.
7. **M6 — Research agenda** doc once M1–M5 land with numbers.

## Risks

- Seatbelt is deprecated by Apple (noted in sandbox.py docstring) — Linux
  bubblewrap is the stronger backend; Windows has none → fail-closed already
  correct, but coverage matrix should be published honestly.
- Learning-loop telemetry must stay opt-in/local (invariant); design before
  building.
