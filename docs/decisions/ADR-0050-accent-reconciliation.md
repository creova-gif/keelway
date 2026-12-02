# ADR-0050 — Accent reconciliation: binnacle brass is the single product accent

**Status**: Accepted · **Date**: 2026-12-14 · **Task**: frontend-v2 queue item 3

## Context

Three sources appeared to conflict on the product accent:

1. **Paper Rev-4 / `docs/design/tokens.json`** — brass `--accent #C9A45C`
   canonical; teal scale removed; warning *is* accent (maritime v3).
2. **`dev-app/src/styles/tokens.css`** — already migrated (KEEL-APP-075):
   `--accent #c9a45c`; `--teal-*`/`--attn-ochre`/`--status-warning` are
   `var(--accent)` aliases; Tailwind teal scale removed; ~245 call sites
   migrated. `design-conformance.test.tsx` enforces no retired teal
   literals outside a BrandMark allowlist.
3. **`DESIGN.md`** — contains BOTH specs: §1–§7 "Monochrome Zinc + Single
   Teal" (`--teal-accent #2DD4BF` for CTA/focus ring) and §8 "Maritime
   Instrument" (2026-11-19, Paper-approved): "`--brass #c9a45c` replaces
   teal entirely", mark is `K′` (K + brass prime). §8 explicitly
   supersedes §1/§7 where they conflict.
4. **`docs/product/PRODUCT_STRATEGY.md` §3** — still said "Primary Accent:
   Keelway Teal (`#14b8a6`)" — stale on hue AND hex (a third teal value
   not used anywhere in code).

## Decision

1. **Brass `#C9A45C` (hover/active `#A8854A`) is the single product
   accent** across all surfaces — CTAs, focus rings, selected states,
   warning/attention. This ratifies the existing code state; no visual
   change results.
2. **Teal `#2DD4BF` is retired as a UI accent.** It survives only as:
   - CSS custom-property *aliases* (`--teal-accent` etc.) that resolve to
     `var(--accent)` — naming debt, tracked in TOKENS.md, removable when
     call sites are renamed;
   - the standalone app-icon/favicon tile dot literal in `BrandMark.tsx`
     (allowlisted by `design-conformance.test.tsx`) — a legacy brand
     asset pending a brand decision on whether the K′ brass prime
     replaces it in raster icons.
3. **`PRODUCT_STRATEGY.md` §3 is corrected** to brass (this change).
   `DESIGN.md` §1–§7 remain as superseded history per §8's own
   supersession clause — no rewrite.

## Consequences

- The "accent conflict" item in the release checklist is closed; the
  only residual is the BrandMark icon-tile teal dot, which is a brand
  asset decision, not a token conflict.
- New UI work uses `accent`/`accent-subtle`/`accent-ink` Tailwind
  utilities only; `design-conformance.test.tsx` already fails the build
  on teal literal regressions.
- If the brand later adopts the K′ brass prime in raster icons, the
  BrandMark allowlist entry is removed and teal leaves the codebase
  entirely.

## Alternatives considered

- *Keep teal as CTA accent* — rejected: contradicts Paper Rev-4, the
  shipped token migration, and DESIGN.md §8; would re-fragment three
  surfaces.
- *Teal for brand mark only, brass for UI* — partially adopted: the
  wordmark mark already renders `var(--accent)`; only the raster icon
  tile retains the teal literal, pending the brand decision above.
