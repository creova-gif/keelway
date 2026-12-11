# Frontend Architecture — Keelway Dev App

> Program V2.0 deliverable · 2026-12-14 · Verified against `dev-app/` at `feat/app-107-workspace-body`.

## 1. Shape

The interactive product surface is a single-page React 19 + Vite app in `dev-app/`, built to `core/dev_app_dist/` and served by FastAPI at `/app`. It is a **local-first SPA with derived-state routing** — no router framework, no client-side data cache library; all server state is fetched on demand and held in React state.

```
dev-app/src/
├── main.tsx                  # bootstrap: auth exchange, render
├── App.tsx                   # shell composition, view/section state, all handlers (~1000 lines)
├── lib/                      # 30 modules — API clients, routing, types, diagnostics
│   ├── api.ts                # fetch core: token resolution, session exchange, WS connect
│   ├── agentLoopApi.ts       # /v1/agent/* typed client (path allowlist enforced)
│   ├── platform*Api.ts       # per-domain platform clients (12 files)
│   ├── routing.ts            # URL grammar: view/section/settings/task/seq/agent/status/q
│   └── types.ts              # shared domain types
├── components/
│   ├── ui/                   # 7 shared primitives (Button, SemanticBadge, EmptyState, …)
│   ├── shell/                # 8 chrome components (DevAppShell, CommandPalette, TitleBar…)
│   ├── screens/              # 14 IDE-section views (Tasks, Files, Record, Settings…)
│   └── platform/             # 34 unified-platform views (PM, Product, Automation, …)
└── __tests__/                # 34 vitest files, 202 tests
```

## 2. Layering

| Layer | Responsibility | Rule |
|---|---|---|
| `lib/*Api.ts` | Typed fetch wrappers; decode/validate responses; enforce path allowlists | Never fabricate data; throw on contract violation |
| `lib/routing.ts` | Parse/serialize `?view=` grammar; preserve foreign params (token, chrome, companion) | Owned params whitelisted in `OWNED_PARAMS` |
| `App.tsx` | Compose shell + views; own cross-view state (tasks, platform hydration, drawers) | All mutations go through `lib` clients |
| `components/screens` | IDE rail sections (tasks/files/record/settings) | Render props from App; no direct fetch |
| `components/platform` | The 12-view platform rail (home…nocode) | Same pattern; state via `useUnifiedPlatformState` |
| `components/shell` | Chrome: rail, palette, drawers, toasts, status bar | Keyboard map lives in `DevAppShell` |

## 3. Data flow

- **Boot**: `main.tsx` → `bootstrapStudioAuth()` captures `?token=` → sessionStorage → `history.replaceState` strips it → async `POST /v1/auth/session` mints cookie + session token → render.
- **Agent runs**: `App.tsx` polls `GET /v1/agent/runs` (4s) → `SidebarTaskItem[]` → sidebar queue + `TaskQueueView`. Selecting a task fetches `GET /v1/agent/status/{id}` → workspace hydration (live *and* persisted sessions).
- **Platform views**: `useUnifiedPlatformState` hydrates `/v1/platform/*` snapshots on view entry; mutations call real endpoints and rehydrate.
- **Realtime**: WebSocket (cookie-authed after exchange) + SSE `/v1/agent/observe/{id}` for live run streaming.
- **Diagnostics**: `lib/diagnostics.ts` records `route-failure`/`api-failure` events surfaced in-app.

## 4. Routing

Grammar (all optional, unknown params preserved):

```
?view=<12 PlatformViewId>   primary rail view
&section=<tasks|files|record|settings>   IDE rail section
&settings=<9 subsections>   settings deep-link
&task=<id>                  active task (view=ide)
&seq=<n>                    record-ledger selection
&status=&agent=&q=          task-queue facets (queue pane only)
```

`tasksPane` (queue|detail) is derived: prod boots to queue; `?task=` deep-links to detail; explicit filter params hydrate the queue. `popstate` restores both.

## 5. State management

No external store. `App.tsx` holds view state; `useUnifiedPlatformState` holds platform entity state; per-component `useState` for local UI. Cross-tab sync exists (`lib/crossTabSync.ts`, tested by `cross-tab-sync.test.tsx`).

## 6. Build & serving

Vite build → `core/dev_app_dist/` (tracked). 20 JS chunks + 1 CSS; heavy views are lazy chunks (`AgentsWorkspaceView` 148K, `MarketplaceAndDocsViews` 140K, `AutomationAndOpsViews` 112K, `SettingsWorkspace` 100K, entry `index` 532K raw / ~166K gzip). FastAPI serves the dist statically; `MODE==="test"` gates all fixtures.

## 7. Known architectural debts

- `App.tsx` is ~1000 lines and is the composition root for everything — candidate for splitting per-view controllers.
- Polling (4s runs list) rather than push for the queue; SSE exists only for the active run.
- Session token also lives in `sessionStorage` (needed for WS before cookie-only auth); HttpOnly cookie is the primary channel.
