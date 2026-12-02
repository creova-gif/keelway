# KEEL-APP-114 — Notification center drawer (artboard 25.20, traceability backlog #9b)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `feature/keel-app-114-notification-center`
- **Design source**: Paper artboard **25.20 — Notifications center** (page 25, `p-O-0`), `IMPLEMENTATION_TRACEABILITY.md` §2 row "25.20 Notifications" + §3 item 9, `ACCESSIBILITY_V2.md` ("in-app notification center is the accessible fallback")

## Objective

Ship the notification center surface: a persistent, locally-stored feed of real in-app events behind a status-bar "Alerts" button — the accessible fallback for OS-level notifications — without fabricating a server-side feed that doesn't exist.

## What changed

| File | Change |
|---|---|
| `dev-app/src/lib/notifications.ts` | **New** (~170 lines). Persistent notification store: `NotificationItem` (kind/title/detail/ISO timestamp/read/target), localStorage persistence (`keelway.notifications.v1`, cap 100 newest-first, corrupt-payload tolerant), `pushNotification`/`markNotificationRead`/`markAllNotificationsRead`/`clearNotifications`, `useNotifications` via `useSyncExternalStore`, `recordToastNotification` bridge (toast tone → kind), `NotificationTarget` union (`approvals` / `view` / `task`). |
| `dev-app/src/lib/toasts.ts` | `pushToast` now also calls `recordToastNotification` — every ephemeral toast lands in the persistent center (type-only import of `ToastTone`; no runtime cycle). |
| `dev-app/src/components/shell/NotificationCenterDrawer.tsx` | **New** (~260 lines). Right-side `role="dialog"` drawer: header (title + unread badge + Mark all read + Close), filter chips (All/Unread/Approvals/Errors/System), scrollable item list (kind glyph, title, detail, relative timestamp, unread dot, whole-row click → mark read + open target), honest footer ("Stored locally in this browser — no server-side notification feed in this build"), Clear all, Esc-to-close, focus-on-open, empty states per filter. |
| `dev-app/src/components/shell/DevAppShell.tsx` | New props `notificationsOpen`/`defaultNotificationsOpen`/`onToggleNotifications`/`onOpenNotificationTarget`; uncontrolled-open state mirroring the logs drawer; "Alerts" button in the status bar with unread-count badge + sr-only label; drawer rendered as right-side sibling (hidden on mobile companion); **three real event feeds**: runtime-health transitions (unreachable→error, degraded→system, recovery→success — boot `checking→ok` not notified), API errors (deduped identical signature within 60s), approval-queue growth (increases only, initial mount is baseline). |
| `dev-app/src/App.tsx` | `handleOpenNotificationTarget` maps targets to existing navigation (`approvals`→tasks pane approvals queue, `view`→platform view, `task`→task detail); passed to `DevAppShell`. |
| `dev-app/src/__tests__/notifications-center.test.tsx` | **New** — 10 tests: store persistence/cap/read-state/clear, toast bridge kind mapping, drawer list+filters+axe, target click → mark-read + callback, mark-all/clear, Esc close, shell bell badge + drawer open + target routing. |
| `core/dev_app_dist/` | Rebuilt via `npm run build`. |

## Design decisions

- **Drawer, not a 13th rail view**: notifications are cross-cutting chrome, not a workspace — matches the Logs drawer / review drawer shell pattern and the ACCESSIBILITY_V2 "accessible fallback" framing. `PlatformViewId`/`ROUTABLE_VIEW_IDS` untouched.
- **Honest feed**: there is no `/v1/notifications` endpoint. Every item is recorded from a real observed event — toast emissions, runtime-health probe transitions, `ApiRequestError`s, approval-count deltas — and the drawer footer states the local-only persistence plainly.
- **Persistence**: localStorage (same pattern as diagnostics/workspace links) so the center survives reload; capped at 100, validated on hydrate.
- **Dedup discipline**: API errors dedupe by `path:status:kind` within 60s; health notifications fire only on state transitions; approval notifications fire only on count increases — no polling-loop floods.
- **`fg-muted` not `fg-dim`** for all drawer text (contrast rule from KEEL-WEB-059).

## Verification

- `npx tsc --noEmit`: clean
- `npx vitest run src/__tests__/notifications-center.test.tsx`: 10/10 pass (incl. axe WCAG 2.2 AA)
- `npx vitest run` (full suite): **257/257 pass** (38 files)
- `npm run build`: success; dist rebuilt

## Known risks / notes

- Notification history is **per-browser** (localStorage) — multi-device sync does not exist; the footer says so.
- Health/api-error feeds live in `DevAppShell`, so they only record while the shell is mounted (always true in the app; tests that render the shell without clearing the store can observe carryover — tests clear in `beforeEach`).
- `recordToastNotification` fires for *every* toast including test-emitted ones; no severity filtering beyond tone→kind mapping.
- Remaining backlog #9 surfaces: marketplace honest-state alignment, help/docs refinement, mobile companion.

## Next

- Traceability §3 item 9 remainder: marketplace alignment, help/docs browser (25.21), mobile companion (C3)
- Traceability §3 item 4: receipt-joined timeline — still blocked on PR #384 data layer
