# Keelway Product Reset — Research Workspace

Program source: KEELWAY_PRODUCT_RESET_AND_AGENTIC_INFRASTRUCTURE_MASTER_PROMPT.md (user-supplied; deleted from ~/Downloads — structure preserved in conversation history)
Branch: `research/product-reset` (local only) · Gate 0: `9d06e4cc` · Phase A/B research + Phase D scoring + decision memo: this commit

## Deliverable index (18/18 present)

| # | File | Status |
|---|------|--------|
| 1 | `00_EXECUTIVE_DECISION_MEMO.md` | **PROPOSED** — 10 questions answered; positioning + next founder decision; awaits gate approval |
| 2 | `01_CURRENT_PRODUCT_AND_REPO_AUDIT.md` | Complete — verified baseline (0 demand / real eng / drift) |
| 3 | `02_CUSTOMER_PROBLEM_AND_MARKET_EVIDENCE.md` | Evidence-complete — category-level; 0 WTP |
| 4 | `03_COMPETITOR_BENCHMARK.md` | Complete — 14 competitors; lanes crowded; evidence niche open |
| 5 | `04_AGENTIC_INFRASTRUCTURE_OPPORTUNITIES.md` | Scored — G "execution assurance" leads (75/100, hypothesis) |
| 6 | `05_CUSTOMER_DISCOVERY_AND_PILOT_KIT.md` | Evidence-informed — founder runs interviews |
| 7 | `06_PRODUCT_REQUIREMENTS_AND_NON_GOALS.md` | Blocked on gate — conditional MVP draft |
| 8 | `07_UX_AUDIT_AND_NEW_EXPERIENCE.md` | Partial — audit done, design blocked |
| 9 | `08_UNIFIED_DEVELOPER_TOOL_ECOSYSTEM.md` | Audit-complete — surface dispositions proposed |
| 10 | `09_TECHNICAL_ARCHITECTURE_AND_MIGRATION.md` | Blocked — invariants + conditional target |
| 11 | `10_SECURITY_TRUST_AND_RELIABILITY.md` | Audit-based — assets + 8 verified defects + threat sketch |
| 12 | `11_OPEN_CORE_AND_COMMERCIALIZATION.md` | Analysis — PROPOSED: MIT + /ee (Langfuse model) |
| 13 | `12_GO_TO_MARKET_AND_DEVELOPER_ADOPTION.md` | Blocked — channel hypotheses only |
| 14 | `13_90_DAY_FOUNDER_EXECUTION_PLAN.md` | Blocked — skeleton w/ kill gates |
| 15 | `14_ENGINEERING_IMPLEMENTATION_BACKLOG.md` | GATED — no product code before wedge approval |
| 16 | `15_RESEARCH_AND_DEFENSIBILITY_AGENDA.md` | Draft — open questions, moat analysis, 4 experiments |
| 17 | `16_MASTER_IMPLEMENTATION_HANDOFF.md` | TEMPLATE — inactive until founder names wedge |
| 18 | `evidence/` | capabilities, claims (28), competitors (14), decision-matrix (7), license-ledger, sources (16 cmds + 18 web + spike run) |
| 19 | `spike/` | **DONE** — shipability spike FEASIBLE + E4 real-transcript probe PASS (`NOTES.md`, `keelway_verify_spike.py`, `e4_integration_probe.py`, `transcript_ingest.py`; results in `evidence/spike-*.json`) |

## Decision gate — what's asked of the founder
`00` answers the program's 10 questions. Proposed: **narrow to an execution-assurance wedge** (signed evidence of what agents ran/were allowed/passed, distributed as CLI + GitHub Action). Next decision requested: approve 5–8 interviews before wedge commitment.

## Founder-owned pending
- Gate decision on `00` (wedge + interview plan)
- Interview scheduling (kit in `05`)
- kora-sable.vercel.app 402 (billing/deployment)
- License boundary choice (options in `11`)
