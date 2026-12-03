# KEEL-APP-112 — Settings reorganization: grouped nav + danger zone (artboard 25.19, traceability backlog #7)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `feature/keel-app-112-settings-reorg`
- **Design source**: Paper artboard **25.19 — Settings** (page 25, `p-O-0`), `IMPLEMENTATION_TRACEABILITY.md` §2 row "25.19 Settings" + §3 item 7, `ACCESSIBILITY_V2.md` danger-zone contract (`role="group"` + heading "Danger zone", visually AND semantically separated)

## Objective

Reorganize the flat 9-section settings nav into concern-based groups per artboard 25.19, and add the missing Danger zone surface — destructive actions only, each behind an armed two-step confirm, never a fabricated "factory reset".

## What changed

| File | Change |
|---|---|
| `dev-app/src/lib/types.ts` | `"danger"` added to `SettingsSubSection` union. |
| `dev-app/src/lib/appStateHelpers.ts` | `"danger"` added to `isSettingsSubSection` guard — `?settings=danger` deep links validate. |
| `dev-app/src/components/screens/settings/navigation.tsx` | New `SETTINGS_NAV_GROUPS` (Agents & Models / Governance & Security / Workspace / Plan & Labs / **Danger zone**); `SettingsSubNav` renders `role="group"` per cluster with group labels, danger-toned last group (`text-danger`, `border-s-danger` active state, `bg-danger-subtle` hover). `SETTINGS_SUB_SECTIONS` flat list kept (all labels unchanged — existing tests and mobile companion nav unaffected). |
| `dev-app/src/components/screens/settings/SettingsDangerPanel.tsx` | **New panel** (~220 lines). Two actions only: **Revoke all approval rules** (fetches live `GET /v1/approvals/rules`, armed two-step confirm, `Promise.allSettled` per-rule revoke, partial-failure keeps + reports survivors, `role="status"` outcome, `role="alert"` fetch error) and **Reset appearance & accessibility preferences** (theme→dark, contrast→standard, density→default, locale→en-US, reduce-motion→off — workspace data untouched). Explicit "no factory reset in this build" footnote. Controlled/uncontrolled `scopedRules` contract mirrors `SettingsPermissionsPanel`; `fetchRulesFn`/`revokeRuleFn` injectable. |
| `dev-app/src/components/screens/SettingsWorkspace.tsx` | `danger` render branch wired with `controlledScopedRules`/`handleUpdateRules`; new `handleResetPreferences` invokes the five existing preference handlers (theme/contrast/density/locale/reduce-motion) so document attrs + callbacks stay single-sourced. Keyboard branch made explicit (was the fallthrough `else`). |
| `dev-app/src/__tests__/settings-danger-zone.test.tsx` | **New** — 9 tests: grouped nav labels/groups + danger-last + axe; workspace `defaultSubSection="danger"` renders semantic group; revoke-all two-step + count + `onUpdateScopedRules([])`; partial-failure keeps failed rule; cancel revokes nothing; empty state disables + "no standing rules"; fetch failure → `role="alert"`; reset two-step fires `onResetPreferences` once. |
| `core/dev_app_dist/` | Rebuilt via `npm run build`. |

## Design decisions

- **Grouping is presentational, not routing**: `?settings=` values are unchanged — every existing deep link (`?settings=permissions`, etc.) resolves identically; only the nav chrome clusters items. `SETTINGS_SUB_SECTIONS` flat array retained for anything iterating all sections.
- **Danger zone = last group, own tone**: per ACCESSIBILITY_V2 the zone is separated visually (danger border/text tokens, `bg-danger-subtle` sections) AND semantically (`role="group" aria-label="Danger zone"` wrapping `role="group"`-labelled sections with `<h3>` headings). Nav group and panel group share the accessible name intentionally — tests disambiguate via `closest()`.
- **Only real actions offered**: revoke-all maps to the existing per-rule revoke endpoint; preference reset reuses the five existing handlers. No delete-workspace/delete-tape/vault actions exist in the API, so none are rendered — the footnote states this plainly rather than faking a button.
- **Armed two-step, not modal**: consistent with the app's confirm patterns; armed state flips the button to `primary` + "Confirm …" label with a Cancel sibling, and disarms on success.

## Verification

- `npx tsc --noEmit`: clean
- `npx vitest run src/__tests__/settings-danger-zone.test.tsx`: 9/9 pass
- `npx vitest run src/__tests__/settings-and-app.test.tsx src/__tests__/files-record-settings.test.tsx src/__tests__/url-routing.test.tsx`: 51/51 pass (existing nav-label assertions unaffected)
- `npx vitest run` (full suite): **239/239 pass** (36 files)
- `npm run build`: success; dist rebuilt

## Known risks / notes

- Revoke-all is **workspace-scoped** (rules live in `.keelway/` of the active workspace) — copy says so explicitly; there is no cross-workspace or global revoke.
- The danger panel fetches rules itself when `scopedRules` is uncontrolled; when the workspace passes controlled rules it shares state with the Permissions panel (same `handleUpdateRules` sink), so a revoke here reflects there on next visit.
- Density/contrast/theme prefs reset through the same handlers as the Appearance panel — persistence (localStorage/backend) behavior is whatever those handlers already do; no new persistence path was added.

## Next

- Traceability §3 item 8: Website re-skin (token swap + copy audit; Sorvex Labs quarantine decision still gates one page)
- Traceability §3 item 9: New surfaces — skills library, marketplace, help/docs, notifications center, mobile companion
