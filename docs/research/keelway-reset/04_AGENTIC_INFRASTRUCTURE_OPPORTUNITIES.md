# 04 — Agentic Infrastructure Opportunities & Decision Matrix
Status: SCORED — desk-research basis; all scores carry hypothesis confidence until interview evidence lands (Phase A)
Date: 2026-12-20

## Scoring (weights: pain×20, wtp×15, underserved×15, ttv×10, reuse×10, solo×10, dist×8, sec×7, moat×5; /100)

| # | Wedge | Total | Confidence | Read |
|---|-------|-------|-----------|------|
| **G** | **Execution-assurance layer** (synthesis: B∩C∩D — vend evidence format + verification gate + tool pinning) | **75.0** | hypothesis | The open niche: nobody sells cryptographic "what ran / what was allowed / what passed" as a product; AWS WA prescribes it |
| D | Lockfile/tool-surface authz | 66.0 | medium | Strongest reuse + narrowest; but Permit/Arcade head-on |
| B | Governance control plane | 63.4 | medium | Largest pain signal; OpenHands/LangSmith occupy the category |
| C | Replay/repair debugger | 59.0 | low-med | Temporal owns durability; observability incumbents strong |
| F | Agent verification gate | 58.6 | low-med | Evalsi already ships exactly this; best distribution profile |
| E | Sandboxed runtime | 58.2 | low-med | E2B + OpenHands Runtime API cover it; air-gap residue only |
| A | Simplify current suite | 44.8 | medium | No demand evidence; reuse doesn't fix a demand problem |

## Synthesis

**The evidence suggests the wedge isn't one of the six lanes — it's their intersection.** Market research shows:
- Control plane (B): OpenHands shipped it, LangSmith shipping it → category exists, lane crowded
- Tool authz (D): Permit/Arcade shipped → lane crowded  
- CI gate (F): Evalsi shipped → lane crowded
- BUT: none of them make *evidence* the deliverable. All treat audit trails as internals. AWS Well-Architected AGENTSEC05 prescribes exactly Keelway's design (tamper-evident artifacts, agent can't modify own history, separate trust boundary) as a best practice nobody productizes.

**Candidate recommendation (hypothesis, pre-interview):** reframe around **execution assurance** — a vend-able evidence layer: `keelway.lock` tool pinning + merkle tapes + signed receipts + CI gate, distributed as CLI/GitHub Action/wrapper SDK, agent-neutral. Keelway's deepest assets (tapes, lockfile, sandbox, quorum, signed bundles) map 1:1. Distribution profile is best-in-set (install != adopt platform).

## What breaks this recommendation

- WTP evidence = 0 (all wedges). Interviews must test whether "evidence" is a budget or a nice-to-have that observability tools absorb as a feature.
- OpenHands could add evidence export in a quarter — moat is weak unless format becomes a de-facto standard (needs distribution velocity).
- If the evidence-buyer job is really "compliance artifact for the auditor" (not "debug aid for the dev"), sales motion changes entirely (procurement-led vs dev-led).

## Next validation actions

1. Interviews (founder): test pain ranking — is "prove what happened" top-3 or back-burner? Would they pay for evidence export, or expect it inside Langfuse/LangSmith?
2. ~~Shipability test: can `keelway.lock` + tape verification extract into a standalone CLI in <2 weeks?~~ **DONE — FEASIBLE** (`spike/NOTES.md`): real modules run the full evidence loop standalone; ~1.5k-LOC extraction surface, shallow coupling; est. working skeleton in days, polished CI gate inside 2 weeks.
3. Watch OpenHands/LangSmith releases for evidence-audit features — the lane closes fast.
