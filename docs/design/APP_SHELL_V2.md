# Keelway App Shell V2 — §7 Spec

> KEEL-DSN-012 · 2026-12-01 · Governs the desktop-first application shell across dev-app (React), Tauri desktop, and the local web app. Grounded in shipped code: `PlatformViewId` (12 views), `RailSection` (4 groups), `ThemeMode`, `DensityMode`, `CommandPalette`, `GoldenThreadJourneyBar`, `PlatformWorkspaceBar`, `BosunDock`.

## 1. Layout regions (fixed order)

```
┌────────┬──────────────┬──────────────────────────────┬───────────┐
│  RAIL  │  SIDEBAR     │  WORKSPACE                    │ INSPECTOR │
│  200px │  240px ctx   │  fluid                        │  320px    │
│ (56px  │  (hidden on  │  (scrolls independently)      │ (toggle,  │
│  collapsed)           │                              │  overlay  │
│                       │                              │  <1280px) │
├────────┴──────────────┴──────────────────────────────┴───────────┤
│ EXECUTION PANEL (collapsible, 0–280px) — terminal/log tail        │
├──────────────────────────────────────────────────────────────────┤
│ STATUS BAR — runtime dot · posture · egress · chain · Bosun mini  │
└──────────────────────────────────────────────────────────────────┘
```

- **Rail** (left, 200px / 56px collapsed): the 12 `PlatformViewId`s grouped by `RailSection` — Tasks (home/agents/chat/pm/nocode), Files (ide/product/docs), Record (security/operations/automation), Settings (marketplace/settings). Wait — actual grouping is `tasks|files|record|settings`; the spec assigns views to sections as today; **no view additions**. Footer: posture block (air-gap tier, egress bytes, receipt-chain state) — always visible, never collapsible (canonical DS §5).
- **Sidebar** (contextual, 240px): per-view navigation — task list in Tasks views, file tree in IDE, agent registry in Agents, audit ledger in Security. Collapses entirely on views that don't need it (e.g., full-canvas workflow editor).
- **Workspace**: the view content. Owns its scroll; headers are view-scoped, not global.
- **Inspector** (right, 320px, optional): contextual detail — task inspector, agent profile, diff review. Toggle via `⌘\`; below 1280px becomes an overlay drawer (`--z-drawer`).
- **Execution panel** (bottom, collapsible 0–280px): live run terminal + log tail for the active task. Default collapsed; auto-opens when a run starts, remembers user collapse per session.
- **Status bar** (bottom, 28px/24px by density): runtime health dot + label, egress posture, receipt-chain integrity state, active-run count, `⌘K` hint, Bosun state glyph. This replaces scattered per-view connection badges — **one** connectivity truth.

## 2. Decisions on existing chrome

| Element | Decision | Rationale |
|---|---|---|
| Nav rail | **Preserve** | 12-view rail is shipped, routed (`?view=`), tested; collapse-to-icons already specced |
| `GoldenThreadJourneyBar` | **Preserve, demote** | Stays as a slim breadcrumb/progress strip inside the workspace header for golden-thread views only — not a global second nav |
| `PlatformWorkspaceBar` | **Consolidate** | Its workspace switcher moves into the sidebar header; the bar itself is removed (eliminates a redundant header row) |
| Per-view headers | **Standardize** | One pattern: mono kicker (view name) + h1 title + actions right. No decorative headers |
| Bosun dock | **Preserve** | Compact strip above status bar on every view; full variant on companion surfaces |
| Command palette `⌘K` | **Preserve + extend** | Add agents/tasks/receipts as first-class result types (already routed via `?agent=`/`?task=` deep links) |

## 3. Global elements

- **Command palette**: `⌘K` / `Ctrl+K` — actions, views, agents, tasks, settings. Grouped, keyboard-first, Esc restores focus (APP-093 verified).
- **Global search**: sidebar-top search field scoped to current view + `⌘K` for global. No separate global search page.
- **Keyboard**: full map in `docs/design/KEYBOARD_MAP.md` (to be generated in §13 handoff); minimum: `⌘K` palette, `⌘\` inspector, `⌘B` sidebar, `⌘J` execution panel, `g then <key>` view jump (vim-style, opt-in), `?` shortcut sheet.
- **Connection/runtime status**: status bar owns it; views consume, never duplicate. Offline → status bar red dot + `offline — read-only`, affected actions disabled with reason (COMPONENT_STATES §8).

## 4. What gets eliminated

- Redundant headers (workspace bar + view header stacking)
- Decorative badges (non-semantic chips, gradient accents)
- Oversized marketing-style spacing inside product views (product density = 12–16px gaps)
- Ambiguous navigation (journey bar as global nav → scoped to golden-thread views)
- Cards-in-cards: panels nest max 1 level; data rows are not cards

## 5. Breakpoints (per DS2 §9)

- ≥1280px: full shell (rail + sidebar + workspace + inspector)
- 1024–1279px: rail → 56px icons, inspector → overlay
- <1024px: mobile monitoring companion scope — bottom tab bar, read-mostly (full spec deferred to §11 mobile slice)

## 6. Implementation mapping

| Spec region | Existing code | Gap |
|---|---|---|
| Rail | `PlatformViewList.tsx` / rail in `App.tsx` | add collapse toggle + section grouping polish |
| Sidebar | per-view lists already exist | standardize header + collapse behavior |
| Workspace | view components | per-screen redesigns (§8–9) |
| Inspector | `LiveExecutionDrawer`, review drawer | unify into one inspector region |
| Execution panel | none dedicated | new collapsible bottom panel |
| Status bar | scattered indicators | consolidate into one bar |
| Palette | `CommandPalette.tsx` | extend result types |
