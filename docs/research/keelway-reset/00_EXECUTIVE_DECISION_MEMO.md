# 00 — Executive Decision Memo
Status: PROPOSED — pending founder gate approval. Nothing here authorizes a rebuild.
Date: 2026-12-20 · Evidence: 01 (audit), 02 (market), 03 (competitors), 04 (scores), evidence/*.csv

## The ten questions

**1. Who needs Keelway today, and what verified evidence supports that claim?**
Nobody needs *Keelway* today — zero stars/forks/downloads/PyPI. The category need is verified though: 33% of companies cite security/compliance as the #1 blocker to production agents (doubled YoY, W-13); only 12% are very confident evals catch production regressions; approval fatigue measurably stops autonomous runs (claude-code #104281/#114080). The buyer is the platform/dev-tooling lead at companies in the 57% running production agents.

**2. What urgent task do they currently perform, with what tools, at what cost?**
Three observed tasks: (a) surviving a security review to deploy an agent — done with docs + meetings, cost = weeks of delay; (b) reconstructing "what the agent did" after an incident — done by grepping logs, cost = hours-to-days + unanswerable questions; (c) managing agent permissions — done with prefix allowlists + per-call prompts, cost = dozens of interruptions/day or `--yolo` risk.

**3. What is the smallest useful product to sell or distribute?**
A CLI + GitHub Action: `keelway verify` — wraps/instruments an agent run, produces a signed evidence bundle (merkle tape + tool pin + policy decisions + receipts), and gates CI on it. No platform adoption required; installs in minutes; the evidence file is the artifact that travels.

**4. Is the broad platform viable, or should Keelway narrow/pivot/stop?**
Narrow. The 70k-LOC suite has real engineering but no demand path: every broad-platform lane (control plane, gateway, observability, orchestration) is occupied by funded incumbents. Recommending against continuing the platform-as-is; recommend the evidence wedge. "Stop" is not warranted — the asset base is genuinely differentiating for the narrow product.

**5. Which code can be reused and what must be redesigned or removed?**
Reuse: merkle tape/flight recorder, `keelway.lock` tool pinning, sandbox runner + air-gap fail-closed, quorum approval, signed-bundle + cosign release chain, `core/api` evidence endpoints (as library). Redesign: 3 conflicting state models → 1; memory-only KFlow registry → persisted or cut. Remove/defer: second API surface (`keelway/`), 2 of 3 installers, duplicate worktree manager, web-console/web-next/studio surfaces, `product-facts.yaml` (777 commits stale).

**6. Why will users adopt it despite existing agents/infrastructure?**
Because nobody sells evidence-as-product: OpenHands/Permit/Arcade/Evalsi treat audit as internals; observability tools record traces, not proof. AWS Well-Architected AGENTSEC05 prescribes tamper-evident decision artifacts the agent itself can't modify — Keelway already implements this pattern. Adoption path is install-not-migrate: Action/CLI wraps any agent.

**7. What should remain open, what may become commercial, and why would people pay?**
Open (MIT, following Langfuse's proven model): verify CLI, evidence format, tape inspection, policy engine core. Commercial candidates: team policy stores, evidence retention/dashboards, SSO/fleet controls, compliance report exports. Pay because: security teams pay for artifacts that satisfy reviewers, and agent incidents are becoming audit events (ISO 42001, enterprise IR guidance).

**8. What should each surface do, and which should wait?**
Active: **CLI** (wrap/verify/inspect — primary), **CI Action** (gate on evidence), **API** (evidence endpoints as library/hosted verify), **dev-app** (reduce to evidence viewer or drop). Defer: desktop, mobile, MCP server (revisit after CLI adoption), marketplace, multi-agent orchestration.

**9. Which hypothesis would falsify the plan? What evidence is still absent?**
Falsifiers: (a) interviews rank "prove what happened" below top-3 pains → evidence is a vitamin; (b) respondents say Langfuse/Permit "already does that" → differentiation collapses; (c) security pain is procurement-owned only → dev-led distribution is wrong. Absent: all WTP evidence (zero), interview data (0 conversations), a working standalone `keelway verify` extraction.

**10. What exactly should the founder do in the next 7 days?**
Day 1–2: read 01–04; run 3 interviews from `05` (agent platform leads). Day 3–4: 3 more interviews (security-gate persona); log to `evidence/interviews/`. Day 5: score wedge G vs D vs B on interview evidence; decide continue/kill. Day 6–7: if continue — approve a shipability spike (agent extracts `verify` CLI skeleton, timeboxed). If kill — document and redirect. The engineering agent does nothing on product code until that approval.

## One-sentence positioning (proposed)
**Keelway is the evidence layer for AI agents — a signed, exportable record of what your agents ran, were allowed to run, and verified — that installs as a CLI and CI gate, not a platform.**

## 30-second demo narrative (proposed)
"You ran an agent overnight. In the morning there's one file: a signed bundle proving every tool call, every policy decision, what was approved, and what passed — verifiable offline, attachable to the PR, handable to your security reviewer. `keelway verify` wraps any agent you already use."

## Candidate buyers (prioritized)
1. Platform/dev-tooling leads at agent-in-production companies (meet dev-led; buys security review relief).
2. Security reviewers gating agent rollouts (meets the 33%-blocker pain directly; procurement path).
3. OSS agent-tool maintainers (integrations/distribution, not buyers).

## Explicit commercial hypothesis
Dev-led open-core: free CLI/Action for individual proof; paid when a team needs shared policies, retention, or compliance exports. Price anchor: LangSmith $39/seat / E2B $150/mo / Evalsi custom. UNVALIDATED — 0 WTP data.

## One next decision for the founder — DECIDED
Approve or reject: run 5–8 interviews against `05`'s script before committing to the evidence wedge.

**DECIDED 2026-12-20:** founder approved proceeding with the product reset on the proposed direction — **Wedge G, evidence layer for AI agents** — with interviews explicitly skipped (build-first; `05` kit retained). Technical gates passed first (E2 spike + E4 real-transcript probe, `spike/`). Recorded in `16` (activated).
