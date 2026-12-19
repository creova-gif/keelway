# 03 — Competitor Benchmark
Status: EVIDENCE-COMPLETE (desk research) — 14 competitors/substitutes evaluated, sources in evidence/competitors.csv + sources.md (W-01..W-11)
Date: 2026-12-20

## Landscape by wedge lane

| Lane | Incumbents | Maturity |
|------|-----------|----------|
| Agent control plane (B) | OpenHands Enterprise, LangSmith Agent Server, Docker Agent | **Crowded** — OpenHands shipped "Agent Control Plane" May 2026; LangSmith renamed deployment product Nov 2026 |
| Tool-call authorization (D) | Permit MCP Gateway, Arcade | **Occupied** — both ship per-call authz, trust ceilings, consent delegation, audit |
| Durable exec / replay debug (C) | Temporal, LangSmith, Arize Phoenix | **Partially occupied** — durability owned by Temporal; replay-*debug* thinner |
| Execution infra (E) | E2B, Docker Agent, OpenHands Runtime API | **Occupied** |
| Agent CI gate (F) | Evalsi, Braintrust gates, OpenRouter tutorial pattern | **Occupied** |
| Cryptographic evidence / verified-action memory (B∩C∩D) | **None shipping** — AWS Well-Architected prescribes it, nobody sells it | **Open** |

## Key findings

1. **"Control plane" is taken.** OpenHands Enterprise (May 2026) ships the exact phrase, with Keycloak SSO + LiteLLM proxy + Runtime API + audit logs. LangSmith Agent Server is framework-agnostic durable execution with real pricing ($39/seat Plus). Keelway cannot differentiate on "control plane" alone.
2. **Tool authorization is taken.** Permit (Mar 2026) + Arcade both do per-call authz with trust levels and audit. A Keelway wedge D is a head-on fight vs two funded products.
3. **CI gating exists.** Evalsi already ships a dedicated agent PR gate with pass@k/pass^k and hidden end-state grading. Wedge F is a feature inside a product Keelway would have to exceed, not an open lane.
4. **The open niche is execution assurance / verified-action memory** — cryptographic, exportable proof of *what ran, what was allowed, what was verified*, agent-neutral. AWS Well-Architected AGENTSEC05 prescribes exactly this (tamper-evident artifacts, agent IAM can't modify own history, separate trust boundary) but no vendor sells it as the product. This is B∩C∩D intersection: policy-bound + evidence-exported + replayable.
5. **Distribution gravity:** Docker Agent ships inside Docker Desktop; Langfuse proves MIT open-core works for this buyer; LiteLLM owns the gateway slot. A Keelway wedge that requires adopting a *platform* loses; a wedge that installs as a CLI/gate/wrapper wins.
6. **Keelway's honest assets map to the open niche:** merkle flight-recorder tapes, `keelway.lock` cryptographic pinning, sandbox+air-gap fail-closed, quorum approvals, signed bundles — all ingredients of execution assurance that competitors treat as internals, not product.

## JTBD synthesis (for wedge framing)

- **Trigger:** agent does something wrong/expensive/unaudited → security review blocks deployment; or dev drowns in approval prompts.
- **Job:** "Prove what my agents did, were allowed to do, and passed — to me, my security team, and my auditor — without trusting the agent's own account."
- **Current alternatives:** agent-native permissions (fatiguing), observability tools (traces ≠ proof), tool gateways (authz only), Temporal (durability ≠ evidence).
- **Why switch:** only vendor selling *evidence* as the deliverable, agent-neutral, exportable.
