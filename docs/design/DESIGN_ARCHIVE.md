# Keelway Design System — Retired Eras Archive

> Historical record only. **Not authoritative.** The live specification is
> `DESIGN.md` (Maritime Instrument v3 + motion + Paper authority model).
> Content below is preserved verbatim from the pre-v3 `DESIGN.md` so earlier
> decisions remain auditable; do not implement from this file.

## Era 1 — Zinc + Teal (pre-2026-11-19)

### Color system (CSS variables) & brand lockup — RETIRED

Keelway previously used a geometric K mark (`M7 5h9v38H7z` and
`M16 26 28 5h9L25.5 27 44 43H32L16 30z`) in the surface's primary foreground
color with a standalone teal dot, paired beside the "Keelway" wordmark.
Standalone app icons and `favicon.svg` placed the `#FAFAFA` geometric K and
`#2DD4BF` dot inside a `#09090B` rounded tile (`rx="11"`).

Dark mode tokens (retired): `--bg-canvas #09090B`, `--bg-surface #121215`,
`--bg-surface-elevated #18181B`, `--border-subtle #27272A`,
`--border-strong #3F3F46`, `--fg-primary #FAFAFA`, `--fg-muted #A1A1AA`,
`--fg-dim #8E8E96`, `--teal-accent #2DD4BF`, `--teal-surface rgba(45,212,191,.12)`,
`--teal-ink #042F2E`, `--amber-alert #E4E4E7`, `--red-danger #F87171`,
`--radius-sm 6px`, `--radius-md 10px`, `--radius-lg 14px`.

Light mode tokens (retired): canvas `#FAFAFA`, surface `#FFFFFF`,
elevated `#F4F4F5`, borders `#E4E4E7`/`#D4D4D8`, ink `#09090B`,
muted `#52525B`, dim `#71717A`, teal `#0F766E`, red `#B91C1C`.

Interaction rules (retired): 150ms hover brightness, `:focus-visible`
`2px solid teal` + 3px offset, `scale(0.99)` press, 44px touch targets,
full `prefers-reduced-motion` honoring. Typography: Inter + JetBrains Mono
(display 800 clamp 2.25–3.75rem, body 15px, code 13px, telemetry badge 11px).
Spacing: 4px modular grid `space-1..8`.

## Era 2 — Website v1.1 "Precision Instrument" (2026-11-19)

Marketing additions: `.kw-display` fluid hero, `.kw-h2`, `.kw-kicker` mono
eyebrow, `py-16 sm:py-24` sections with hairline separation,
`.kw-section-index` mono `NN / LABEL` marker, `.frame-teal-rule` on
interactive cards only, `.kw-reveal` fade-rise gated on reduced-motion,
`--dur-base` settle + ≤3-item stagger. Teal retained as the accent.

## Era 3 — Website v2 "Editorial Precision" (2026-11-19)

Hybrid theme model: default light editorial (`#f6f5f2` paper canvas,
`#141416` ink) with dark product bands (`#09090b`). Near-monochrome accent —
teal removed from CTAs (`.kw-btn-primary` became inverted monochrome);
survived only inside product screenshots and ~2 functional data points.
Chrome budget: no pill badges, no blueprint grid, no glows; hairline
borders default; JetBrains Mono restricted to `kw-fig-label` captions,
code, tabular data. `.kw-display` bumped to `clamp(2.625rem,5.25vw,4.5rem)`
at `-0.045em`. Hero contract: one headline, one subline, one primary CTA +
one text link, one full-width authentic product capture.
