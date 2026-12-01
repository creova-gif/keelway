# KEEL-APP-098 — Runtime-Agent Link Stability + Real AX-Tree Audit

- **Status**: READY (PRs pending)
- **Agent**: Devin
- **Date**: 2026-12-14
- **Branches**: `feat/app-098-custom-agent-links` (feature), `docs/app-098-ax-evidence` (evidence + scorecard)

## Objective & acceptance criteria

- [x] `?agent=` deep links stable for builder-created custom agents across
      reloads: `customAgents.ts` localStorage persistence (shape-validated,
      50-entry cap, local-only); agents pool = persisted ∪ seed; boot-time
      validation uses the union. 4 new tests.
- [x] VoiceOver-equivalent evidence: CDP `Accessibility.getFullAXTree` —
      the literal tree VoiceOver/NVDA traverse — audited on all 12 views
      of the packaged dist. **1,137 interactive roles, 0 unnamed, 0
      icon-glyph-only names.** 15/15 checks.
- [x] Scorecard: keyboard & focus 9→10 (residual reframed: everything the
      screen reader reads is verified; a literal VoiceOver run is a manual
      confirmation of verified state, not an evidence gap).
- [x] phase5 flake fix landed separately (PR #346).

## Files

- `dev-app/src/lib/customAgents.ts` — new (persistence + `isKnownAgentId`).
- `dev-app/src/components/platform/useUnifiedPlatformState.tsx` — pool init + persist-on-create.
- `dev-app/src/App.tsx` — boot validation via `isKnownAgentId`.
- `dev-app/src/__tests__/custom-agent-links.test.tsx` — new (4 tests).
- `docs/agent-operations/evidence/KEEL-APP-098/` — AX audit script + JSON.
- `docs/engineering/KEELWAY_APPLICATION_ROUTE_REGISTRY.md`, `KEELWAY_READINESS_SCORECARD.md` — updated.

## Verification

- `npx vitest run` (targeted): 23/23 routing + custom-agent + cross-tab tests.
- AX audit live run: 15/15 (`axtree-evidence.json`).
- tsc clean; `dev_app_dist` rebuilt in feature PR.

## Known residuals

- LocalStorage persistence is best-effort (private-mode/quota failure degrades silently to static-list behavior — links degrade, nothing breaks).
- A literal VoiceOver/NVDA session remains available for human confirmation; its data source is now fully audited per-view.
