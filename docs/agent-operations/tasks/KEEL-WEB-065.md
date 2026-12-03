# KEEL-WEB-065 — Labs hero: governed agent-loop figure

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-04
- **Branch**: `feature/keel-web-065-labs-agent-loop`

## Objective

Founder feedback: after the aurora replaced the constellation, the labs
hero lost its focal illustration. Restore a figure — but one that shows
agentic AI and Keelway's actual system, not decoration.

## Changes (`web-next/`)

- `src/components/labs/labs-figures.tsx` — new `AgentLoopFigure`
  export: console-card instrument showing the governed run loop
  `agent.plan → policy.gate → human.gate (P-10) → receipt.seal`, with
  animated dash flow and an `audit.recorder` return arc ("approved and
  denied both seal"). Gates get accent top-bars. aria-hidden,
  `labs-dash`/`labs-pulse` keyframes, reduced-motion safe.
- `src/app/labs/page.tsx` — hero becomes `lg:grid-cols-[1fr_1.15fr]`
  with the figure beside the copy (stacks below on small screens);
  aurora + dot grid remain as backdrop.

## Verification

- `npx tsc --noEmit` clean; `npm run build` green (31 routes)
- `next start` smoke: `/labs` 200, all loop node labels in served HTML
