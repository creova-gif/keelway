# AgentRun UX review — adoptable patterns for Keelway / Sorvex Labs

> Source reviewed: https://agentrun.ai (Parcha Labs, open-source agent OS, ~1.3k★, Apache-2.0) — landing, `/platform/*` pages, `/docs/control-plane`, `/docs/quickstart`, GitHub repo. Reviewed 2026-12-04.

AgentRun is the closest public reference to Keelway's product shape: self-hosted agent control plane, console+API parity, run timelines, human-in-the-loop. Below is what they do well, mapped to what we already have vs. what's genuinely adoptable.

## Console / product UX (dev-app, mobile companion)

| Pattern | AgentRun | Keelway today | Adopt? |
|---|---|---|---|
| **Run-state vocabulary** | `input_required` is first-class — a run may need an answer, a budget decision, or a new turn; UI says "inspect its pending reason" | `needs_approval` for P-10 gates only | **Yes — backlog idea.** Generalize "needs you" beyond approvals: unanswered agent questions, budget caps, resume prompts. Our notification center already has an Approvals filter; a "Needs input" queue view is the natural extension. |
| **Stop vs Cancel** | **Stop** ends the current turn → run becomes `input_required`, continuable via follow-up. **Cancel** is terminal | `cancelAgentTask` is terminal only | **Future backend work.** A pause/stop-turn vs cancel-run distinction matches our operator-stepped loop (`/v1/agent/*` is already step-driven — a "stop turn" is nearly free semantically). |
| **Attention-first console** | "Find the runs that need you" — filter by agent + state, inspect timeline | ApprovalQueueView + notification center cover approvals/runtime | Partial — covered for gates; extend when "needs input" states exist. |
| **Honest cost/error states** | "An error and an unknown cost should remain visible rather than being counted as success or zero spend" | Same ethos (zero-demo, UNVERIFIED labels, receipt chain) | Already aligned — cite as validation, no work needed. |
| **Revision traceability** | Agent edits create revisions; each run pins its revision; "new instructions reach new runs, work in progress keeps its revision" | `promptVersion`/`modelVersion` on P-10 proposals; plan steps in run state | **Yes, cheap.** Surface the run's pinned revision (model/prompt version) in the live-run panel + timeline header — data already exists on proposals. |
| **Archive without delete** | Finished work leaves default lists; history retained; archived filter to inspect | Task statuses done/failed; no archive | **Backlog idea** for task queue — "archive" = hide from default filter, keep receipts. |
| **In-run conversation** | Message/steer/follow-up inside the same run timeline | Composer starts new runs; timeline now merges messages (§3-4, APP-117) | Partial — our timeline now shows conversation; true in-run steering needs backend turn semantics (ties to Stop-vs-Cancel). |
| **Console↔API parity** | "The console and API operate on the same agents and runs" | dev-app runs entirely on `/v1/agent/*` | Already true — same claim we make. |
| **MCP self-control** | Platform exposes `/v2/mcp`; coding agents control it (`whoami` discovery) | `keelway-mcp-gateway` crate exists | **Yes for docs/site** — advertise "control Keelway from your coding agent via MCP" once gateway ships publicly. |

## Website patterns (web-next — keelway.com + labs)

| Pattern | AgentRun | Keelway today | Adopt? |
|---|---|---|---|
| **"Set up with your coding agent"** | `/get-started`: copyable prompt card per agent (Claude Code, Codex, Pi, OpenCode, Cursor, Goose) + "Download Markdown" + hosted-cloud alternative | `/downloads` lists CLI/wheel/source; docs exist | **High value, cheap.** A get-started page with a paste-into-your-agent prompt ("Read keelway SKILL.md and set up…") mirrors their highest-converting surface. We have `docs/` + CLI; needs a canonical setup prompt + maybe `llms.txt`/`SKILL.md` endpoints. |
| **Machine-readable surfaces** | `llms.txt`, `llms-full.txt`, `SKILL.md`, `sitemap.xml` served on the marketing domain | Sitemap exists; no llms.txt/SKILL.md | **Yes — cheap win.** Static `llms.txt` + `SKILL.md` on web-next pointing at docs/quickstart; agent-era discoverability. |
| **Platform narrative pages** | `/platform/self-improving`, `/platform/durable-agents`, `/platform/control-plane` — numbered sections (01/Define, 02/Observe & intervene), honest Q&A, annotated console screenshot, code-with-copy | `/security`, `/about`, `/labs/*` exist; no deep-dive platform pages | **Yes for Sorvex Labs.** `/labs/research` could gain numbered-phase narrative + real research-workflow examples (they publish recorded examples: KYB routing, adverse-info review, MCC classification). |
| **State-flow diagram in marketing** | "From activity to action": Running → Needs input → You reply → Continues, annotated console screenshot | Homepage has figures; no run-state story | **Yes.** A "gate → approve → receipt" strip on `/security` or homepage visualizes our P-10 differentiator better than copy. |
| **Revision-pinning visual** | "Different harnesses. Shared resources." — v3/v4 badge diagram showing runs pinned to revisions | N/A | Nice-to-have for docs/console marketing; low priority. |
| **Changelog page** | Public `/changelog` | None (releases via GitHub) | Cheap: link GitHub releases or generate from conventional commits. |
| **Nav IA** | Platform dropdown (Any Harness / Any Model / Any Compute / Self-improving / Durability / Control plane) + Docs + Changelog + Get started CTA | Flat nav: Product/Docs/Downloads/Labs/etc. | Consider grouping product capabilities under a "Platform" menu as pages grow. |
| **Copy voice** | "Keep your harness. Manage the work around it." / "See the work. Step in when it matters." — short imperative pairs | Our copy is declarative-honest | Adopt the two-beat imperative section headers on labs/product pages — fits brand, cheap. |

## Notable gaps they have that we shouldn't copy

- **No pricing page visible** — they're OSS+cloud; our open-core pricing story (W5, pending founder approval) is actually ahead.
- **Owner-operated console, no org RBAC** — they explicitly disown multi-tenant roles. Our enterprise story (OIDC/SCIM shipped) is stronger; keep leaning on it.
- **Workflow DSL complexity** — typed workflows agents author themselves is powerful but adds a second mental model; our operator-stepped loop is simpler. Borrow the *timeline/result* UX, not the DSL.

## Suggested next actions (priority order)

1. **`llms.txt` + `SKILL.md` on web-next** — half-day, agent-discoverability win.
2. **Get-started "set up with your coding agent" section** on `/downloads` or new `/get-started` — reuse early-access intake pattern.
3. **Console state-flow strip** (gate → approve → receipt) — Paper artboard then web-next component; reinforces P-10 differentiator.
4. **Backlog note**: "needs input" run states + stop-vs-cancel semantics — backend discussion, not a website task.
5. **Labs research page**: numbered-phase narrative + link real research artifacts (already have honest status chips — deepen with examples like AgentRun's recorded workflows).
