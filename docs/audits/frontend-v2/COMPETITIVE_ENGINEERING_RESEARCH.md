# Competitive Engineering Research — Sovereign Agentic IDEs

> Program V2.0 deliverable · 2026-12-14 · Purpose: position Keelway's frontend against the
> category it competes in, and extract engineering patterns worth adopting. Claims about
> competitors are directional, not benchmarked — verify before external use.

## Category map

| Product | Model | Keelway difference |
|---|---|---|
| **Devin** (Cognition) | Cloud-hosted autonomous SWE agent; async task queue + session replay | Keelway is local-first/sovereign: runs, tapes, and keys never leave the host; air-gap fail-closed |
| **Cursor / Windsurf** | Cloud-assisted IDE, proprietary models + local context | Keelway is model-agnostic (open-weight via Ollama/vLLM + proprietary via gateway) with deterministic governance, not a hosted assistant |
| **OpenHands** (ex-OpenDevin) | Open-source autonomous agent, sandboxed | Closest open analog; Keelway adds Merkle flight tapes, P-10 human gates, KSpace collaboration, signed agent manifests |
| **Aider / Continue** | CLI/pair-programming assistants | Keelway is a full workspace (queue, timeline, inspector, record ledger), not a chat overlay |
| **Claude Code / Codex CLI** | Terminal agents w/ approval modes | Keelway surfaces the same loop as a governed GUI with receipts, quorum approval, and audit ledger |

## Patterns worth adopting (from the category)

1. **Task queue as first-class surface** (Devin, Linear-agent): Keelway now matches — queue page with facets, deep links, bulk actions (APP-106).
2. **Receipt-anchored timeline** (Devin session replay): implemented as the Timeline tab — every event tied to a ledger receipt (APP-107).
3. **Inspector side-rail** (Linear, Vercel): task metadata + dependencies + artifacts + history — implemented, minus dependency data (no backend yet).
4. **⌘K command palette**: shipped; Paper 18.3 wants P-10 actions ranked first — partially done.
5. **Honest empty/partial states**: differentiator — Keelway explicitly labels "not tracked"/"no endpoint" rather than simulating (APP-103–105, 107).

## Where Keelway is ahead

- **Sovereignty**: air-gap fail-closed (`AirGapViolationError`), local model tier, egress status bar — none of the cloud-first competitors offer this.
- **Verifiable execution**: Merkle hash-chained audit ledger + cryptographic receipts — competitors offer logs, not proofs.
- **Governance gates**: P-10 approval, three-tier autonomy, signed manifests, quorum approval — enterprise-grade control plane.

## Where Keelway trails

- **Ecosystem**: no plugin marketplace traction, fewer integrations.
- **Polish/scale**: single-user local app; no multi-tenant SaaS story yet (KSpaces is the start).
- **Model quality ceiling**: bounded by local hardware for open-weight tier.

## Engineering takeaways applied this program

- Queue→detail navigation with URL-synced filters (Linear/Devin pattern) — APP-106.
- Tabbed workspace body separating timeline/conversation/review/logs — APP-107.
- Zero-demo honesty as a *feature* — the audit trail itself is the product.
