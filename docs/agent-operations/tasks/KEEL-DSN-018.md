# KEEL-DSN-018 — Phase C surface-era audit (Maritime v3 coverage)

**Status**: READY_FOR_REVIEW
**Agent**: Devin
**Date**: 2026-12-30
**Branch**: `docs/keel-dsn-018-surface-era-audit`

## Objective
Verify every shipped UI surface against the Maritime Instrument v3
system (Paper `01M7T488WTKN3AQNQ2K9DB40TN`, hash `f8e761be`) as part of
the portfolio transformation Phase C. Audit-only; no code changes.

## Findings — full detail in `docs/design/SURFACE_ERA_AUDIT.md`
- **C-1**: `web-console` (`/console`, `/web-console`) ships the retired
  Zinc+Teal palette under the new brass mark — half-migrated surface.
- **C-2**: `core/studio` IDE accent is retired teal (`45 212 191`) in
  all three theme blocks; layout tokens legitimately differ, the accent
  family is the stale part.
- **C-3**: ~11 missing §8 screens — already ranked in
  `SCREEN_INVENTORY_V2.md`; no new finding.

## Verified in-sync
dev-app, web-next (full v3 route set), labs register (sanctioned),
honesty markers, studio.css freshness gate.

## Recommended next task
Token-only flip (KEEL-APP-041 precedent): web-console `:root` →
Maritime neutrals + brass; studio `--accent`/`--on-accent` → brass pair
across dark/light/hc. No Paper artboards needed. Owner decision only if
Studio intentionally keeps a distinct accent register.

## Tests executed & evidence
- `ruff`/`mypy`/`pytest` — n/a (docs-only task; evidence is file-cited in
  the audit doc)
- Token values cross-checked against Paper `get_basic_info` token hash
  `f8e761be` on 2026-12-30.
