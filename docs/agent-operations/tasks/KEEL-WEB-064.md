# KEEL-WEB-064 — Sorvex Labs illustration pass: instrument-grade visuals

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-04
- **Branch**: `feature/keel-web-064-labs-visuals`

## Objective

Founder feedback: the labs illustrations read as clip-art diagrams, not a
tech company's lab site. Benchmarked cognition.ai (numbered editorial
sections, product proof, leaderboard tables — near-zero decoration) and
anthropic.com (editorial minimalism). Direction: product-proof +
typography over decorative SVG; where figures remain, they must look like
real instrument readouts, not infographics.

## Changes (`web-next/`)

- `src/components/labs/labs-aurora.tsx` — NEW: CSS-only ambient gradient
  field (blurred steel radial washes on the dot grid, 18s drift). The
  standard research-lab hero treatment.
- `src/components/labs/labs-constellation.tsx` — DELETED: node-network
  hero figure replaced by aurora on `/labs` + `/labs/careers`.
- `src/components/labs/labs-figures.tsx` — rewritten:
  - `ResearchGateFigure` → eval-harness console card (window chrome,
    dot-grid, gradient area fill, thinner strokes, "harness: in build")
  - `PostureChainFigure` → receipt-ledger blocks (invariant id + hash
    fragment + chain arrows + "genesis → head: verified")
- `src/app/globals.css` — `labs-aurora*` + `labs-drift` keyframes;
  `.labs-drift` added to the reduced-motion kill list.
- `src/app/labs/page.tsx` — aurora hero; Cognition-style section
  numbering (01–04).
- `src/app/labs/careers/page.tsx` — aurora hero.
- `src/app/labs/research/page.tsx` — "Checkpoint ledger" table
  (Cognition-leaderboard format, honest: bases as reference, adapted
  checkpoints "not yet run" until Phase A/B gates clear).

## Verification

- `npx tsc --noEmit` clean; `npm run build` green
- `next start` smoke: all `/labs*` routes 200; aurora classes + section
  numbers + checkpoint ledger confirmed in served HTML (note: a stale
  next-server on :3999 initially served an old build — killed and
  re-verified on a fresh instance)
