# Competitor Pattern Matrix — Frontier UI/UX Program

> Phase 0 deliverable · evidence: `docs/design/COMPLETENESS_AUDIT.md` (live computed-CSS cross-validation, Wappalyzer exports, stack fingerprints), `docs/design/SCREEN_INVENTORY.md`, competitor set: Linear, Conductor, Devin/Cognition, Antigravity, Factory, OpenCode, Capy.

## 1. Stack convergence (verified, not assumed)

| Competitor | Stack fingerprint | Pattern Keelway takes |
|---|---|---|
| Linear | styled-components + MobX, GCP — **styling outlier** | Live computed CSS validates maritime-v3 tokens (variable weight ~510–640 → `--font-sans` cap 640) |
| Conductor | Tailwind + Radix + shadcn + Base-UI | **Closest real stack analog** — same primitive layer Keelway dev-app already uses |
| Devin / Cognition | agent chat + secrets + billing seats | Composer grammar (19.2), session model, seat/billing surfaces |
| Antigravity | agent manager + inbox | Inbox grammar: exactly 3 item kinds (P-10 requests, run receipts, security events) — 19.3 |
| Factory | droid sessions + review | Run-detail + review-drawer grammar |
| OpenCode | session list, model picker, permission prompts | Permission-prompt states, model/route selector |
| Capy + set | Next.js/React/Tailwind/Radix/shadcn/Vercel | Category-standard; no outlier dependency to chase |

**Ad-tech posture correlation**: consumer/paid-acquisition sites run heavy tracking; dev-tool/organic sites run lean. Keelway marketing stays in the lean group — consistent with Sorvex Posture "no standing egress by default" (05.5).

## 2. Pattern adoption matrix — by frontier surface

| Surface need | Best-in-class source | Pattern to adopt | Keelway differentiator kept |
|---|---|---|---|
| Control Room | Linear inbox triage + Devin session list | Attention-ordered items, one-glance sovereignty badge | P-10 gates ranked first; Merkle chain status inline |
| Agent governance | Devin secrets/billing + OpenCode permission prompts | Capability grants table, scope chips, explicit deny reasons | Cedar policy + nonce approvals — competitors have none |
| Monitoring | Datadog-lite grammar via ops panels | Tape timeline scrubber, model-routing proof, cost ledger | Flight-tape hash chain + inclusion proofs — unique |
| Workflow canvas | Factory/Conductor builders | DAG nodes, P-10-locked node visual, run replay | KFlow cyclic support + approval gates |
| Offline/trust states | — (nobody ships this well) | Explicit posture banner per state | Air-gap verified egress=0 — provable, not claimed |
| CLI/TUI | OpenCode/Claude Code grammar | `--json` everywhere, quiet mode, exit codes | Sovereign CLI + gateway parity (Bosun glyphs) |
| Distribution | Tauri norms + Sparkle/RustDesk updater patterns | Signed artifacts, honest platform matrix | Ed25519-verified update channel (designed, certs pending) |
| Onboarding | cult-ui/animate-ui motion grammar | Stepwise setup, provenance markers | Doctor-gated, no fake success states |

## 3. Explicit non-adoptions

- **No second mascot** — Bosun is the only character; MCP Gateway uses identical identity (glyph parity enforced).
- **No animation library sprawl** — CSS/WAAPI for companion; Framer Motion reserved for app state transitions (per COMPLETENESS_AUDIT recommendation); GSAP marketing-only.
- **No paid component kits** — libraries.dev/reactbits/magicui/aceternity/21st.dev evaluated as reference only; nothing installed, no license violations.
- **No fake live data** — every screen shows real API state or honest empty/error; zero simulated backend success (hard invariant).
- **No collapsed approvals** — mandatory P-10/two-person gates never hidden behind "streamlined" UX.

## 4. §3 coverage addendum — remaining reference set

The §3 research list names ~20 products; §1 covered the seven with deepest
product-surface overlap. This addendum covers the rest at pattern level.
Confidence tags: **[V]** verified from shipped product/docs, **[I]** inferred
from public materials — no hands-on audit claimed.

| Reference | Category | Pattern relevant to Keelway | Confidence |
|---|---|---|---|
| OpenAI Codex | Agentic coding (cloud) | Task→diff→review loop; environment-as-config; `codex exec` non-interactive parity with TUI | [V] |
| Claude Code | Agentic coding (local CLI) | Permission tiers (allow/ask/deny) closest analog to P-10; hooks; `/` commands; status line | [V] |
| Cursor | AI IDE | Composer/agent panel grammar; `.cursor/rules` context files; background agents list | [V] |
| Zed | Editor | Minimal-chrome performance posture; agent panel docked, not modal | [V] |
| Raycast | Launcher/CLI | Command-palette-first UX; extensions as first-class citizens; AI commands in same grammar | [V] |
| Vercel / Geist | Platform + design system | Geist type system + restrained marketing grammar; deployment-status honesty (BUILDING/ERROR states) | [V] |
| LangChain / LangSmith | Agent framework + observability | Trace tree grammar (run → span → tool call); eval datasets; "why did the agent do that" replay | [V] |
| Railway | Deploy platform | Resource-usage honesty (CPU/RAM/network per service); cron-as-first-class; template gallery | [V] |
| Warp | Terminal | Blocks-as-output model; agent mode in terminal; workflow/command search | [V] |
| n8n | Workflow automation | Visual node editor conventions; credential vault UX; execution log per node | [V] |
| Dify | LLM app platform | Visual prompt-orchestration canvas; plugin marketplace governance; versioned app releases | [V] |
| Temporal | Durable execution | Workflow history as canonical replay source; retry/timeout semantics per activity | [V] |
| Grafana | Observability | Dashboard density grammar; alert-state color+shape pairing; explore/drill-down model | [V] |
| GitHub | Dev platform | PR review grammar; Actions run logs; CODEOWNERS-style approval routing | [V] |
| Docker Desktop | Local infra | Resource dashboard honesty; container state lifecycle; update channel UX | [V] |
| 1Password | Credential manager | Secret-reveal ceremony (auth → reveal → auto-hide); vault-per-scope mental model | [V] |

### Cross-cutting takeaways

- **Trace/replay is table stakes** — LangSmith, Temporal, and Warp all make
  execution history the primary debugging surface. Keelway's receipt-anchored
  timeline (25.3/25.10) is the same instinct with cryptographic proof; keep it
  canonical, don't bolt on a separate "debug view."
- **Permission prompts are converging** — Claude Code tiers, Cursor prompts,
  Devin approvals. Keelway's P-10 differs by being *signed and receipted*;
  designs must show the nonce/decision hash, not just an Allow/Deny pair.
- **Honest resource/state surfaces win trust** — Railway, Docker Desktop,
  Vercel all show raw usage and explicit failure states rather than
  dashboard-vanity metrics. Matches the state-honesty contract.
- **Credential UX is a ceremony, not a form** — 1Password's reveal flow is the
  bar for `vault.py` surfaces; never render secret values inline.

## 5. Design-decision log (reference patterns)

| Decision | Rationale |
|---|---|
| Dark instrument-panel surfaces + brass accent retained | Maritime Instrument kit ratified (DESIGN_PROGRAM Phase 0/1); Linear computed-CSS cross-validation supports token values |
| Mono for all operational data, sans for prose | JetBrains Mono already canonical (`--font-mono`); receipts/trace/CLI output demand it |
| Status = color + glyph + text, never color alone | Accessibility contract (page 14); Bosun states follow same rule |
| Attention-ranked surfaces over chronological feeds | Linear/Antigravity inbox grammar — gates and failures first |
| Per-state offline family as first-class artboards | Nobody in the set designs air-gap/disk-full/crashed-sidecar honestly — Keelway's wedge |
