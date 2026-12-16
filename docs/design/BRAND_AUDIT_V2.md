# Keelway Brand Audit — V2.0 Program

> KEEL-DSN-010 · 2026-12-01 · Master Brand Identity, Design System & Product Experience Program V2.0
> Scope: audit → strategy → identity → design system → screens → handoff. Paper file `01M7T488WTKN3AQNQ2K9DB40TN` is the editable source of truth; this repo holds the ratified specs.
>
> **Update 2026-12-16 (KEEL-WEB-066):** the K′ prime mark referenced throughout this audit was retired in favor of the 2×2 rounded-square grid mark (brass pair on TL/BR diagonal). All mark surfaces — `web-next`/`dev-app` components, `favicon.svg`, desktop Tauri icons, canonical SVG/PNG sources, Paper boards including social cards — now ship the grid mark. The desktop-icon provenance gap flagged in §2 is resolved: icons were regenerated from the grid tile.

## 1. Sources audited

| Source | Coverage |
|---|---|
| Paper file (22 pages, ~40+ artboards) | Pages 01–23: homepage, product/components, onboarding, brand system, mobile, Sorvex Labs, CLI/terminal, motion, website, product screens, mock chrome, app interfaces, interface specs, accessibility, iconography, deck, settings, missing surfaces, desktop completeness, journeys, companion, frontier screens |
| `DESIGN.md` | Repo design contract — **mixed-era**: §Accent/Mark/Type documents current Maritime Instrument v3 (brass `#C9A45C`, K′ mark, Inter + JetBrains Mono); earlier color sections still describe retired teal `#2DD4BF` / zinc palette |
| `docs/design/` | `TOKENS.md` (Paper↔code reconciliation, hash `3cc7b891`), `tokens.json`, `KEELWAY_CANONICAL_DESIGN_SYSTEM.md`, `FRONTIER_BASELINE_AUDIT.md`, `COMPETITOR_PATTERN_MATRIX.md`, `CRITICAL_JOURNEYS.md`, `CHARACTER_ENGINEERING.md`, `SCREEN_INVENTORY.md`, `COMPONENT_INVENTORY.md`, `DESIGN_PROGRAM.md`, `COMPLETENESS_AUDIT.md` |
| Code surfaces | `dev-app/src/styles/tokens.css`, `web-next/src/styles/tokens.css` (generated copy), `web-next/src/app/globals.css`, `web-next/public/favicon.svg`, `desktop/src-tauri/icons/` (ico/png set), Bosun component + 6 SVG stickers in `docs/design/assets/bosun/` |
| Runtime semantics | `core/orchestration/state.py` (16 `TaskState` values), gateway Cedar policy tiers, sha-256 receipt chain, air-gap posture |

## 2. Asset classification

### Approved and reusable
- **Maritime Instrument v3 token set** — canvas `#08090A`, ink `#F4F5F5`, muted `#9BA1A6`, accent brass `#C9A45C` / deep `#A8854A`, success `#6FAE8E`, error `#B0564E`, info `#6F87A3`; Inter + JetBrains Mono; radius 6/10/14. Identical in Paper tokens, `dev-app`, `web-next` (verified `TOKENS.md`).
- **K′ mark geometry** — geometric K + brass prime; live in `favicon.svg`, desktop icons, `components/site/Mark.tsx`. Min sizes documented (lockup 96px, mark 20px).
- **Bosun companion** — full spec (`CHARACTER_ENGINEERING.md`), 16-state machine verified against runtime, shipped dev-app surfaces + gateway CLI parity + 6 sticker SVGs.
- **Frontier screens** — 9 hi-fi artboards (page 23) grounded in real runtime semantics.
- **Critical journeys + canonical DS docs** — merged PRs #365–#368.

### Requires refinement
- **`DESIGN.md`** — internally inconsistent: legacy teal/zinc sections (§Color System, hover/focus prose referencing `--teal-accent`) coexist with the current brass spec. Needs a single-era rewrite; teal values are aliases in code (`--teal-accent: var(--accent)`) so prose is the only stale artifact.
- **Desktop icon set** — `desktop/src-tauri/icons/` exists (32/128/ico/png) but provenance vs. K′ mark not verified; needs regeneration from canonical SVG at required sizes.
- **Paper pages 01–21** — pre-V2 artboards use the same tokens but predate the frontier grammar (attention queue, state-honesty contract, Bosun states). Treat as approved-visual-language, requires conformance pass against `KEELWAY_CANONICAL_DESIGN_SYSTEM.md`.

### Inconsistent
- **Two accent stories in prose** — teal `#2DD4BF` (DESIGN.md early sections, some Paper pages) vs. brass `#C9A45C` (code, tokens, favicon, current Paper tokens). Resolution: **brass is canonical**; teal sections in DESIGN.md are obsolete and must be removed, not aliased.
- **"Sorvex Labs" page (05)** — separate brand territory inside the Keelway file; per V2.0 prompt, no shared public branding across products. Flagged: keep visually quarantined or split to its own file — decision needed.

### Inaccessible (evidence gaps, not known failures)
- No formal WCAG 2.2 AA report exists for Paper artboards (they're design sources, not shipped UI); dev-app has axe coverage on dock surfaces only.
- Paper `get_screenshot` renders are not machine-verifiable in-session — all hi-fi artboards are spec-faithful but lack visual QA sign-off.

### Incomplete
- **Identity system** — RESOLVED in Paper: page **24 - Identity V2** (`p-N-0`): 24.1 mark/lockups/clear-space/misuse, 24.2 platform exports (icon ladder 1024→16, CLI ASCII, social/OG, co-branding). Repo-side export manifest still owed (SVG masters in `docs/design/assets/`).
- **Component state coverage** — `COMPONENT_INVENTORY.md` lists components; no per-component state matrix (hover/focus/active/disabled/destructive/read-only) exists as a deliverable.
- **Screen inventory** — 30 required screens in V2.0 §8 vs. ~15 designed surfaces across pages 10–19 + 23.
- **Website ecosystem** — homepage + product pages exist; security/sovereignty, enterprise, integrations, downloads, docs, changelog, status, community, legal pages undesigned.
- **CLI/TUI** — page 06 + gateway artboards exist; installer branding, update dialogs, error-message system undesigned.

### Missing
- Brand strategy doc (mission/vision/positioning/personas/voice/taglines) — drafted in `BRAND_STRATEGY_V2.md` (this program).
- High-contrast theme tokens (canonical DS specifies dark/light; no HC theme).
- Density preferences, z-index hierarchy, breakpoints tokens (partially in canonical DS, not ratified).
- Implementation traceability matrix (design → code component mapping).
- Accessibility annotations per major interaction.
- `docs/release/*` design sign-off docs.

### Obsolete
- Teal accent values in DESIGN.md early sections (superseded by brass migration note at line ~206).
- Any Paper artboard using teal as *primary* accent where brass is now canonical — conformance pass required.

## 3. Competitive research — distilled

Full pattern extraction lives in `COMPETITOR_PATTERN_MATRIX.md`. V2.0 additions:

| Reference | Verified pattern worth translating | What NOT to copy |
|---|---|---|
| Linear | Keyboard-first command palette, opinionated density, cycle states | Proprietary purple brand language |
| Devin/Cognition | Session-centric agent workspace, inspectable run traces | Cloud-only assumptions — Keelway is local-first |
| Conductor/Capy | Parallel-run grids, workspace/worktree mental model | Their cloud sandbox framing |
| Claude Code / Codex CLI | Terminal as first-class surface, layered help | Single-agent framing |
| Cursor/Zed | Editor-adjacent agent presence, minimal chrome | IDE-coupled UX |
| Raycast | Command palette as product spine | Extension-store consumer feel |
| Vercel/Geist | Geist font discipline, monochrome + single accent, deployment-status clarity | Marketing-site minimalism applied to ops tools |
| LangSmith | Trace/observability grammar | SaaS dashboard density without local-first story |
| Temporal | Workflow canvas semantics, durable execution states | Enterprise-console heaviness |
| Grafana | Telemetry panels, alert grammar | Wall-of-charts defaults |
| Docker Desktop | Local-runtime health surface, onboarding diagnostics | Dashboard clutter |
| 1Password | Trust/permission ceremony design, secret-handling UX | Consumer polish over ops clarity |
| n8n/Dify | No-code builder patterns | Their integration-marketplace visual noise |
| Warp | Modern terminal UX | AI-first repositioning that obscures the tool |

**Keelway's untranslated advantage**: no competitor combines local-first sovereignty + P-10 human approval gates + cryptographic receipt chain + air-gap posture in one coherent visual system. The design language should make *verifiability* the aesthetic — receipts, hashes, gates — not generic "AI dashboard" polish.

## 4. Gap-analysis verdict

The kit is **~60% complete**: token foundation and maritime grammar are ratified and code-verified; Bosun and frontier screens are strong. The V2.0 program's real work is: (a) one-era DESIGN.md rewrite, (b) formal identity board (lockups/variants/clear-space/misuse), (c) per-component state matrix, (d) remaining ~15 priority screens, (e) website ecosystem pages, (f) accessibility + traceability + release docs.

No restart required — preserve maritime v3, extend it.
