# Keelway Product Reset — Research Workspace

Program source: KEELWAY_PRODUCT_RESET_AND_AGENTIC_INFRASTRUCTURE_MASTER_PROMPT.md (user-supplied; deleted from ~/Downloads — structure preserved in conversation history)
Branch: `research/product-reset` (local only) · Gate 0: `9d06e4cc` · Phase A/B research + Phase D scoring + decision memo: this commit

## Deliverable index (18/18 present)

| # | File | Status |
|---|------|--------|
| 1 | `00_EXECUTIVE_DECISION_MEMO.md` | **APPROVED** — wedge G (execution-assurance evidence layer) approved by founder 2026-12-20 |
| 2 | `01_CURRENT_PRODUCT_AND_REPO_AUDIT.md` | Complete — verified baseline (0 demand / real eng / drift) |
| 3 | `02_CUSTOMER_PROBLEM_AND_MARKET_EVIDENCE.md` | Evidence-complete — category-level; 0 WTP |
| 4 | `03_COMPETITOR_BENCHMARK.md` | Complete — 14 competitors; lanes crowded; evidence niche open |
| 5 | `04_AGENTIC_INFRASTRUCTURE_OPPORTUNITIES.md` | Scored — G "execution assurance" leads (75/100, hypothesis) |
| 6 | `05_CUSTOMER_DISCOVERY_AND_PILOT_KIT.md` | Evidence-informed — founder runs interviews |
| 7 | `06_PRODUCT_REQUIREMENTS_AND_NON_GOALS.md` | Blocked on gate — conditional MVP draft |
| 8 | `07_UX_AUDIT_AND_NEW_EXPERIENCE.md` | Partial — audit done, design blocked |
| 9 | `08_UNIFIED_DEVELOPER_TOOL_ECOSYSTEM.md` | Audit-complete — surface dispositions proposed |
| 10 | `09_TECHNICAL_ARCHITECTURE_AND_MIGRATION.md` | **ACTIVE** — as-built v0 documented (`keelway_evidence` on `feat/keelway-verify`) |
| 11 | `10_SECURITY_TRUST_AND_RELIABILITY.md` | Audit-based — assets + 8 verified defects + threat sketch |
| 12 | `11_OPEN_CORE_AND_COMMERCIALIZATION.md` | Analysis — PROPOSED: MIT + /ee (Langfuse model) |
| 13 | `12_GO_TO_MARKET_AND_DEVELOPER_ADOPTION.md` | Blocked — channel hypotheses only |
| 14 | `13_90_DAY_FOUNDER_EXECUTION_PLAN.md` | Blocked — skeleton w/ kill gates |
| 15 | `14_ENGINEERING_IMPLEMENTATION_BACKLOG.md` | **ACTIVE** — tranche 1 landed (`keelway_evidence` + CLI, 55 tests); tranche 2 queued |
| 16 | `15_RESEARCH_AND_DEFENSIBILITY_AGENDA.md` | Draft — open questions, moat analysis, 4 experiments |
| 17 | `16_MASTER_IMPLEMENTATION_HANDOFF.md` | **ACTIVATED** — wedge G approved; checklist tracked |
| 18 | `evidence/` | capabilities, claims (28), competitors (14), decision-matrix (7), license-ledger, sources (16 cmds + 18 web + spike run) |
| 19 | `spike/` | **DONE** — shipability spike FEASIBLE + E4 real-transcript probe PASS (`NOTES.md`, `keelway_verify_spike.py`, `e4_integration_probe.py`, `transcript_ingest.py`; results in `evidence/spike-*.json`) |

## Decision gate — RESOLVED
Wedge G approved 2026-12-20. First product slice exists: `keelway_evidence` package + `keelway-verify` CLI on `feat/keelway-verify` (worktree `verify-wedge`, commit f6d9c7ad) — extract→sign→verify→inspect proven on a real codex rollout; 55 tests green.

## Founder-owned pending
- E1 interviews (skipped pre-decision; still recommended in parallel — kit in `05`)
- E3 landing-page smoke test (founder: copy + ~$ ads)
- kora-sable.vercel.app 402 (billing/deployment)
- License boundary choice (options in `11`) — extraction currently under existing Apache-2.0
- `claude auth login` (CC transcript adapter leg + outside-voice coverage)
- Push/release approval — everything local only
