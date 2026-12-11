# Design System Implementation — Frontend V2

> Program V2.0 deliverable · 2026-12-14 · Sources: `DESIGN.md`, `docs/design/{TOKENS,DESIGN_PROGRAM,SCREEN_INVENTORY,COMPONENT_INVENTORY}.md`, `docs/design/tokens.json`, Paper file `01M7T488WTKN3AQNQ2K9DB40TN` (25 artboards, page `p-O-0`).

## Two design languages — and which wins where

| Source | Palette | Type | Status |
|---|---|---|---|
| `DESIGN.md` (canonical KDS) | Monochrome zinc + single teal `#2DD4BF` | system stack | Binding for all surfaces unless a Paper artboard ratifies otherwise |
| Paper V2 file (APP-101 ratified) | Dark canvas `#08090A`, brass accent `#C9A45C`, Inter + JetBrains Mono | Inter + JetBrains Mono | Approved target for the 25-screen V2 program |

**Resolution rule used in this program**: Paper artboards are the approved spec for the screens they cover (task queue 25.2, workspace 25.3, onboarding §13, etc.); `DESIGN.md` remains canonical for everything else. Where they conflict on accent color, the Paper token set was ratified in APP-101 — flag for a future ADR reconciling the two.

## Token layers

- `docs/design/tokens.json` + `TOKENS.md`: 3-layer tokens (primitive → semantic → component), motion (`--dur-*`, `--ease-*`, reduced-motion guard), focus-visible ring.
- `dev-app` consumes via CSS custom properties; `tokens-and-badges.test.tsx` + `design-conformance.test.tsx` enforce token/badge usage.

## Paper 25-artboard conformance (post APP-106/107)

| Artboard | Status |
|---|---|
| 25.2 Task queue | ✅ Shipped — header, ⌘F search, status/agent facets w/ counts, dense table, URL-synced filters, honest empty states |
| 25.3 Workspace + timeline | ✅ Shipped — header (back link, status pill, Retry), tab strip (Timeline/Conversation/Review/Logs), ⌘\ inspector (Task/Dependencies/Artifacts/History), ⌘J exec panel hint, P-10 gate card on Timeline |
| §13 onboarding journey | ⚠️ Wizard exists and is real (live drill verified: skills 14/14, seatbelt ✓) — not yet remediated to Paper spec |
| Remaining ~22 artboards | 📋 Mapped in `UX_AUDIT.md`; P1/P2 backlog |

## Component coverage

`docs/design/COMPONENT_INVENTORY.md` (KDS census) + this program's `COMPONENT_INVENTORY.md` (view-level). Shared primitives in `components/ui/` (7) + Radix behaviors; everything else view-local. `FilterBar`, `SemanticBadge.badgeKindForTaskStatus`, `EmptyState` are the main shared composites added/used by this program.

## Gaps

- Accent-color reconciliation (teal KDS vs brass Paper) needs an ADR.
- No automated visual-regression (screenshot diff) gate — conformance is test-assertion + manual.
- Light theme exists (`ThemeMode` incl. `light`/`system`) but Paper spec is dark-first; contrast audit pending per theme.
