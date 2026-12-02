# Performance Benchmarks — Frontend V2

> Program V2.0 deliverable · 2026-12-14 · Method: production `vite build` artifact analysis +
> code-path review. **No Lighthouse/WebPageTest run yet** — runtime metrics below are
> build-artifact and architectural, not field data. That gap is documented, not hidden.

## Bundle (measured, `core/dev_app_dist/` @ APP-107)

| Metric | Value |
|---|---|
| Total dist size | 1.3 MB |
| JS chunks | 20 files, 1,257,464 bytes raw / ~349 KB gzip (all chunks) |
| Entry `index-*.js` | 544,545 B raw / **165,971 B gzip** |
| CSS `index-*.css` | 34,112 B raw / 7,912 B gzip |
| Largest lazy chunks | `AgentsWorkspaceView` 148K · `MarketplaceAndDocsViews` 140K · `AutomationAndOpsViews` 112K · `SettingsWorkspace` 100K |
| Tasks surface | `TasksWorkspace` 36K + `TaskQueueView` 12K (lazy) |

**Assessment**: entry bundle is moderate for an SPA; heavy views correctly code-split (each platform view is its own chunk, loaded on navigation). No barrel-import bloat detected — `lib/*Api.ts` modules split per domain.

## Runtime architecture (reviewed)

| Path | Cost | Note |
|---|---|---|
| Task queue | `GET /v1/agent/runs` every **4s** while queue visible | Polling, not push — fine at local scale; consider SSE invalidation if run count grows |
| Workspace hydration | one `GET /v1/agent/status/{id}` per selection | No polling loop on detail — events via SSE `/v1/agent/observe/{id}` |
| Platform views | snapshot fetch on view entry + post-mutation rehydrate | No background refetch — stale-while-revalidate not implemented |
| WS | single connection, cookie-authed | Reconnect logic in `api.ts` |
| Rendering | React 19, no memoization audit | `TasksWorkspace` ~1350 lines re-renders on tab/inspector toggle — acceptable, flagged |

## Not yet measured (gaps)

| Metric | Status |
|---|---|
| LCP / INP / CLS (Core Web Vitals) | ❌ No Lighthouse run — local-first app, field data N/A; lab run pending |
| Time-to-interactive on cold load | ❌ Not measured |
| API latency percentiles | ❌ Not measured (local FastAPI, expected <10ms) |
| Memory footprint over long sessions | ❌ Not measured — SSE stream + 4s poll could accumulate |
| Render performance on 100+ task queue | ❌ Not stress-tested |

## Quick wins identified

1. **Queue polling → SSE**: subscribe to run-list invalidation instead of 4s poll (backend already streams per-run events).
2. **`TasksWorkspace` split**: extract Timeline/Inspector/Composer into sub-components to cut re-render scope.
3. **Platform view prefetch**: hover-prefetch lazy chunks on rail hover.
4. **Lighthouse CI job**: add `lhci` against the verify-keelway stack for regression gating.

## §22 gate status

No performance gate in §22 beyond usability — **bundle is production-reasonable**; runtime metrics pending lab measurement.
