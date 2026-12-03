# Keelway — Final Screen Inventory (V2 consolidation)

> Consolidates `SCREEN_INVENTORY_V2.md` (§8 classification) with frontier pages 10–19 + V2 pages 23–27. Statuses: **LIVE** (implemented), **DESIGNED** (Paper artboard exists), **SPEC** (repo spec doc exists), **MISSING** (no design or code).

## Application surfaces (dev-app, 12 PlatformViewIds)

| # | Screen | Inventory class | Paper | Spec |
|---|---|---|---|---|
| 1 | Install & first launch | DESIGNED | 25.4 | — |
| 2 | Runtime setup & diagnostics | DESIGNED | 25.18, 25.22 | — |
| 3 | Workspace creation | DESIGNED | 25.4 (step 3) | — |
| 4 | Agent command center | DESIGNED | 25.25 | — |
| 5 | Agent registry | DESIGNED | 25.11 | — |
| 6 | Agent creation wizard | DESIGNED | 25.5 | — |
| 7 | No-code agent builder | LIVE+DESIGNED | 25.5, existing p-A | NO_CODE_TASKS_V2 |
| 8 | Visual workflow editor | DESIGNED | 25.12 | — |
| 9 | Task queue (Level 1) | SPEC | 25.2 | NO_CODE_TASKS_V2 |
| 10 | Task workspace + timeline | LIVE+DESIGNED | 25.3 | NO_CODE_TASKS_V2 |
| 11 | Execution monitor | DESIGNED | 23.3, 25.10 | — |
| 12 | Agent sessions | DESIGNED | 25.7 | — |
| 13 | Multi-agent orchestration | DESIGNED | 25.8 | — |
| 14 | Human approval queue (P-10) | DESIGNED | 25.9 | — |
| 15 | Logs & traces | DESIGNED | 25.10, 25.17 | — |
| 16 | Model & provider config | DESIGNED | 25.6 | — |
| 17 | Tools & MCP integrations | DESIGNED | 25.13 | — |
| 18 | Skills library | DESIGNED | 25.14 | — |
| 19 | Marketplace | DESIGNED | 25.24 | — |
| 20 | Schedules & triggers | DESIGNED | 25.15 | — |
| 21 | Cost & resource monitoring | DESIGNED | 25.16 | — |
| 22 | Security & permissions | DESIGNED | 23.2, 25.11 | — |
| 23 | Audit history | DESIGNED | 25.17 | — |
| 24 | Runtime health | DESIGNED | 25.18 | — |
| 25 | Settings | DESIGNED | 25.19 | — |
| 26 | Notifications | DESIGNED | 25.20 | — |
| 27 | Help & documentation | DESIGNED | 25.21 | — |
| 28 | Error recovery & offline | DESIGNED | 25.22, 23.4 | — |
| 29 | Desktop update experience | DESIGNED | 25.23, C2 | — |
| 30 | Account & remote management | DESIGNED | 25.24 | — |

**Result: 30/30 §8 screens have a design or live implementation. 0 MISSING.** Screens marked LIVE also have V2 redesign artboards; implementation deltas tracked in `IMPLEMENTATION_TRACEABILITY.md` §3.

## Frontier screens (page 23, journeys J3–J7)

| Artboard | Screen | Journey |
|---|---|---|
| 23.1 | Control Room | J3 |
| 23.2 | Agent Governance | J5 |
| 23.3 | Monitoring Room | J4 |
| 23.4 | Offline & Trust States | J6 |
| 23.5 | Workflow Canvas | E/KFlow |
| 23.6 | Parallel Runs | J3 |
| 23.7 | Workspace & Worktrees | J3 |
| 23.8 | Incident Replay | J4 |
| 23.9 | Agent Builder | J7 |

## Companion surfaces (page 22)

Character sheet, 16-state matrix, integration mock, MCP Gateway console, CLI/TUI, gateway↔state map — all DESIGNED + Bosun v1 LIVE in dev-app + gateway CLI.

## Website (page 26, W1–W5) & CLI/Desktop (page 27, C1–C3)

See `IMPLEMENTATION_HANDOFF.md` §1. Pricing (W5) = concept pending approval.

## Journey coverage matrix

| Journey | Covered by |
|---|---|
| J1 First run | 25.4 |
| J2 Daily driver | 25.1–25.3, 25.25 |
| J3 Run & supervise | 23.1, 23.6, 23.7, 25.7, 25.8 |
| J4 Trust & verify | 23.3, 23.8, 25.9, 25.10, 25.17 |
| J5 Configure & govern | 23.2, 25.6, 25.11, 25.13 |
| J6 Degraded/offline | 23.4, 25.22 |
| J7 Build agents | 23.9, 25.5, 25.12, 25.14, 25.24 |
