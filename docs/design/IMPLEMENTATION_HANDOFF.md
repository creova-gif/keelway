# Keelway V2.0 — Implementation Handoff Package

> Design-to-code package index. Everything the frontend team needs is either in this directory or in the Paper file. Version: **DS 2.0 / Brand V2.0** — see changelog §6.

## 1. Package contents

| Deliverable | Location | Format |
|---|---|---|
| Brand guidelines | `docs/design/BRAND_STRATEGY_V2.md` + identity artboards Paper `p-N-0` | MD + editable Paper |
| Design tokens (JSON) | `docs/design/tokens.v2.json` | JSON — primitives + semantic + component layers |
| CSS custom properties | `dev-app/src/styles/tokens.css` + `web-next/src/styles/tokens.css` (generated) | CSS vars — source of truth, synced via `make tokens-sync` |
| Typography spec | `docs/design/DS2_FOUNDATIONS.md` §4 | MD — Inter Variable + JetBrains Mono, bundled, OFL |
| Component specs | `docs/design/COMPONENT_STATES.md` + `DS2_FOUNDATIONS.md` §5 | MD — variants, states, a11y per family |
| Screen inventory | `docs/design/SCREEN_INVENTORY_V2.md` | MD — LIVE/DESIGNED/SPEC/MISSING |
| Interaction specs | `docs/design/APP_SHELL_V2.md`, `NO_CODE_TASKS_V2.md`, screen artboards 25.x | MD + Paper |
| State diagrams | Bosun 16-state map (Paper page 22-F), `CHARACTER_ENGINEERING.md` | Paper + MD |
| User journeys | `docs/design/CRITICAL_JOURNEYS.md` (J1–J7) | MD |
| Accessibility annotations | `docs/design/ACCESSIBILITY_V2.md` | MD — WCAG 2.2 AA per surface |
| Design→code traceability | `docs/design/IMPLEMENTATION_TRACEABILITY.md` | MD |
| Brand asset manifest | §3 below + `docs/design/assets/bosun/` | SVG/PNG exports |
| Editable design source | Paper file `01M7T488WTKN3AQNQ2K9DB40TN` | Pages 22–27 |
| Developer checklist | §4 below | MD |

## 2. How to implement (order)

1. **Tokens first**: port `tokens.v2.json` deltas into `dev-app/src/styles/tokens.css` (add HC theme, `--z-*`, density). Run `make tokens-sync && make tokens-check`.
2. **Shell**: implement `APP_SHELL_V2.md` — unified status bar, consolidate `PlatformWorkspaceBar`, demote journey bar.
3. **Task queue**: new Level-1 view per `NO_CODE_TASKS_V2.md` + 25.2/25.3.
4. **P-10 queue**: aggregate pending gates per 25.9; keep per-decision semantics.
5. **Screens**: follow `IMPLEMENTATION_TRACEABILITY.md` §3 priority order.
6. **Website**: re-skin `web-next` per W1–W4; **do not build pricing (W5) until approved**.
7. **A11y**: run `ACCESSIBILITY_V2.md` §3 checklist on every UI PR.

## 3. Brand asset manifest

| Asset | Source | Exports |
|---|---|---|
| 2×2 grid mark / wordmark | `web-next/public/favicon.svg` geometry (canonical); editable sources in `docs/design/assets/brand/` | `keelway-mark.svg`, `keelway-wordmark.svg`, `keelway-app-icon.svg`, `keelway-avatar.svg` + mono/inverted variants; PNG ladder `brand/png/` (16–1024 icon, 200–800 avatar, mark/wordmark); favicon + desktop icons already shipped |
| Bosun companion | `dev-app/src/components/Bosun.tsx` + `docs/design/assets/bosun/` | 6 state SVGs (idle/planning/executing/awaiting-approval/completed/failed) |
| App icons | Paper 24.2 spec (1024→16 ladder) | macOS .icns / Windows .ico / Linux .png — shipped, generated from the 2×2 grid tile (KEEL-WEB-066) |
| CLI/TUI ASCII | `keelway companion` (gateway repo) + Paper E/F boards | Text glyph — no asset file needed |
| OG/social template | Paper 24.2 spec | 1200×630 template |

## 4. Developer implementation checklist

- [ ] `tokens.v2.json` ↔ `tokens.css` parity verified (`make tokens-check` green)
- [ ] High-contrast theme selectable in Settings (25.19)
- [ ] Status bar shows runtime/provider/vault truth — no per-view duplicate badges
- [ ] Task queue filters sync to URL; deep links `?task=` still work
- [ ] Timeline merges plan+receipts+conversation+gates chronologically; P-10 inline
- [ ] No bulk-approve anywhere; every decision writes a receipt
- [ ] Egress posture labeled before provider connect; secrets never in plaintext UI
- [ ] Offline state: read-only + disabled-with-reason, Bosun honestly dimmed
- [ ] axe clean + keyboard walkthrough J1–J7 + 200% zoom pass per `ACCESSIBILITY_V2.md`
- [ ] Website: no fake logos/testimonials/claims; pricing hidden until approved
- [ ] Every UI PR cites its artboard/spec in the description

## 5. Design system versioning

- **v2.0 (this package)**: Maritime Instrument tokens, 2×2 grid mark (supersedes K′, KEEL-WEB-066), Bosun, DS2 foundations, screens 25.x, website W.x, CLI/desktop C.x.
- **v1.x (legacy)**: teal/zinc `DESIGN.md` prose — **obsolete**; content moved verbatim to `docs/design/DESIGN_ARCHIVE.md` (2026-12-01). `DESIGN.md` is now single-era Maritime Instrument.
- Changelog rule: any token/semantic change bumps minor version, updates `tokens.v2.json` + `tokens.css` + this manifest in the same PR.

## 6. Changelog

| Version | Date | Change |
|---|---|---|
| 2.0.1 | 2026-12-16 | Mark supersession: K′ → 2×2 grid mark across code, assets, and Paper social cards; `DESIGN.md` §Mark rewritten to canonical grid geometry |
| 2.0 | 2026-12-01 | Full V2.0 program: identity, DS2 foundations, shell/tasks specs, 25 screen artboards, website + CLI/desktop boards, a11y + traceability + this handoff |
| 1.x | prior | Maritime v3 tokens + Bosun v1 shipped in code; teal/zinc DESIGN.md sections retired |

## 7. Founder decisions (updated 2026-12-16)

1. ~~**Tagline**~~ **RESOLVED**: "Your agents. Your infrastructure." — founder-approved and shipped sitewide (KEEL-WEB-060).
2. ~~**Sorvex Labs page**~~ **RESOLVED**: dedicated `/labs` section shipped with steel-accent scope and own chrome (KEEL-WEB-059/061/063/064/065; connection spec on Paper page 28.5).
3. **Pricing (W5)**: concept only; no implementation until approved. *(still open)*

## 8. Paper node index (file `01M7T488WTKN3AQNQ2K9DB40TN`)

### Page 25 - Screens V2 (`p-O-0`)

| Artboard | Node |
|---|---|
| 25.1 App shell regions | `57F-0` |
| 25.2 Task queue | `5AK-0` |
| 25.3 Task workspace + timeline | `5DR-0` |
| 25.4 First launch & onboarding | `5GF-0` |
| 25.5 Agent creation wizard | `5HS-0` |
| 25.6 Model & provider config | `5JD-0` |
| 25.7 Agent sessions | `5L3-0` |
| 25.8 Multi-agent orchestration | `5MY-0` |
| 25.9 Approval queue (P-10 inbox) | `5OE-0` |
| 25.10 Logs & traces | `5QG-0` |
| 25.11 Agent registry & command center | `5SC-0` |
| 25.12 Visual workflow editor | `5UF-0` |
| 25.13 Tools & MCP integrations | `5UG-0` |
| 25.14 Skills library | `5UH-0` |
| 25.15 Schedules & triggers | `5UI-0` |
| 25.16 Cost & resource monitoring | `5UJ-0` |
| 25.17 Audit history | `5UK-0` |
| 25.18 Runtime health | `5UM-0` |
| 25.19 Settings | `5UN-0` |
| 25.20 Notifications center | `5UO-0` |
| 25.21 Help & documentation | `5UL-0` |
| 25.22 Error recovery & offline | `5Y9-0` |
| 25.23 Desktop update experience | `6AS-0` |
| 25.24 Marketplace & account | `6I9-0` |
| 25.25 Agent command center | `6ZQ-0` |

### Page 26 - Website V2 (`p-P-0`)

| Artboard | Node |
|---|---|
| W1 Homepage | `5UP-0` |
| W2 Platform overview | `5UQ-0` |
| W3 Security & sovereignty + enterprise | `5UR-0` |
| W4 Docs, downloads & spec board | `5US-0` |
| W5 Pricing (CONCEPT — pending approval) | `5UT-0` |

### Page 27 - CLI & Desktop V2 (`p-Q-0`)

| Artboard | Node |
|---|---|
| C1 CLI identity & help | `5UU-0` |
| C2 Desktop chrome per OS | `5UV-0` |
| C3 Mobile monitoring companion | `5UW-0` |
