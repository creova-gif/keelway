# Route Inventory — Keelway Dev App

> Program V2.0 deliverable · 2026-12-14 · Source: `dev-app/src/lib/routing.ts`, `src/lib/types.ts`, `src/App.tsx`.

## URL grammar

```
/app?view=<PlatformViewId>&section=<RailSection>&settings=<SubSection>&task=<id>&seq=<n>&status=<TaskStatus>&agent=<id>&q=<string>
```

All params optional; foreign params (token, chrome, companion, onboarding, dev flags) preserved untouched. Unknown `view` → fallback to `ide` + polite announcement + `route-failure` diagnostic.

## Views (`PlatformViewId`, 12)

| `view=` | Surface | Component |
|---|---|---|
| `home` | Overview | `HomeOverviewView` |
| `ide` | IDE workspace (sections below) | `TasksWorkspace` / `FilesWorkspace` / `RecordAuditLedger` / `SettingsWorkspace` |
| `agents` | Agent roster + builder | `AgentsWorkspaceView` (+ `?agent=` profile) |
| `chat` | Messaging | `ChatWorkspaceView` |
| `pm` | Project management | `PmAndProductViews` |
| `product` | Product workspace | `PmAndProductViews` |
| `automation` | Automation/DAG | `AutomationAndOpsViews` |
| `marketplace` | Extensions/docs | `MarketplaceAndDocsViews` |
| `security` | Security workspace | `SecurityWorkspaceView` |
| `docs` | Documentation | `DocumentationWorkspaceView` |
| `operations` | Ops/cluster/SIEM | `AutomationAndOpsViews` |
| `nocode` | No-code builder | `NoCodeBuilderView` |

## IDE rail sections (`RailSection`)

| `section=` | Pane | Queue↔detail |
|---|---|---|
| `tasks` | Task queue (Paper 25.2) ↔ workspace (25.3) | `tasksPane` state; prod boots to **queue**, `?task=` deep-links to detail, `status=`/`agent=`/`q=` hydrate filters |
| `files` | File explorer + editor + diff | — |
| `record` | Audit ledger + inspector (`?seq=`) | — |
| `settings` | Settings (`?settings=` sub-section) | — |

## Settings subsections (9)

`permissions` · `models` · `governance` · `network` · `appearance` · `labs` · `billing` · `general` · `keyboard`

## Task statuses (6)

`needs_approval` · `running` · `queued` · `ready` · `done` · `failed` — validated against `TASK_STATUS_VALUES` before URL hydration.

## Keyboard routes (not URL)

| Shortcut | Action |
|---|---|
| `F6` / `F6+⇧` | Cycle shell regions (rail → main → review → logs → status bar) |
| `⌘1` / `⌘2` / `⌘3` | Focus rail / main / review drawer |
| `⌘J` | Toggle logs drawer (exec panel) |
| `⌘K` | Command palette |
| `⌘⇧R` | Record section (desktop only) |
| `⌘⇧A` | Jump to pending approval heading (switches to Timeline tab first) |
| `⌘\` | Toggle workspace inspector |

## Non-routable state

`tasksPane`, workspace tab (`timeline|conversation|review|logs`), inspector open, drawer open states, filter facet selections — session state, intentionally not in the URL beyond the documented params.
