# KEEL-APP-091 — URL routing: deep links, history, refresh-safe state

## Status: READY_FOR_REVIEW

P0 item from the enterprise-readiness sprint (msg: "enterprise ready vs
Linear/Devin/Antigravity"). Implements coherent URL routing for all 12
primary views with zero new dependencies — the URL is derived state; React
state remains the single source of truth.

- `dev-app/src/lib/routing.ts` (new): `PlatformViewId` guard, route
  parse/serialize (`view`, `section`, `settings`, `task`, `seq`), owned-param
  whitelist so `token`/`chrome`/`companion`/`onboarding` survive navigation,
  `routeDocumentTitle` per view.
- `appStateHelpers.readInitialUrlState` extended to parse view/task/seq and
  flag `invalidView`/`invalidSeq`.
- `useUnifiedPlatformState` accepts `initialView`.
- `App.tsx`:
  - URL-sync effect — pushState on every user navigation (rail, palette,
    keyboard, programmatic handlers all covered), replaceState to normalize
    on first mount (no phantom entry).
  - `popstate` restores view + section + settings + task + seq; absent
    params fall back to defaults (deterministic URL↔state mapping).
  - `document.title` = `Keelway — <view>`.
  - Invalid input recovery: unknown view → IDE + live-region announcement;
    bad seq ignored + announced; unknown task → default task + announced.
- Deep links limited to *implemented* entities: `view`, `task` (ide/chat),
  `seq` (record ledger), `section`/`settings`. No fabricated routes for
  agent-profile/run/session ids (tracked in the registry doc).
- `syncWorkspaceUrlParams` removed — URL writes are owned exclusively by
  the sync effect (replaces the old replaceState-only, section-scoped sync,
  which produced no history entries).
- `core/dev_app_dist` rebuilt (Tauri `frontendDist` must carry the router).

Evidence: tsc clean; `url-routing.test.tsx` 11/11 (parse/serialize, all-12
deep link, task/settings deep links, invalid-view fallback, history
pushState + back/forward replay via popstate, remount refresh-safety);
full dev-app suite 160/160 (one pre-existing test updated: second render
now needs a fresh-boot URL since view state is refresh-safe). Registry:
`docs/engineering/KEELWAY_APPLICATION_ROUTE_REGISTRY.md`.

Bundle impact: main chunk 528 → 539.6 kB uncompressed (+11 kB router).
