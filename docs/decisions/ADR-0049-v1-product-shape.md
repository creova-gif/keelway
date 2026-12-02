# ADR-0049 — v1.0 product shape: downloadable local-first app + cloud webapp

**Status**: Accepted · **Date**: 2026-12-14 · **Task**: founder direction (frontend-v2 program)

## Context

Founder direction (2026-12-14): Keelway is **not** a beta product — the target
is the full application. Distribution is two-sided:

1. A **downloadable desktop tool** users install on their machine.
2. **Cloud services** consumed through a **webapp with sign-in/sign-out**.

And a hard constraint: the product must be **local-design-first** — fully
functional with no connection or poor connectivity (airplane travel,
field work, restricted networks). Cloud is an enhancement layer, never a
prerequisite.

## Decision

1. **v1.0, not beta.** The release bar is the full product: desktop
   installer + webapp + local runtime, not an MVP slice. "Beta" language is
   retired from ROADMAP Phase 2; gates are v1.0 release gates.
2. **Local-first is the architecture, not a mode.** Per ADR-0047 the local
   FastAPI+SQLite runtime is the single execution engine; the desktop app
   is a Tauri shell over `dev_app_dist` with the runtime as sidecar. Every
   v1.0 feature must degrade gracefully to Mode A (local only) — cloud
   features enhance, never gate.
3. **Two distribution surfaces, one identity model.** Desktop install and
   webapp share the three-domain identity model (machine token / provider
   credential / Keelway account). Signing into the webapp enables Mode B/C
   capabilities (hosted inference, sync, org admin); signing out returns
   the install to Mode A with all local state intact
   (`docs/product/PRODUCT_OPERATING_MODES.md`).
4. **Offline-capable by invariant.** No v1.0 surface may hard-require
   connectivity: agent runs, approvals, receipts, audit, and file work all
   execute locally; cloud calls are queued/degraded with honest UI states
   (the frontend-v2 zero-demo work already enforces this honesty rule).
5. **Competitive benchmarking is a release gate.** Before v1.0 ships, the
   product is benchmarked against comparable tools (agentic IDEs, local
   model runners, sovereign AI platforms) across the dimensions in
   `docs/audits/frontend-v2/COMPETITIVE_ENGINEERING_RESEARCH.md`, with
   results published as evidence — not marketing claims.

## Consequences

- ROADMAP Phase 2 relabeled from "(Beta)" to v1.0 scope; the pre-beta
  checklist becomes the v1.0 release gate list.
- Desktop packaging moves from "feasibility-only" to a committed v1.0
  deliverable (Tauri bundling, signing, sidecar lifecycle — see
  `docs/audits/frontend-v2/DESKTOP_PACKAGING.md` gaps).
- Mode C (cloud execution) is pulled into v1.0 scope via the webapp; it
  was previously gated behind Mode-D identity work — sequencing noted in
  PRODUCT_OPERATING_MODES.
- New workstream: benchmark harness + published comparison matrix.

## Alternatives considered

- *Cloud-first webapp only* — rejected: violates sovereignty positioning
  and the offline/poor-connectivity requirement.
- *Desktop-only, no cloud* — rejected: founder wants cloud services via
  webapp sign-in; Mode B/C are already designed.
- *Keep "beta" framing* — rejected: misrepresents the release bar and
  confuses the checklist gates.
