# 02 — Customer Problem & Market Evidence
Status: EVIDENCE-BASED (desk research) — 18 records in evidence/claims.csv (A-011..A-018) + sources W-12..W-18
Date: 2026-12-20
NOTE: All evidence is *category-level* — zero demand signals attach to Keelway itself. Interviews (Phase A, founder-run) must validate whether the observed pains map to the wedges.

## Demand-side evidence (quantified)

| Signal | Data | Source |
|--------|------|--------|
| Security/compliance is the #1 production blocker | 33% of companies, **doubled YoY** from 16% | LangChain 2027 SoAE (W-13) |
| Eval regression confidence gap | 87% use evals; only 12% very confident catching prod regressions | LangChain 2027 SoAE (W-13) |
| Production momentum real | 57.3% have agents in production; quality #1 barrier (32%), latency #2 (20%) | LangChain 2026 SoAE (W-14) |
| Developer trust is *falling* | 46% distrust AI output accuracy (up from 31%); only 3% highly trust; experienced devs most skeptical | SO 2025 (W-12) |
| Agents not yet mainstream | ~1/3 use agents; 52% don't; 38% no adoption plans | SO 2025 (W-12) |
| Agent-specific concerns | 87% accuracy, 81% security/privacy of agent data | SO 2025 (W-12) |
| Governance formalization | ISO/IEC 42001 pushing standardization; AWS Well-Architected Agentic Lens prescribes tamper-evident decision artifacts | W-13, W-16 |

## Pain observations (qualitative, real)

| Pain | Evidence |
|------|----------|
| Approval fatigue breaks long autonomous runs | claude-code #104281: dozens of repeated prompts/day for already-approved families; session ended with user stopping work. #75090: prompt every few seconds. #114080 (Dec 2026, open): "Suffering from approval fatigue." |
| Allowlists can't express real trust | claude-code #37839: 15+ prompts/session; prefix matching vs structure-aware flags mismatch — `python3:*` allowed but `npm run dev &` still prompts |
| Enterprises can't answer "what did the agent do" after incidents | TechTarget IR guidance: audit must capture agent/run/resources/inputs/outcome + permissions/approvals; must be protected *from agent modification*; must reconcile unknown-outcome ops (W-17). Bloomberg Law: preserve prompts/logs/configs for litigation (W-18-adjacent) |
| Agent's own account isn't evidence | oleg.is: "The agent's final summary is not evidence"; audit must reconstruct intent/authority/action/effect independently (W-18) |
| Category convergence | OpenHands→"Control Plane" (May 2026), LangSmith Deployment→"Agent Server" (Nov 2026), Permit→MCP Gateway (Mar 2026), Docker ships agent framework in Desktop |

## Pain-to-wedge map

| Pain | Strongest wedge | Confidence |
|------|----------------|-----------|
| Security review blocks agent deployment (33% blocker) | B (control plane) or D (tool authz) — **but both lanes crowded** | medium |
| "Can't prove what agent did" / incident forensics | **B∩C∩D evidence intersection** (open niche) | medium-high (prescribed by AWS WA, unsold by vendors) |
| Approval fatigue | B policy model (structure-aware rules vs prefix lists) | medium |
| Regression confidence gap (12% confident) | F (CI gate) — but Evalsi already ships | medium |
| Distribution of any wedge | F or D (install as Action/CLI) >> B (adopt platform) | high |

## Honest counter-evidence

- Agents aren't mainstream yet (52% of devs don't use them) → wedge targeting *agent infra* sells to the 33–57% frontier, a smaller but more concentrated buyer set.
- Quality, not governance, is the #1 2026 barrier (32%) → security lead is recent (2027 report) and may be one-survey noise; interviews must test severity vs urgency.
- Zero WTP evidence anywhere: no Keelway user has paid; competitor pricing anchors ($39/seat LangSmith, $150/mo E2B Pro, Evalsi TBD) are the only proxies.
