# KEEL-APP-102 — Per-view copy/jargon audit (dev-app user-facing strings)

**Status**: READY_FOR_REVIEW
**Agent**: Devin
**Date**: 2026-12-01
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
- [x] Per-view string inventory committed as an audit table (view × string ×
      classification × action) — `docs/agent-operations/evidence/KEEL-APP-102/copy-jargon-audit.md` (17 rows).
- [x] Internal-id leaks rendered as user copy are removed or demoted — six
      edits: supervise dry-run `prompt:` parenthetical, scaffold `digest`
      segment, profile `prompt:` prefix, profile digest relabel
      (`manifest sha256:`), vault "12-byte GCM nonce" feedback, vault
      "12-byte random nonce" hint.
- [x] Zero accessible-name regressions — DOM text retained except two inline
      id fragments whose canonical homes are the profile panel and audit
      ledger; no aria-label/accessible-name changes.
- [x] `tsc --noEmit` clean; `vitest run` green (32 files / 197 tests);
      `vite build` clean; `core/dev_app_dist` rebuilt.
- [x] Baseline PNGs re-captured for changed views — `capture.mjs` run on
      packaged dist (12/12, gap gate 0px); agents.png pixel-identical to
      baseline (all edits are interaction-gated surfaces); home/chat diffs
      ≤0.01% proven nondeterministic across two runs and reverted to HEAD.

## Affected files
- `dev-app/src/views/*.tsx`, `dev-app/src/App.tsx`, settings/empty/error copy.
- `dev-app/src/styles/*.css` for demotion styling where copy is kept in DOM.
- Evidence: `docs/agent-operations/evidence/KEEL-APP-102/`.

## Security / privacy
- Autonomy Tier 2 (Governed): dev-app source edits + test/build runs only.
- Diagnostics strings may retain engineering vocabulary — the diagnostics
  surface is explicitly engineer-facing; only user-facing views are audited.
