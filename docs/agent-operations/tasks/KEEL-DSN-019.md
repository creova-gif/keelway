# KEEL-DSN-019 — Retired-era accent migration: web-console + core/studio → Maritime brass

**Status**: READY_FOR_REVIEW
**Agent**: Devin
**Date**: 2026-12-30
**Branch**: `fix/keel-dsn-019-console-studio-maritime`

## Objective
Close the two era-lag defects found in the KEEL-DSN-018 Phase C audit:
`web-console` (`/console`) and `core/studio` (`/studio`) shipped the
retired Zinc+Teal palette under the new 2×2 brass mark. Migration per
the KEEL-APP-041 precedent (token-level flip, zero component edits).

## Changes
- `web-console/index.html` — `:root` palette → Maritime v3: canvas
  `#08090A`, translucency surfaces/borders (`rgba(255,255,255,.04/.08/.06)`),
  ink `#F4F5F5`, muted `#9BA1A6`, brass accent `#C9A45C`, starboard
  green `#6FAE8E` (open-weight register), port red `#B0564E` (errors),
  warning shares brass per spec. Hardcoded `.nav-tab` background now
  uses `var(--card)`; catalog `<option>` labels updated to the new hexes.
- `core/studio/tailwind.input.css` — `--accent`/`--on-accent` remapped
  in all three theme blocks: dark `201 164 92 / 8 9 10`, light
  `168 133 74 / 255 255 255` (brass-deep, matches dev-app light), hc +
  `prefers-contrast` `201 164 92 / 0 0 0` (brass is 7.6:1 on black per
  DESIGN.md). Semantic `--ok/--warn/--danger` untouched — Studio keeps
  its IDE register; only the retired-era accent moved.
- `core/studio/assets/studio.js` — Monaco `editorCursor` teal →
  `#C9A45C`; accepted-diff badge hardcoded `teal-400` classes → `accent`
  token utilities (+glow rgba → brass). Rejected badge (rose) unchanged.
- `core/studio/index.html` — `accent-teal-400` scrubber →
  `accent-accent`; diff-legend chip teal → accent, label "Accepted
  (Teal)" → "Accepted (Brass)".
- `core/studio/assets/studio.css` — rebuilt via `make studio-css`
  (freshness gate green).
- `core/studio/DESIGN.md` — token table + brand-semantics line updated
  (teal → brass).
- `tests/test_sdk_v1.py` — drift-gate palette assertions updated to
  Maritime values with migration comment.

## Not changed
- `test_platform_persistence_and_enterprise.py` `#2DD4BF` — fixture
  payload round-trip, not a palette assertion.
- Studio `--ok/--warn/--danger`, layout/density tokens — IDE register
  legitimately differs; audit scoped the fix to the accent family.

## Tests executed & evidence
- `make studio-css` rebuild + `make studio-css-check` — fresh
- `pytest tests/test_sdk_v1.py tests/test_studio.py` — 30 passed in 9.50s
  (locked venv)
- Residual grep: zero `2DD4BF`/`45 212`/`15 118 110`/`94 234 212`
  outside fixture data + `docs/design/DESIGN_ARCHIVE.md`
