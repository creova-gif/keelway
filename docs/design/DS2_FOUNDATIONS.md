# Keelway Design System 2.0 — Foundations

> KEEL-DSN-012 · 2026-12-01 · Extends `KEELWAY_CANONICAL_DESIGN_SYSTEM.md` (v1, PR #368). v1 grammar is unchanged; this doc adds the missing foundation layers required by V2.0 §6.

## 1. Token architecture (three layers)

```
primitive  →  semantic  →  component
(raw palette)  (role tokens)  (per-component aliases)
```

- **Primitives** live in `tokens.json` `color.*` — raw hex/alpha values, theme-agnostic.
- **Semantic** tokens are the only values components may reference: `--canvas`, `--surface`, `--surface-elevated`, `--ink`, `--muted`, `--dim`, `--rule`, `--rule-strong`, `--accent`, `--accent-deep`, `--accent-wash`, `--accent-ring`, `--success`, `--warning` (=accent), `--error`, `--info`.
- **Component tokens** (e.g., `--btn-primary-bg`) are reserved for cases where a component needs a value no semantic token covers; they must alias a semantic token, never a primitive.

## 2. Themes

| Theme | Status | Notes |
|---|---|---|
| Dark (default) | ✅ canonical | canvas `#08090A`, all v1 tokens |
| Light | ✅ in code | brass-deep `#A8854A` accent, `--dim` exception `#8a9096` on marketing (content-bearing captions need AA) |
| System | ✅ | `prefers-color-scheme` in web-next; desktop follows OS |
| **High contrast** | 🆕 required | see §2.1 |

### 2.1 High-contrast theme (new)

Target: WCAG 2.2 AAA-adjacent for text, all non-text ≥3:1. Forced-colors (Windows HC) must remain legible — never rely on alpha washes.

| Token | Dark HC | Light HC |
|---|---|---|
| `--canvas` | `#000000` | `#FFFFFF` |
| `--surface` | `#0A0A0A` + `1px #6B7280` border | `#FFFFFF` + `1px #4B5563` border |
| `--ink` | `#FFFFFF` | `#000000` |
| `--muted` | `#D1D5DB` | `#1F2937` |
| `--accent` | `#F5C86B` (brass lightened for contrast) | `#8A6420` (brass deepened) |
| `--error` | `#FF8A80` | `#B3261E` |
| `--success` | `#7DD3A8` | `#1E6B45` |
| Focus ring | `3px solid var(--accent)` + 1px canvas gap | same |

Rules: alpha washes (`--surface`, `--accent-wash`) are **removed** in HC — replaced by solid borders. Bosun states keep glyph-shape differentiation; color becomes redundant reinforcement, never sole carrier.

## 3. Typography

**Audit result (per V2.0 §6):** Inter Variable retained — it is the canonical sans across Paper, dev-app, web-next, and satisfies the "prefer Inter Variable" directive. JetBrains Mono retained for machine-originated content (receipts, IDs, commands, metrics, state names). Rejected: Geist (no variable axis advantage over Inter here, would break token parity), IBM Plex Sans (redundant with Inter), Atkinson Hyperlegible (excellent legibility but stylistically foreign to maritime instrument grammar; revisit only if user testing demands it).

| Role | Family | Weight | Size (reference 1440) | Notes |
|---|---|---|---|---|
| Display/hero | Inter | 640 | `clamp(2.75rem,5.5vw,4.75rem)` | marketing only |
| H1 | Inter | 640 | 28–32px | product |
| H2 | Inter | 640 | 20–22px | |
| H3 | Inter | 620 | 15–16px | |
| Body | Inter | 400–500 | 13–14px product / 17px marketing `.kw-body` | |
| Label/kicker | JetBrains Mono | 400 | 11px, +0.14em, uppercase | eyebrows, `FIG`, section indices |
| Data/code | JetBrains Mono | 400–500 | 12–13px | receipts, hashes, commands |

**Rules:** no weight <400 for content text; no size <11px; `letter-spacing` never negative below −0.02em on body; all fonts bundled locally (no CDN in product); system fallbacks `system-ui` / `ui-monospace`; text scaling to 200% must not clip (verify per-screen).

## 4. Spacing, grid, radius

- **Spacing scale** (existing, keep): `--space-xs 8 · sm 14 · md 24 · lg 40 · xl 56 · 2xl 80`. Product density uses 12–16px gaps inside panels; marketing uses the full scale.
- **Grid**: 4px base unit; product content max-width 1440 reference, fluid below; rail fixed 200px (collapsible to 56px icon rail — new token `--rail-width-collapsed`).
- **Radius**: `--r-control 6` (buttons/inputs/chips) · `--r-panel 10` (cards/panels/tables) · `--r-tile 14` (marketing only) · pill radius only for status chips.
- **Dividers**: `--rule` hairlines only; `--rule-strong` for card borders and focus-adjacent rules. No filled separator bars.

## 5. Elevation

Border + wash, not shadow (v1 rule stands). Modal/drawer elevation = `surface-elevated` + `rule-strong` + optional `0 8px 24px rgb(0 0 0 / 40%)` scrim-shadow **only** for overlay layers (modals, drawers, palette) — never for cards.

## 6. Focus & interaction

- `:focus-visible` = `2px solid var(--accent)` + `3px` offset on canvas; inside inputs, `border-color: var(--accent)` + `box-shadow: 0 0 0 3px var(--accent-ring)`.
- HC theme: focus ring becomes `3px solid var(--accent)` with canvas-colored outer gap (guaranteed separation).
- No `outline: none` without a replacement. Focus must be visible in every theme.

## 7. Iconography

- **Set**: Lucide-only for chrome (already enforced by KEEL-DSN-004); Bosun SVG family for companion; 2×2 grid mark SVG for brand (K′ retired, KEEL-WEB-066).
- Sizes: 14px inline, 16px rail/nav, 20px toolbar, 24px empty states. Stroke 1.5–2px, round caps — matches Lucide defaults.
- Status never icon-alone: icon + text label (canonical grammar).
- No emoji as icons anywhere (Paper rule and product rule).

## 8. Motion

Unchanged from v1 §7: transform/opacity only, ≤300ms, `cubic-bezier(0.22,1,0.36,1)`, WAAPI one-shot acknowledgment allowed, `prefers-reduced-motion` kills all animation (static glyph + color + text carries state). **Addition**: theme transitions cross-fade colors over 150ms max; no theme "wipe" effects.

## 9. Density & breakpoints

| Density | Row height | Control height | Use |
|---|---|---|---|
| Comfortable (default) | 36px | 32px | marketing-adjacent, onboarding |
| Compact | 28px | 28px | tables, log viewers, monitoring |
| Dense | 24px | 24px | audit history, receipt tape |

Density is a user preference (`Settings → Appearance`), persisted; never auto-switches on window size.

| Breakpoint | Layout |
|---|---|
| ≥1280px | full shell: rail + sidebar + workspace + optional inspector |
| 1024–1279px | rail collapses to 56px icons; inspector overlays |
| <1024px | rail becomes bottom tab bar (mobile monitoring companion scope) |

## 10. Z-index hierarchy

```
--z-base: 0
--z-sticky: 10        (top bar, rail)
--z-dropdown: 100     (menus, popovers, tooltips)
--z-drawer: 200       (side drawers, inspector overlay)
--z-modal: 300        (dialogs, command palette)
--z-toast: 400        (max 3 stacked, top-right — DSN-006 spec)
--z-bosun-pip: 500    (picture-in-picture companion, user-draggable)
```

## 11. Missing-token backlog (to ratify in tokens.json v2)

`--rail-width-collapsed`, density metrics, `--z-*` scale, HC palette, `--motion-*` duration tokens. These are specified here; token-file update lands with the first component implementation PR, not before (per v1 §11 change control).
