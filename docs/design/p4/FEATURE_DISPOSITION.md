# P4 — Feature Disposition Register

> T0 deliverable · 2026-12-22 · Every view/feature in the 12-view dev-app, disposed per founder decisions 2026-12-22. "Freeze" = hidden behind flag, source/tests/routes preserved, recoverable without code archaeology.

| View / feature | Source (approx.) | Disposition | Destination / rationale |
|---|---|---|---|
| `home` — Home Overview 12.12 | `components/screens/HomeOverviewView.tsx` | **Keep → Overview** | Adapted to verification-health framing (T5) |
| `ide` + `tasks` — queue + 12.13 workspace | `TasksWorkspace.tsx`, `SessionContextPanel.tsx` | **Keep → Runs** | Core execution surface (T4) |
| `ide` + `files` — file explorer | `FilesExplorerSidebar.tsx` | **Keep → Runs** | Remains a rail inside Runs |
| `ide` + `record` — Record/ledger rail | `ide` record section | **Promote → Evidence** | Becomes the flagship destination base (T3) |
| `ide` + `settings` rail | `settings/navigation.tsx` sub-sections | **Fold → Environment — SHIPPED (T7)** | Sub-tabs of Environment; per-sub `SETTINGS_SUB_PROVENANCE` kicker labels server/local/mixed source |
| `approvals` pane (P-10 queue) | `tasksPane === "approvals"` | **Promote → Approvals** | Dedicated destination; actionable only on real authz (T6) |
| `agents` — lifecycle agents & squads | `AgentsView` | **Fold → Environment — SHIPPED (T7)** | "Agents & Squads" sub-tab; mounted via `renderPlatformCanvas({view:"agents"})` |
| `security` — compliance, RBAC, Record ledger | `SecurityView` | **Split — SHIPPED (T7)** | RBAC/compliance → "RBAC & Compliance" sub-tab (`view:"security"`); ledger surface → Evidence |
| `operations` — fleet, BYOM, SLOs, canary | `OperationsView` | **Fold → Environment — SHIPPED (T7)** | "Fleet & Infrastructure" sub-tab (`view:"operations"`) |
| `chat` — standalone chat | `ChatView` | **Freeze** | Session messaging lives inside Runs workspace already (12.13) |
| `pm` — issues/kanban/sprints | `PMView` | **Freeze** | Founder decision #7 |
| `product` — PRDs, RICE, feedback | `ProductView` | **Freeze** | #7 |
| `automation` — KFlow DAG, cron/webhook | `AutomationView` | **Freeze** | #2 — no KFlow sub-tab in Runs at this stage |
| `marketplace` — agents/skills/plugins | `MarketplaceView` | **Freeze** | #7 |
| `docs` — knowledge base | `DocsView` | **Freeze** | #7 |
| `nocode` — No-Code Studio | `NoCodeView` | **Freeze** | #7 |
| Command Palette | `shell/CommandPalette.tsx` | **Adapt** | Five destinations only + settings shortcuts; frozen entries removed |
| Onboarding modal | `shell/OnboardingModal.tsx` | **Adapt (T8)** | Re-scope copy to evidence/verification first-run |
| Sandbox shell / terminal | inside `ide` | **Keep → Runs** | Execution detail surface |
| Review-changes drawer (P-10 diff) | `TasksDrawers.tsx` | **Keep** | Feeds DiffView primitive; reachable from Runs + Approvals |

## Mechanism

- Flag: `VITE_KW_FROZEN_VIEWS` (default = frozen set hidden). Setting `=off` restores the 12-view nav for recovery/development — no code edits needed to unfreeze.
- Frozen routes render `SurfaceState kind="restricted"` — accessible by URL, excluded from nav/palette/search.
- All frozen views keep their tests running in CI; the freeze is a presentation concern only.

## Explicitly out of scope (founder #7)

Any new general-purpose surface (PM-style planning, docs authoring, marketplace commerce, chat-first UX, workflow builder) does not re-enter the console via this program.
