# KEELWAY — APPLICATION ROUTE REGISTRY

> **Status**: IMPLEMENTED (KEEL-APP-091)
> **Scope**: `dev-app` unified 12-view application (`/app` — browser and Tauri desktop shell)
> **Mechanism**: `?view=` query-param routing — derived state, zero new runtime dependencies
> (no react-router; state source-of-truth stays in `App.tsx` + `useUnifiedPlatformState`,
> the URL mirrors it via a single sync effect).

## URL grammar

```
/app/?view=<PlatformViewId>&section=<RailSection>&settings=<SubSection>&task=<taskId>&seq=<n>&agent=<agentId>&workspace=<workspaceId>
```

| Param | Values | Owned by router | Notes |
|---|---|---|---|
| `view` | one of 12 `PlatformViewId` | yes | primary view; absent → `ide` default |
| `section` | `tasks\|files\|record\|settings` | yes | IDE left-rail section |
| `settings` | `permissions\|models\|governance\|network\|appearance\|labs\|billing\|general\|keyboard` | yes | serialized only when `section=settings` |
| `task` | `SidebarTaskItem.id` | yes | serialized only when `view=ide` or `view=chat` (task-addressable views) |
| `seq` | positive integer | yes | selected record-ledger sequence number |
| `agent` | `LifecycleAgentItem.id` | yes | open agent profile panel — serialized only when `view=agents` |
| `workspace` | `WorkspaceDirectoryItem.id` | yes | active workspace (drives hydration scope) — serialized only when non-`default` |
| `token`, `chrome`, `companion`, `onboarding` | various | **no** | foreign params — preserved verbatim across every navigation |

## Primary view routes

| Route | View | Title |
|---|---|---|
| `?view=home` | Home overview | `Keelway — Home` |
| `?view=ide` | IDE workspace (default) | `Keelway — IDE` |
| `?view=agents` | Agents | `Keelway — Agents` |
| `?view=chat` | Chat / agent thread | `Keelway — Chat` |
| `?view=pm` | Project Manager | `Keelway — Project Manager` |
| `?view=product` | Product | `Keelway — Product` |
| `?view=automation` | Automation / KFlow | `Keelway — Automation` |
| `?view=marketplace` | Marketplace | `Keelway — Marketplace` |
| `?view=security` | Security / record ledger | `Keelway — Security` |
| `?view=docs` | Documentation | `Keelway — Documentation` |
| `?view=operations` | Operations | `Keelway — Operations` |
| `?view=nocode` | No-Code Builder | `Keelway — No-Code Builder` |

## Contextual deep links (implemented entities only)

| URL | Effect |
|---|---|
| `?view=ide&section=tasks&task=<id>` | IDE tasks rail with `<id>` selected |
| `?view=chat&task=<id>` | Chat thread for task `<id>` |
| `?view=ide&section=settings&settings=<sub>` | IDE settings at sub-section |
| `?view=security&seq=<n>` (or `?view=ide&section=record&seq=<n>`) | record ledger row `<n>` selected |

**Not addressable (no underlying state today — intentional, no fabricated routes):**
execution-run ids, session ids, approval-proposal ids, artifact/log deep links.
Adding addressable state for these is tracked as a remaining gap.

*(KEEL-APP-096: per-agent profile selection is now addressable via `?agent=`.
 KEEL-APP-099: active workspace selection is now addressable via `?workspace=`. KEEL-APP-098: builder-created custom agents persist to localStorage (`keelway.custom-agents`), so their `?agent=` links are stable across reloads.)*

## Behavior contract

- **Refresh-safe**: any reachable nav state round-trips through the URL; remount rehydrates identically.
- **Back/forward**: every user navigation `pushState`s one entry; `popstate` restores view + section + settings + task + seq + agent (absent params → defaults).
- **First mount**: initial URL is normalized via `replaceState` (no phantom history entry on load).
- **Invalid input**: unknown `view` → IDE fallback + polite live-region announcement; non-integer `seq` → ignored + announced; unknown `task` → default task + announced;
unknown `agent` → agent registry + announced + `route-failure` diagnostic; unknown `workspace` → default workspace + announced + `route-failure` diagnostic.
- **No secrets in URLs**: route params carry ids and enum values only; `token` is a bootstrap auth param that is never written by the router.
- **Loopback scope**: these are local deep links; they do not imply shareability across users or hosts.

## Files

- `dev-app/src/lib/routing.ts` — `ROUTABLE_VIEW_IDS`, `isPlatformViewId`, `parseKeelwayRoute`, `applyRouteToUrl`, `routeDocumentTitle`
- `dev-app/src/lib/appStateHelpers.ts` — `readInitialUrlState` (extended: `view`, `task`, `seq`, `agent`, `invalidView`, `invalidSeq`)
- `dev-app/src/components/platform/useUnifiedPlatformState.tsx` — `initialView` option; `agents` initial = persisted customs ∪ seed
- `dev-app/src/lib/customAgents.ts` — localStorage persistence for builder agents; `isKnownAgentId` boot-time pool check
- `dev-app/src/App.tsx` — URL-sync effect (pushState/replaceState), `popstate` restore, `document.title`, invalid-route announcement
- `dev-app/src/__tests__/url-routing.test.tsx` — 11 tests (parse/serialize, deep links, back/forward, refresh remount, invalid-route recovery)
