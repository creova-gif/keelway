# Keelway market audit — December 18, 2026

> Question asked: we are building enterprise software — is what we are doing
> actually needed, or does it already exist in the market?
>
> Method: verified repo state (this checkout + `docs/audits/KEELWAY_CURRENT_STATE_2026-11.md`
> + `docs/product/*`) vs external market evidence (sourced below). External claims are
> directional research, not audited vendor verification. Fact, inference, and
> recommendation are labeled separately.

**Verdict (TL;DR):** The *need* is real and well-documented — this is now a named,
analyst-tracked enterprise category ("agent control plane") with quantified buyer
demand and ~$1.3B in recent M&A validating it. But **almost every component Keelway
builds already exists**, shipped by hyperscalers, funded startups, or the agent
vendors themselves. The exact bundle (local-first + air-gap fail-closed + Merkle
receipts + evals-before-promotion for software-engineering agents) has no exact
clone — yet it is being assembled from three directions simultaneously, and every
individual differentiator is commoditizing. The risk is not that the market doesn't
need this; it is that Keelway is building a defense-grade sovereignty spec
(v79: PIV cards, WORM appliances, measured boot) with zero pilots, aimed at the
hardest sales motion in software, while the category consolidates around funded
competitors.

---

## 1. What Keelway actually is (repo state, not spec)

Verified deliverable today: a local-first runtime/CLI + local dev app, an AI model
gateway (open-weight via Ollama/vLLM + frontier BYOK), air-gap egress refusal
(HTTP 403), a Merkle hash-chained audit tape, three-tier autonomy gates with human
approvals, cost ledger, and a marketing site. No hosted cloud product; desktop is a
feasibility build only; no external users or pilots on record.

The charter (`keelway_architecture_v71/01_PRODUCT_CHARTER.md`) frames the product
correctly for the market: "govern agent permissions without copying customer code
to a central control plane," evals before promotion, human-gated CI/CD, verifiable
audit chains. Buyer: Head of Platform Engineering / AI Lead, 20–200 engineer orgs.

## 2. Demand audit — is it needed? **YES (fact)**

Enterprise agent governance is a real, quantified demand:

| Signal | Evidence |
|---|---|
| Named category | Forrester is running a formal evaluation of the "agent control plane" market (Dec 2025). MarketsandMarkets sizes it **$460M (2025) → $5.18B (2032), 41% CAGR**. Activant Capital published a dedicated landscape paper (Q4 2025). |
| Buyers will pay for gates | Caylent/Censuswide survey of 200 enterprise leaders (Aug 2026): **98% would let agents execute production changes under safeguards**; 83% rank guardrails equal to or above model intelligence. Named guardrails: approval gates, audit logging, policy limits — Keelway's exact pitch. |
| Security is the blocker | Okta/AlphaSights (Jan 2026, 150 IT/security decision-makers): **69% report security concerns are slowing agent adoption**; only 27% say current identity systems can govern agents; **98% factor agent controls into SaaS renewal decisions**. EY Wave 3 (500 senior leaders): cybersecurity (35%) and data privacy (30%) are the top two adoption barriers. |
| Governance gap | Mayfield CXO survey (266 CIOs, 2026): 84% call security/compliance non-negotiable; **60% have early-stage or no formal AI governance**. Tray.ai (1,000+ IT leaders): 57% cite security/compliance as primary concern. |
| Money is moving | F5 acquired **Zenity for ~$700M+ (Dec 2026)**; Cisco acquired **Astrix for ~$400M (May 2026)**; Zenity raised a $125M Series C (Aug 2026) explicitly for "securing AI agents." HumanLayer (YC F24, human-approval API for agents) was acquired by Factory (Nov 2026). |

**Inference:** The problem Keelway names is real, growing, and funded. "Needed" is
settled. The open questions are *who* captures it and *whether Keelway's version of
the answer is the one buyers want*.

## 3. Supply audit — does it already exist? **Mostly YES (fact)**

Capability-by-capability map against Keelway's claimed pillars:

### 3.1 Agent governance / control plane — crowded and consolidating
- **Microsoft Agent 365** — GA-direction control plane: agent registry (incl. shadow agents), Entra Agent ID, RBAC/ABAC, Conditional Access, Defender, Purview, approval-before-publish. Foundry Control Plane adds fleet governance, cost management, egress policies. This is Keelway's control-plane pitch, inside the identity system every enterprise already owns.
- **AWS AgentCore, Google Agent Platform, Salesforce Agentforce, ServiceNow AI Agent Studio, UiPath, IBM watsonx Orchestrate** — all ship agent registries, policy, and governance inside their estates.
- **Zenity** (F5, ~$900M) — deterministic allow/modify/block of agent actions *before they occur*, across "Microsoft Copilot, ChatGPT Enterprise, Gemini, **coding agents like Claude, Codex and Cursor**, AWS Bedrock/AgentCore, Foundry, Vertex." Deployed at tens-of-thousands-of-agents scale at two named-segment enterprises per F5's CEO. This is Keelway's enforcement claim at proven enterprise scale.
- **Astrix** (Cisco, ~$400M) — non-human identity governance, agent permission mapping, policy remediation.
- Named in the MarketsandMarkets landscape: Palo Alto Networks, CrowdStrike, Sycamore, Manifold Security, LangChain, OpenAI, Anthropic, Cisco.

### 3.2 Model gateway + cost ledger — commoditized
- **LiteLLM Enterprise** (self-hosted in customer VPC, SOC 2 Type II): virtual keys, per-team budgets and rate limits, **spend tracking**, audit logs of every admin action, SSO/SCIM, secret-manager integration, guardrails, MCP gateway. This covers the "unified gateway + economic observability" pillar almost line-for-line, at commodity price with a compliance stamp Keelway lacks.
- Adjacent: Portkey, Kong AI Gateway, Cloudflare AI Gateway, Helicone, OpenRouter.

### 3.3 Human-in-the-loop approvals — exists as a product and a feature
- **HumanLayer** (YC F24, acquired by Factory): approval-as-a-service across Slack/SMS/email/Teams, `@hl.require_approval()`, framework-agnostic — literally Keelway's P-10 approval gate as a product.
- **Factory Droid** enterprise controls ship command permission rules (allow/ask/block), sandboxing, **network egress allowlists, managed settings across laptops/CI/VMs/airgapped environments** — Keelway's "air-gap policy" inside a shipping coding agent.
- Durable-execution incumbents (Temporal, Camunda, Restate, Inngest, Hatchet) ship human-gate primitives enterprises already know.

### 3.4 Coding-agent governance — the agent vendors are absorbing it
- **Devin Enterprise**: root/org-level controls over local agents — models, permissions, MCP, compliance, Cyber Verification.
- **GitHub Copilot**: enterprise governance controls for agents, MCP allowlists, agent-scoped audit-log events (`actor_is_agent`, `agent_session.task`), model policy targeting.
- The pattern: each agent vendor ships governance for *its own* fleet. Keelway's vendor-neutral counter-position is real — but Zenity is vendor-neutral too, and hyperscalers' registries explicitly cover non-Microsoft/non-AWS agents.

### 3.5 Cryptographic receipts / verifiable audit — being standardized out from under a proprietary claim
- **IETF draft**: `draft-emirdag-scitt-ai-agent-execution-01` — COSE-signed, hash-chained AI inference records on a SCITT transparency service. Standards-track version of the audit tape.
- **Raucle Provenance Receipt v1** — public spec for content-addressed signed receipts composing into a Merkle DAG; explicitly positioned as "Sigstore for LLM workflows."
- **Obsigna / agent-receipts** — open protocol + reference tools (Ed25519, MCP proxy signing every tool call, cross-language conformance suite, Alloy-formal-verified chain invariants).
- **AetherGuard** — immudb-backed step-level signed provenance ledger.
- **Implication:** the receipts layer is converging on open standards and OSS. Good for Keelway's credibility *if it adopts the standard*; fatal if the moat story is "we have Merkle logs" — that is becoming table stakes and free.

### 3.6 Sovereign / air-gapped enterprise AI — an appliance war Keelway is outgunned in
- **Nutanix Enterprise AI / GPT-in-a-Box** — dark-site/air-gapped deployment, RBAC, NIM + Hugging Face endpoints, runs on commodity x86.
- **Dell AI Factory with NVIDIA** (~4,000 customers), **HPE Private Cloud AI**, **IBM watsonx** (governance + compliance for regulated industries), **Cisco Secure AI Factory**, NVIDIA AI Enterprise.
- The v79 package (dual customer-owned WORM appliances, PIV/PKI smart-card dual-human recovery quorum, measured-boot attestation) competes in the *deepest* end of this segment — where buyers demand certifications, references, and years of qualification that a pre-pilot startup cannot supply.

### 3.7 Competitor stack intelligence — what they actually run on (Wappalyzer, Dec 18)

Public-site technology detection across the competitive set and adjacent labs
(cognition.com, devin.ai, factory.com, linear.app, conductor.build, capy.ai,
paper.design, plus adjacent labs: langchain.com, higgsfield.ai, academy-claude.com,
altari.ai, gbrain.io, graphify.com, hyperresearch.ai, narrativexpr.com,
onemethod.com, explee.com, donprod.uk, getpurple.sh, rybbit.com).

- **The marketing-site stack is a monoculture.** Nearly every competitor's
  public domain is the same build: **Next.js + React + Tailwind + Vercel**,
  frequently with Radix/shadcn and GSAP or Framer for motion. This says nothing
  about their product internals — it does say the *surface* buyers compare on
  is cheap and converged. Keelway's differentiator cannot be "better site."
- **Linear is the only domain leaking product-grade signals** through its
  marketing site: **MobX** (client state), **PostHog** (product analytics),
  **Sentry** (error tracking), **Algolia** (search), **GCP IaaS + Google Cloud
  CDN**, PWA, styled-components. Everyone else's detection is marketing tools
  (pixels, tag managers, Vercel Analytics).
- **The agent companies hide their product behind the marketing domain** —
  Devin/Cognition, Factory, Conductor, Capy show only the Next.js shell. Their
  real product surface (app.*, behind auth) is not detectable this way; product
  teardown has to come from usage, not fingerprinting.
- **Notable outliers**: gbrain.io runs Phoenix LiveView/Elixir+Erlang;
  higgsfield.ai shows Clerk auth + S3 (a real product surface on the marketing
  domain); langchain.com is GSAP + Google Hosted Libraries (heavier custom
  front-end); hyperresearch.ai uses Astro.
- **Implication for Keelway**: competitors invest in the same commodity frontend
  stack and differentiate in product depth, not site tech. The attach rate
  signal that matters (PostHog/Sentry-grade instrumentation on the *product*)
  is only visible on Linear — meaning Keelway's own telemetry posture should
  match that bar (product analytics + error tracking wired into the real app),
  not the marketing-shell bar the rest set.

## 4. Differentiation analysis (inference)

Keelway's existing `COMPETITIVE_FEATURE_MATRIX.md` compares only against agent
*tools* (Cursor, Claude Code, Devin, Copilot) — the wrong category. Against the
actual control-plane market the matrix inverts: most "✅" cells have funded
counterparts.

What remains genuinely thin in the market, ranked by defensibility:

1. **Vendor-neutral governance specifically for software-engineering agent fleets** — evals before promotion, PR/CI evidence, governed change shipped as the north star. Zenity is security-focused, not SDLC-workflow-focused; Devin/Factory/Copilot govern only their own agents. Thin, and closing.
2. **Customer-custody execution** — code never leaves customer infra by default. Real for mid-market regulated buyers; partially matched by LiteLLM self-hosted, Factory airgapped settings, Nutanix dark site.
3. **Verifiable receipts** — real but becoming an open standard (SCITT/Obsigna/Raucle). Moat only if Keelway *implements the standard better*, not if it owns a proprietary one.
4. **Local-first with no account** — real, but it is a distribution posture, not a purchasable capability; enterprises buy SSO, not accountless.

## 5. Risks and caveats

- **Pre-pilot vs. post-consolidation**: the category moved from formation to
  consolidation in ~12 months (three acquisitions ≥$400M in 2026). A zero-customer
  entrant faces funded incumbents with references.
- **Spec–reality gap**: the v79 sovereignty package specifies hardware, custodians,
  and quorum ceremonies that are years of qualification work — aimed at buyers
  (defense, critical infrastructure) with the longest procurement cycles.
- **Standards trap**: if receipts standardize (SCITT), a proprietary tape is a
  liability; adopting the draft spec converts the differentiator into a compliance
  story — which is fine, but should be a deliberate choice.
- **Absorption risk**: the agent vendors (Devin, Factory, Copilot, Cursor) keep
  absorbing governance inward; the neutral layer may get squeezed between
  vendor-native controls and security-vendor platforms.
- External claims above are secondary sources (docs, press, analyst summaries),
  not audited vendor internals; feature claims should be re-verified before any
  positioning decision.

## 6. Recommendation

1. **Do not compete as a horizontal "agent control plane."** That is a funded war
   zone (Microsoft, F5/Zenity, Cisco/Astrix, Palo Alto, ServiceNow, Salesforce).
   The wedge that survives is narrower: *governance for the software-engineering
   loop* — governed changes shipped, evals before promotion, CI evidence,
   vendor-neutral across whatever coding agents the org runs.
2. **Adopt, don't own, the receipts standard.** Track `draft-emirdag-scitt` and
   evaluate Obsigna/Raucle conformance; "SCITT-compatible audit receipts" is a
   stronger enterprise claim than "Merkle tape."
3. **Get demand evidence before more spec.** The charter's own ICP hypothesis asks
   for 15–20 interviews; none are on record. One pilot inside the stated ICP is
   worth more than ADRs 47–91.
4. **Constrain the sovereignty tier.** Ship the fail-closed local model path as a
   *feature*; defer WORM/PIV/measured-boot to a named customer who will fund
   qualification. Selling defense-grade sovereignty without a reference
   customer is inventory, not product.
5. **Update `COMPETITIVE_FEATURE_MATRIX.md`** to include the control-plane set
   (Agent 365, Zenity/F5, LiteLLM, Factory, HumanLayer-derived, LangSmith,
   Braintrust) — the current tool-only matrix understates competition materially.

## 7. Sources

- Forrester — "Announcing Our Evaluation Of The Agent Control Plane Market" (Dec 4, 2025): https://www.forrester.com/blogs/announcing-our-evaluation-of-the-agent-control-plane-market/
- MarketsandMarkets — Agentic AI Control Plane Market: https://www.marketsandmarkets.com/Market-Reports/agentic-ai-control-plane-market-136949751.html
- Activant Capital — "The Agent Control Plane" (Q4 2025): https://activantcapital.com/pdfs/the-agent-control-plane.pdf
- Lyzr — Agent Control Plane Buyer's Guide (36 products): https://www.lyzr.ai/playbook/agent-control-plane-buyers-guide/
- Caylent/Censuswide via THE Journal (Aug 2026): https://thejournal.com/articles/2026/08/17/survey-agentic-ai-moves-from-pilot-phase-to-production-bringing-governance-to-the-forefront.aspx
- Okta enterprise buyer survey (Jan 2026): https://www.okta.com/newsroom/articles/enterprise-buyer-survey-ai-agent-security/
- EY AI Pulse Survey wave 3: https://www.ey.com/content/dam/ey-unified-site/ey-com/en-us/insights/emerging-technologies/documents/ey-wave-3-ai-pulse-survey-full-report.pdf
- Mayfield — The Agentic Enterprise in 2026: https://www.mayfield.com/the-agentic-enterprise-in-2026/
- Tray.ai — State of Enterprise AI Agents 2025: https://242774090.fs1.hubspotusercontent-na2.net/hubfs/242774090/Downloadable%20assets%20for%20website/State_of_Enterprise_AI_Agents_2025.pdf
- Calcalist/Ctech — F5→Zenity (~$900M, Dec 2026): https://www.calcalistech.com/ctechnews/article/hj00hwbxgqe ; https://www.calcalistech.com/ctechnews/article/sizujtuh8
- Zenity — $125M Series C (Aug 2026): https://zenity.io/press-release/zenity-raises-125-million-to-secure-the-era-of-1-billion-ai-agents
- Calcalist/Ctech — Cisco→Astrix (~$400M, May 2026): https://www.calcalistech.com/ctechnews/article/dy5obf581
- YC — HumanLayer (F24; acquired by Factory): https://www.ycombinator.com/companies/humanlayer
- LiteLLM — Enterprise/docs/pricing: https://docs.litellm.ai/docs/enterprise ; https://docs.litellm.ai/docs/proxy/audit_logs
- Microsoft — Agent 365 / Foundry Control Plane: https://www.microsoft.com/en-us/microsoft-agent-365 ; https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/agent-365-integration ; https://learn.microsoft.com/en-us/azure/foundry/control-plane/overview
- Devin — Local Agent Controls: https://docs.devin.ai/enterprise/local/controls
- Factory — Agent Safety & Controls / Managed Settings: https://docs.factory.com/enterprise/llm-safety-and-agent-controls
- GitHub — Copilot governance controls / governing agents: https://docs.github.com/en/copilot/concepts/enterprise/governance-controls ; https://learn.github.com/well-architected/library/governance/recommendations/governing-agents/
- Braintrust — Series B (Feb 2026): https://www.braintrust.dev/blog/announcing-series-b
- LangChain — Series C ($300M, Nov 2026) via LinkedIn/TheDeepFeed
- IETF — draft-emirdag-scitt-ai-agent-execution-01: https://datatracker.ietf.org/doc/draft-emirdag-scitt-ai-agent-execution/
- Raucle — Provenance Receipt v1 spec: https://docs.raucle.com/reference/v1/
- Obsigna — agent-receipts protocol: https://github.com/agent-receipts/obsigna/
- AetherGuard — agent security/provenance whitepaper: https://www.aetherguard.ai/AetherGuard_AI_Whitepaper.pdf?v=2
- Nutanix — Enterprise AI FAQ (dark-site): https://www.nutanix.com/products/nutanix-enterprise-ai/faq
- IntuitionLabs — on-prem AI infrastructure comparison (Dell/HPE/Nutanix): https://intuitionlabs.ai/pdfs/on-prem-ai-infrastructure-comparing-dell-hpe-more.pdf
