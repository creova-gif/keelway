# KEEL-APP-102 — Per-view copy/jargon audit (dev-app user-facing strings)

**Status**: QUEUED
**Agent**: Unassigned (filed by Devin, KEEL-APP-101 autoplan CEO review finding F1)
**Date**: 2026-11-30
**Blocks**: Must be filed before the KEEL-APP-101 design-conformance PR merges —
filed, not necessarily completed.

## Objective
The "vibecoded" diagnosis (KEEL-APP-101 plan) has two halves: visual
composition — covered by APP-101 scopes B/C — and **jargon-as-UI**: internal
vocabulary surfaced directly to users across the dev-app's 12 views. Audit
every view's user-facing strings, inventory jargon/internalism, and downgrade
or rewrite terms that an enterprise operator should never see.

## Scope
- Enumerate user-facing strings per view (all 12 platform views + shell chrome,
  empty states, error boundaries, settings).
- Classify each flagged string: internal-id leak (`digest <hex>`,
  `prompt:p-14`, `tool_list`, seq/step enumerations), engineering jargon
  (`rehydrate`, `nonce`, `diagnostic`, `route-failure`), or acceptable
  domain vocabulary (`air-gap`, `sovereignty`, `flight recorder` — retained
  where it is product language, not implementation leak).
- Rewrite/downgrade per classification; keep diagnostics copy in the
  diagnostics surface (that surface is for engineers by design).

## Acceptance criteria
- [ ] Per-view string inventory committed as an audit table (view × string ×
      classification × action).
- [ ] Internal-id leaks rendered as user copy are removed or demoted
      (APP-101 Scope C already covers agents-card `digest`/step rows — this
      task covers the remaining views).
- [ ] Zero accessible-name regressions: AX-tree sweep stays 0 unnamed AND
      accessible names unchanged where DOM text is retained (same acceptance
      as APP-101 Scope C).
- [ ] `npx tsc --noEmit` clean; `npx vitest run` green; dist rebuilt.
- [ ] Baseline PNGs re-captured for changed views (`capture.mjs` runbook).

## Affected files
- `dev-app/src/views/*.tsx`, `dev-app/src/App.tsx`, settings/empty/error copy.
- `dev-app/src/styles/*.css` for demotion styling where copy is kept in DOM.
- Evidence: `docs/agent-operations/evidence/KEEL-APP-102/`.

## Security / privacy
- Autonomy Tier 2 (Governed): dev-app source edits + test/build runs only.
- Diagnostics strings may retain engineering vocabulary — the diagnostics
  surface is explicitly engineer-facing; only user-facing views are audited.
