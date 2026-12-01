# Screen Inventory V2 — §8

> KEEL-DSN-013 · 2026-12-01 · Every §8 screen classified: **LIVE** (implemented in dev-app), **DESIGNED** (hi-fi Paper artboard exists), **SPEC'D** (spec doc exists, no artboard), **MISSING** (nothing yet). Grounded in `PlatformViewId` (12 views), page 23/24/25 artboards, and `docs/design/*` specs.

## Classification key

- **LIVE** — shipped in `dev-app` (React), routed via `?view=`
- **DESIGNED** — hi-fi artboard on Paper pages 23–25
- **SPEC** — written spec in `docs/design/`
- **—** — no artifact yet (gap)

## The 30 §8 screens

| # | Screen | Status | Where / notes |
|---|---|---|---|
| 1 | Installation & first launch | **—** | Tauri first-run exists (chrome, APP-090) but no designed onboarding flow beyond `OnboardingModal` (Bosun-equipped). Needs artboard. |
| 2 | Runtime setup & diagnostics | **LIVE+SPEC** | `doctor` CLI + runtime health in status bar; diagnostics view partial. Needs dedicated artboard. |
| 3 | Workspace creation | **—** | `?workspace=` deep links + persistence shipped (APP-099/100); no creation-flow design. |
| 4 | Agent command center | **DESIGNED** | 23.1 Control Room + AgentsWorkspaceView LIVE |
| 5 | Agent registry | **LIVE** | AgentsWorkspaceView; profile panels per agent (APP-096 `?agent=`) |
| 6 | Agent creation wizard | **—** | NoCodeBuilderView is idea→blueprint, not a guided wizard. Gap. |
| 7 | No-code agent builder | **LIVE+SPEC** | NoCodeBuilderView LIVE; §9 workspace spec'd (25.2/25.3) |
| 8 | Visual workflow editor | **DESIGNED** | 23.5 Workflow Canvas (node graph); KFlow panels LIVE |
| 9 | Tasks workspace | **DESIGNED** | 25.2 queue + 25.3 workspace (SPEC: NO_CODE_TASKS_V2) |
| 10 | Task details | **DESIGNED** | 25.3 inspector + timeline |
| 11 | Execution monitor | **DESIGNED** | 23.3 Monitoring Room |
| 12 | Agent sessions | **—** | Chat view LIVE but no session-list design. Gap. |
| 13 | Multi-agent orchestration | **—** | 23.6 Parallel Runs partial; orchestration map missing. |
| 14 | Human approval queue | **DESIGNED** | 23.1 attention queue + 23.2 pending approvals + 25.3 inline gate |
| 15 | Logs & traces | **DESIGNED** | 23.3 receipt tape + FlightTapeDebuggerPanel LIVE |
| 16 | Model & provider config | **—** | Settings→models exists; no dedicated config-screen design. Gap. |
| 17 | Tools & MCP integrations | **—** | McpInspectorPanel LIVE; no designed surface. Gap. |
| 18 | Skills library | **—** | No view exists. Gap (roadmap-labeled). |
| 19 | Plugin/marketplace | **LIVE** | MarketplaceAndDocsViews |
| 20 | Schedules & triggers | **—** | Automation views partial; no schedule designer. Gap. |
| 21 | Resource & cost monitoring | **DESIGNED** | 23.1 stat cards + cost ledger LIVE; dedicated cost screen gap |
| 22 | Security & permissions | **DESIGNED** | 23.2 governance + SecurityWorkspaceView LIVE |
| 23 | Audit history | **LIVE** | Record audit ledger (security view) |
| 24 | Local runtime health | **DESIGNED** | 23.4 offline/trust + status bar spec |
| 25 | Settings | **LIVE** | 8 subsections routed (`?section=`) |
| 26 | Notifications | **SPEC** | Toast system shipped (DSN-006); notification center undesigned |
| 27 | Help & documentation | **LIVE** | DocumentationWorkspaceView |
| 28 | Error recovery & offline | **DESIGNED** | 23.4 + COMPONENT_STATES §8 + error boundaries (APP-092) |
| 29 | Desktop update experience | **—** | Tauri updater not wired; no design. Gap. |
| 30 | Account & remote management | **—** | Explicitly planned-only per KEEL-PROD-044 (account service designed, not built) — design as "planned" labeled surface |

## Score

| Status | Count |
|---|---|
| LIVE | 9 (#4 partial, 5, 7 partial, 19, 23, 25, 27, + partials) |
| DESIGNED | 10 (#4, 8, 9, 10, 11, 14, 15, 21 partial, 22, 24, 28) |
| SPEC only | 3 (#2, 26, + shell/tasks specs) |
| **MISSING** | **8** (#1, 3, 6, 12, 13, 16, 17, 18, 20, 29, 30 → really ~11 gaps)** |

## Priority order for remaining artboards (page 25)

Gaps ranked by journey criticality (CRITICAL_JOURNEYS.md J1–J7):

1. **25.4 — First launch & onboarding** (J1) — install → runtime setup → first workspace → first agent
2. **25.5 — Agent creation wizard** (J7) — guided, progressive disclosure, ends at governed agent
3. **25.6 — Model & provider configuration** (J5) — BYOM, tiers, air-gap implications per provider
4. **25.7 — Agent sessions** (J3/J4) — session list + live session detail
5. **25.8 — Approval queue dedicated view** (J3) — consolidated pending decisions across agents/tasks
6. **25.9 — Tools & MCP integrations** (J5) — capability grants × MCP servers matrix
7. **25.10 — Notification center** (J4) — toasts promoted to persistent center
8. **25.11 — Schedules & triggers** (J7) — cron/trigger designer
9. **25.12 — Skills library** (J7) — browsable skill cards (labeled roadmap if unshipped)
10. **25.13 — Update & account surfaces** (J6) — desktop updater dialog + planned account page (explicitly labeled)

Screens already DESIGNED on page 23 do not get duplicates; where a §8 item maps to an existing view without artboard (settings subsections, marketplace), a single "surface spec" row in IMPLEMENTATION_TRACEABILITY.md suffices rather than 12 near-identical artboards.
