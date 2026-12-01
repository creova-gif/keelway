# Frontend V2 — UX Audit

> Target spec: Paper `01M7T488WTKN3AQNQ2K9DB40TN` p-O-0, 25 V2 artboards @1440px.
> Tokens: canvas `#08090A`, accent brass `#C9A45C`, Inter + JetBrains Mono (already canonical in `docs/design/`).

## 1. Route/surface inventory (verified)

`lib/routing.ts` params drive everything; no client router.

| view | section | Surface |
|---|---|---|
| `ide` | `tasks` | TasksWorkspace — composer, live-run panel, plan, receipts, P-10 cards, review/logs drawers |
| `ide` | `files` | FilesWorkspace + FilesExplorerSidebar (tree/symbols), P-10 gate overlay |
| `ide` | `record` | RecordAuditLedger — Merkle audit entries, proofs, export |
| `ide` | `settings` | SettingsWorkspace — 8+ subsections, rules, models, workspace, danger zone |
| `nocode` | — | NoCodeBuilderView — idea → blueprint → preview records |
| `agents` | — | AgentsWorkspaceView — registry, teams, builder, scaffolds |
| `security` | — | audit/vault/RBAC/air-gap surfaces |
| `marketplace` | — | packages, install/uninstall, publish, settlement ledger |
| `operations` | — | cluster fleet, canary, ops runs |
| `chat` | — | ChatWorkspaceView wrapping tasksWorkspaceEl |
| `home` | — | HomeOverviewView — stats, approvals jump, recent tasks |
| others | — | product/PM, automation, docs/feedback, enterprise/MCP/evals views via `renderPlatformCanvas` |

## 2. Findings by priority

### P0 — honesty blockers (fixed or in flight)
See CURRENT_STATE_AUDIT D1–D5. The Tasks workspace previously presented fabricated tasks, plans, proposals, and diff hunks as live state; production now binds exclusively to `/v1/agent/*`.

### P1 — layout & workflow gaps vs Paper V2

- **25.2 task queue**: Paper specifies a searchable/filterable task list sidebar with URL-synced filters (`status=`, `agent=`). Current sidebar is a flat `SidebarTaskItem` list — no search, no status/agent filters, no URL persistence. Master-detail exists (sidebar → workspace) but the list cannot scale or be filtered.
- **25.3 task workspace**: Paper specifies tabs Timeline / Conversation / Review / Logs + inspector panel + ExecPanel (⌘J / ⌘\). Current workspace is a single scroll column: live-run panel → plan → receipts → conversation/approvals → composer, with review and logs as shell drawers. No tabbed timeline, no inspector, no keyboard-toggleable exec panel.
- **Task creation**: no draft/queued state — a task exists only after `/v1/agent/run` returns. Paper 25.4/25.5 onboarding+wizard flows are absent; first-run UX is the generic `OnboardingModal`.
- **Empty states**: with zero runs the workspace now shows composer + empty plan/receipts — functional but unstyled vs Paper empty-state artboards; no "connect a workspace / pick a model" guidance chain.
- **Deep-linking**: `?task=<id>` works, but selecting a persisted run now hydrates state — reopen-previously-completed-tasks requirement met for runs; draft tasks don't exist (backend has no draft concept — documented limitation).

### P2 — consistency & polish

- `updatedAt` on real runs is relative ("now", "5m ago") — good; live runs show literal "now" every poll (minor).
- Status vocabulary: sidebar shows `queued` for persisted-paused runs — accurate but unexplained; needs a tooltip/legend or distinct "paused" affordance (backend `AgentLoopStatus` has no PAUSED enum; `paused_for_approval` maps via `pending_approval`).
- Cancelled runs map to `done` — TaskStatus lacks `cancelled`; consider adding the enum value backend-aligned.
- `explainRouting` preflight is labeled "simulated" in UI — honest, but Paper wants real routing explanation; backend endpoint exists? verify before P2 work.
- Mobile companion mode exists (`effectiveMobileCompanion`) — untested at small viewports this pass.

### P3 — deferred
Marketplace inert installs, cloud dashboard, workflow-canvas builder (25.12) — evaluate against real `compile_nocode_blueprint`/KFlow before any canvas investment (directive §11: no impressive canvas that cannot execute).

## 3. Paper V2 conformance checklist (25 artboards)

| Artboard | Status |
|---|---|
| 25.1 app shell | Partial — shell exists; resizable sidebars, inspector, exec panel, connection status incomplete |
| 25.2 task queue | Partial — list real now; filters/search/URL-sync missing |
| 25.3 task workspace | Partial — real lifecycle now; tabs/inspector/exec-panel missing |
| 25.4 onboarding | Missing — generic modal only |
| 25.5 agent wizard | Missing |
| 25.6 model/provider config | Partial — settings subsections exist; provider onboarding incomplete |
| 25.7 sessions | Partial — persisted runs visible via runs list; no dedicated sessions view |
| 25.9 approval queue (P-10 inbox) | Partial — per-task cards + inbox popover; no unified queue view |
| 25.12 workflow editor | Missing — blueprint workflow is read-only summary |

## 4. Recommended sequence

1. KEEL-APP-104: no-code blueprint truthfulness (P0).
2. KEEL-APP-105: task queue filters/search + URL sync (P1, 25.2).
3. KEEL-APP-106: workspace tabs + inspector + exec panel (P1, 25.3).
4. KEEL-APP-107: onboarding journey per §13 (P1).
5. Accessibility pass (axe already in tests; add keyboard-only + SR pass) → ACCESSIBILITY_REPORT.
