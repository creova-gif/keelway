<!-- gstack: design-md-format=legacy-keep -->
# Keelway Design System & Interface Specification
<!-- Keelway Sovereign Developer Infrastructure Design System -->

> **Single-era spec (V2.0 audit fix, 2026-12-01).** This file now carries only
> the current Maritime Instrument v3 system. Retired eras (Zinc+Teal,
> Precision Instrument, Editorial Precision) are preserved verbatim in
> `docs/design/DESIGN_ARCHIVE.md` for audit history — do not implement from it.

## Design Philosophy

Keelway's interface reflects its engineering ethos: **Local-First, Deterministic, Sovereign, and Calm.**

- **Calm Utility over AI Theater:** Avoid decorative gradients, floating purple blobs, pulsing dots, and bouncy cartoon easings. Every pixel serves developer focus and code comprehension.
- **Monaco & Code First:** Developers live in code. Syntax highlighting, terminal output, and AST diffs are the core visual anchors.
- **Radical Transparency:** Hardware telemetry (Unified Memory VRAM, local model parameters, flight tape count, Git commit SHA) is always visible, reassuring the developer that computation remains sovereign.

---

## 1. Maritime Instrument — "Ship's bridge at night" (2026-11-19, current)

Supersedes all earlier color systems, mark lockups, and theme models.
Flat ink on dark chart paper. Depth comes from hairline rules and
fog-lift surfaces — **no gradients, no glows, no decorative shadows, no
textures**. Approved on the Paper board `Keelway — v3 Brand Kit & Homepage`;
V2.0 identity work continues on pages 24–27 of the same file
(`01M7T488WTKN3AQNQ2K9DB40TN`).

### Canvas & ink — dark native (no light mode on marketing surfaces)
- `--canvas #08090a` instrument black. Surfaces are translucency steps
  (`--fog-4`, `--fog-8`), never solid grays.
- `--rule rgba(255,255,255,.06)` hairlines are the only borders.
- `--ink #f4f5f5` (17.4:1 AAA), `--muted #9ba1a6` (7.0:1 AA),
  `--dim #5d6268` (3.5:1 — decorative captions only, never body/nav).

### Accent — binnacle brass
- `--brass #c9a45c` (7.6:1 AA) replaces teal entirely. Brass is a material,
  not decoration: the mark's accent pair, primary CTAs, recommended/selected
  states, and sealed/awaiting instrument states. ~4 uses per view, max.
- `--brass-deep #a8854a` hover/active. Warning shares brass.
- Semantic: starboard green `#6fae8e` success, port red `#b0564e` error,
  flag blue `#6f87a3` info. Color never carries meaning alone — always
  paired with a text label or icon.

### Mark — 2×2 grid
- Primary mark is a 2×2 rounded-square grid (KEEL-WEB-066 — supersedes
  the retired K′ prime): brass pair on the TL/BR diagonal, neutral pair
  on TR/BL. Surfaces: `web-next/src/components/site/mark.tsx`,
  `dev-app/src/components/ui/BrandMark.tsx` (lockup | mark-only | tile
  variants, assemble/breathe motion), `favicon.svg`, canonical SVG + PNG
  sources in `docs/design/assets/brand/`. Same geometry family as the
  Sorvex Labs mark (flag-blue accent instead of brass).
- Canonical geometry: `viewBox 0 0 28 28`; four 11×11 rects `rx 2.5` at
  (1.5,1.5) (15,1.5) (1.5,15) (15,15). Accent squares fill
  `var(--accent)`; neutral squares fill `var(--mark-neutral)` with a
  1px `var(--mark-neutral-stroke)` border.
- Wordmark "Keelway" in Inter 700, sentence case — never all-caps or
  letter-spaced. Min sizes: lockup 96px, mark alone 20px.

### Type — Inter + JetBrains Mono
- `.kw-display` `clamp(2.75rem,5.5vw,4.75rem)` weight 640 `-0.045em` —
  hero H1 only. `.kw-h1/.kw-h2/.kw-h3` 640/640/620.
- Mono is instrument labeling: `.kw-label` (11px, +0.14em, uppercase) for
  eyebrows/`FIG`/section indices, `.kw-data` for IDs/hashes/code. Never
  for prose or headlines.

### Components
- `.kw-btn`: primary brass/ink (hover `--brass-deep`), secondary hairline
  (`--fog-8` hover), tertiary `.kw-link`. Disabled 40%. Focus-visible =
  3px `--brass-ring` — never removed.
- `.kw-input` hairline; focus = brass border + 15% ring; error = port.
- `.kw-chip` mono pills per semantic (brass/green/red/blue).
- `.kw-card` fog-4 + hairline, radius 10; `.kw-figure` hairline-strong +
  `kw-figcap` mono caption. Brass border reserved for recommended cards.
- Motion: `.kw-rise` fade-rise, CSS-only, gated on
  `prefers-reduced-motion: no-preference` (also gates smooth scroll).

### Route set (v3)
`/`, `/about`, `/product`, `/pricing`, `/changelog`, `/contact`,
`/sign-in`, 404 — plus `/feed.xml`, `/sitemap.xml`, `/robots.txt`,
`/manifest.webmanifest`. Legacy paths 301 to live equivalents
(`next.config.ts`); removed pages stay recoverable in git history.

### Page contracts
- Home: eyebrow → "Agents that answer to you." → subline → 2 CTAs →
  `FIG 0.1` real app capture → 3 hairline columns (YOUR HARDWARE /
  YOUR POLICY / YOUR RECORDS) → install line → footer.
- Product: "One platform. Three instruments." → Gateway / Policy /
  Flight recorder cards → `FIG 1.x` captures.
- Pricing: "Priced like a ledger." → canonical 5-tier (Community $0,
  BYOM $15, Pro $29 brass-recommended, Team $49, Enterprise VPC row),
  0% token markup noted.
- Changelog: "The logbook, public." releases on hairline rows.
- Contact: "Talk to a human." form → drafted GitHub issue (no invented
  mailbox). Sign-in: mark + magic-link stub + SSO/GitHub (preview-gated).
- 404: port-red `ERR 404 — off the chart` → "isn't on the tape."

---

## 2. Motion — "Servo, not theatre" (codified 2026-11-22)

Shared choreography between website (`globals.css`) and dev-app
(`dev-app/src/styles/tokens.css` + tailwind `duration-*/ease-*` utilities). Approved on
Paper kit page 07.

### Tokens
- Durations: `--dur-snap` 80ms (press/hover), `--dur-fast` 140ms
  (chips/toggles/tooltips), `--dur-base` 220ms (panels/tabs/toasts),
  `--dur-slow` 380ms ceiling (modals/drawers/entrances).
- Easings: `--ease-settle` `cubic-bezier(.16,1,.3,1)` entrances;
  `--ease-state` `(.65,0,.35,1)` toggles; `--ease-release` `(.7,0,.84,0)`
  exits. No springs, no bounce.

### What moves
- Route/tab → brass underline slides (`kw-navlink`, `.kw-underline`).
- Seal/approval → element lands (`kw-land` 220ms settle) + single 380ms
  `kw-seal-ring` binnacle pulse.
- Modal/drawer/palette → `kw-fade-in` 380ms fade only, never scale.
- Chart/tape bar → `kw-draw` scaleX draw-on, once.
- The homepage `ControlPlaneFigure` gate panel is a live demo: Allow once /
  Deny / ↺ replay transition the chip, step, and receipt states in place —
  denials seal to the tape the same as approvals.

### What never moves
- No spinners/shimmer (`.kw-skeleton` static blocks), no looping pulses,
  no scroll reveals beyond `kw-rise` first-paint, no cursor effects.
- Reduced motion: every duration collapses via the existing guards; state
  still lands so meaning survives.

---

## 3. Paper Design is the canonical visual workspace (2026-11-22)

**Keelway's UI/UX is designed in
[Paper](https://app.paper.design/file/01M7T488WTKN3AQNQ2K9DB40TN) first, then
implemented.** This document remains the engineering specification; the Paper
file is the visual source of truth.

### Authority split (owner-ratified, KEEL-DSN-001)

- **Paper wins**: chrome, layout, visual system, component styling, spacing,
  typography, color application.
- **Code wins**: honesty markers (`EXAMPLE DATA`, `[Simulated]`, `Locked`,
  `No counter yet`, sealed/verified provenance), ARIA contracts, RBAC gates,
  backend wiring, state truth. A design that conflicts with a behavioral
  contract is implemented *with* the contract, not instead of it.
- **Never implemented from Paper**: states the backend cannot produce, data
  the API cannot supply, or removal of honesty/audit affordances.

### Working rules

- Screens are artboarded in Paper and reviewed via `get_screenshot`
  checkpoints before implementation.
- Implementation values come from `get_jsx` / `get_computed_styles` — never
  estimated from screenshots.
- `docs/design/` holds the program doc, screen inventory, and canonical
  `tokens.json` registry; drift between Paper and code is tracked there.
- Tokens: `docs/design/TOKENS.md` documents the reconciliation — Paper and
  code agree on all core values; shell geometry, density, motion durations,
  diff colors, and the light theme remain code-authoritative.
- V2.0 handoff package: `docs/design/IMPLEMENTATION_HANDOFF.md`,
  `docs/design/tokens.v2.json`, `docs/design/assets/brand/` (canonical
  mark SVG sources + PNG export ladder).

See: `docs/design/DESIGN_PROGRAM.md`, `docs/design/SCREEN_INVENTORY.md`,
`docs/design/DESIGN_ARCHIVE.md`, `docs/design/TOKENS.md`,
`docs/design/tokens.json`.
