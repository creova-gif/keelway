# Keelway Brand Strategy — V2.0

> KEEL-DSN-011 · 2026-12-01 · Companion to `BRAND_AUDIT_V2.md`. No unsupported claims: every positioning statement below maps to a shipped or designed capability.

## 1. Mission, vision, principles

**Mission.** Give every developer, operator and organization sovereign infrastructure for agentic work — create, orchestrate, execute, monitor and govern intelligent agents on hardware and terms they control.

**Vision.** Agent work becomes as inspectable and governable as the code it produces: every run receipted, every gate explicit, every model substitutable, every byte accounted for.

**Principles** (each traces to a product invariant):
1. **Sovereignty is a feature, not a slide** — local-first is architectural (SQLite WAL, air-gap egress=0), shown as telemetry, not asserted as marketing.
2. **The human gate is the product** — P-10 approvals, Cedar policy tiers, separation of duties. Governance is the differentiator; design it as the calm center, not a warning.
3. **Receipts over promises** — sha-256 hash-chained execution receipts mean "trust but verify" is literal. Visual language favors instrument readings over decoration.
4. **Calm over theater** — no gradients, blobs, or anthropomorphic exaggeration. Bosun exists to make state legible, never to perform.
5. **One system, every surface** — desktop, web, CLI, TUI, mobile companion share tokens, states and the mark.

## 2. Positioning

**Category:** Sovereign agent infrastructure — not "AI assistant," not "agent framework," not "low-code platform."

**Positioning statement (proposed):** *Keelway is the local-first control plane for agentic work: build agents without code, run them under policy you define, and prove what happened — on your hardware, with your models, under your keys.*

**Evaluation of provisional "Your agents. Your infrastructure."** — *Adopt as secondary tagline, not primary.* It is accurate and ownable, but it undersells the governance/verification differentiator and reads slightly defensive. Recommended hierarchy:
- **Primary tagline:** "Agents you can prove." (short, claim-bound to receipts/gates)
- **Secondary:** "Your agents. Your infrastructure." (sovereignty audience)
- **Descriptor line:** "Sovereign agent infrastructure — local-first, policy-governed, fully receipted."

## 3. Audiences & personas

| Persona | Context | What they need from the brand |
|---|---|---|
| **Solo developer** | Wants agents for real work, distrusts cloud lock-in | Fast TTHW, BYOM freedom, honest offline states |
| **Platform/infra engineer** | Runs fleets of agents, needs auditability | Receipt chain, policy tiers, cost ledger, air-gap proof |
| **Security/compliance lead** | Approves tooling for regulated work | Cedar policy, P-10 gates, no-egress telemetry, licence tiers |
| **Team operator (non-dev)** | Builds agents no-code | Progressive disclosure, Templates, plain-language approvals |
| **Enterprise evaluator** | Compares to Devin/Factory/LangSmith | Verified-vs-claimed honesty, SOC-adjacent posture, deployment story |

## 4. Personality & voice

**Personality:** Precise, calm, instrument-grade. A well-found ship's officer — knows the ship, states facts, never panics, never embellishes.

**Voice rules:**
- State what the system *did*, never what it *might* do. "3 approvals pending" not "almost there!"
- Name the mechanism: "air-gap policy denied egress" not "blocked for safety."
- Errors explain the invariant and the recovery, in that order.
- No exclamation marks in product UI. No emoji. No anthropomorphic warmth from Bosun — it reports state.
- Sentence case everywhere; "Keelway" capitalized, never "KEELWAY" except in the CLI glyph context where `keelway` lowercase is the command.

**Terminology:** agent, task, run, gate (P-10), receipt, tape (flight recorder), egress, air-gap, BYOM, worktree, workspace, session. Avoid: "bot," "copilot," "AI magic," "seamless."

## 5. Messaging architecture

| Layer | Message |
|---|---|
| Category | Sovereign agent infrastructure |
| Promise | Agents you can prove |
| Proof points | sha-256 receipt chain · Cedar policy + P-10 gates · air-gap egress=0 · BYOM · local-first SQLite |
| Differentiator | The only agent platform where governance is inspectable end-to-end |

**Privacy/sovereignty messaging** — always concrete: "egress counter reads 0 bytes," "receipts verify offline," "your models, your keys, your disk." Never "bank-grade," "military-grade," "unhackable" — unsupported.

## 6. Naming conventions

- Product: **Keelway** (one word, capital K).
- Surfaces: Keelway Desktop, Keelway Web, `keelway` CLI, MCP Gateway (component, lowercase in prose).
- Companion: **Bosun** (already ratified).
- Sub-brands: none inside Keelway; Sorvex Labs is a separate product and must not share Keelway public branding (audit flag).

## 7. Tagline exploration (ranked)

1. **"Agents you can prove."** — claim-bound, distinctive, works at all sizes.
2. "Your agents. Your infrastructure." — sovereignty-forward, good for enterprise/security pages.
3. "Local-first agent operations." — descriptive, weak as a tagline.
4. "Run agents. Keep the receipts." — memorable, developer-culture fit.
5. "Sovereign by default." — risks implying competitors aren't; use as a principle label, not tagline.

## 8. Brand voice by surface

| Surface | Register |
|---|---|
| Marketing site | Confident, concrete, proof-forward. Feature claims always paired with mechanism. |
| Product UI | Terse, instrumental. Labels, not sentences. |
| CLI/TUI | Unix-correct: lowercase commands, `--flags`, errors state invariant + fix. |
| Docs | Diataxis-clean; examples real and runnable. |
| Bosun | State labels only; never conversational filler. |

## 9. Decisions needed from founder

1. Primary tagline adoption (recommend "Agents you can prove.").
2. Sorvex Labs quarantine: separate Paper file vs. clearly-separated page.
3. High-contrast theme: ratify as required (recommended) or optional.
