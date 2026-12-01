# KEEL-DSN-011 — Design System 2.0 foundations + component state matrix (V2.0 §6)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `docs/brand-v2-ds2-foundations`
- **Paper source**: file `01M7T488WTKN3AQNQ2K9DB40TN`, page `24 - Identity V2` (p-N-0), artboard `24.3 — Component states matrix` (frame `53W-0`)

## Objective

Deliver V2.0 prompt §6: Design System 2.0 foundations (token architecture, themes, typography, spacing/grid/radius/elevation/focus/iconography/motion/density/breakpoints/z-index) and the complete per-component state matrix required before screen implementation begins.

## What changed

| Deliverable | Location |
|---|---|
| Foundations spec — 3-layer token architecture, theme matrix (dark/light/system/**new high-contrast**), typography audit result (Inter Variable + JetBrains Mono retained; Geist/IBM Plex/Atkinson rejected with rationale), spacing/grid/radius/elevation/focus/iconography/motion/density/breakpoints/`--z-*` scale, token backlog list | `docs/design/DS2_FOUNDATIONS.md` (new) |
| Component state matrix — every component family (actions, inputs, navigation, data display, overlays, workflow/canvas, Bosun, system states) with required states + per-component a11y rules + implementation checklist | `docs/design/COMPONENT_STATES.md` (new) |
| Visual state board — buttons (8 states), inputs (6 states + search/toggle/checkbox/radio), status chips (6 semantics), P-10 approval dialog, system states (empty/loading/error/disconnected) | Paper `p-N-0`, artboard `53W-0` |

## Design decisions

- **High-contrast is specified as required** — V2.0 §6 lists it without "optional"; DS2_FOUNDATIONS §2.1 defines dark/light HC palettes (alpha washes removed → solid borders, brass lightened/deepened for contrast). Flagged in BRAND_STRATEGY_V2 as founder-decision-adjacent; spec proceeds with HC as the target.
- **Typography audit resolves, not re-opens** — Inter Variable stays (consistent across Paper/dev-app/web-next, satisfies §6 preference); monospaced = JetBrains Mono for machine-originated content only.
- **P-10 approval dialog specified as the calmest surface** — deny is NOT styled destructive-red (avoids alarm bias); label carries the weight. Matches the shipped Bosun `awaiting_approval` static-double-ring grammar.
- **Missing tokens deferred to implementation PR** — `--rail-width-collapsed`, density metrics, `--z-*`, HC palette land in `tokens.json` v2 with the first component implementation, per canonical DS §11 change control (tokens + both tokens.css + Paper in one PR).
- **No component code written** — this is spec phase per V2.0 §6/§13 ordering; component specs precede implementation.

## Verification

- Docs-only change; no code paths touched. Paper artboard created via `create_artboard` + `write_html` (3 writes, all returned node trees).
- `git status` — only the two new docs untracked; no stray edits.

## Files

- `docs/design/DS2_FOUNDATIONS.md` (new)
- `docs/design/COMPONENT_STATES.md` (new)
- Paper: `01M7T488WTKN3AQNQ2K9DB40TN` page `p-N-0` artboard `53W-0`

## Next

- §7–9: app shell spec + ~15 priority screens (incl. §9 No-Code Tasks workspace redesign) — next Paper page/artboards
- Founder decisions still open: tagline (recommend "Agents you can prove."), Sorvex quarantine, HC confirm
