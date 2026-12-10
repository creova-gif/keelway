# Keelway V2.0 — Implementation Traceability

> Maps every approved V2.0 design artifact to existing code or identifies the missing implementation work. Source of truth for the frontend handoff.

## 1. Design artifact index

| Artifact | Location | Status |
|---|---|---|
| Brand audit / strategy | `docs/design/BRAND_AUDIT_V2.md`, `BRAND_STRATEGY_V2.md` | Approved (tagline + Sorvex quarantine pending founder) |
| DS 2.0 foundations | `docs/design/DS2_FOUNDATIONS.md` | Specified |
| Component states | `docs/design/COMPONENT_STATES.md` | Specified |
| App shell V2 | `docs/design/APP_SHELL_V2.md` | Specified |
| No-Code Tasks V2 | `docs/design/NO_CODE_TASKS_V2.md` | Specified |
| Screen inventory | `docs/design/SCREEN_INVENTORY_V2.md` | Complete classification |
| Accessibility | `docs/design/ACCESSIBILITY_V2.md` | Specified |
| Identity artboards | Paper `p-N-0` (24.1–24.3) | Designed |
| Screen artboards | Paper `p-O-0` (25.1–25.25) | Designed |
| Website artboards | Paper `26 - Website V2` (W1–W5) | Designed |
| CLI/desktop artboards | Paper `27 - CLI & Desktop V2` (C1–C3) | Designed |

## 2. Design → code mapping

### Foundations (DS2_FOUNDATIONS.md → code)

| Token layer | Code target | Exists? | Gap |
|---|---|---|---|
| Primitive colors | `dev-app/src/styles/tokens.css`, `web-next/src/styles/tokens.css` (generated via `make tokens-sync`) | ✅ Partial — maritime palette live; needs HC theme + `--z-*` scale + density vars | Add `data-theme="high-contrast"` palette, `--z-*` tokens, density scale |
| Typography | Inter Variable + JetBrains Mono already bundled | ✅ | Configurable text-scaling hook (`font-size` on root) |
| Semantic tokens | `tokens.css` semantic layer | ✅ | Audit each semantic alias against DS2 §3 |
| Component tokens | per-component CSS vars | 🟡 Convention established | `--z-*` layering scale + `tokens.css` semantic vars in place; per-component vars introduced as components are touched (no big-bang, per DS2) |

### App shell (APP_SHELL_V2.md → code)

| Region | Code target | Status |
|---|---|---|
| Nav rail (12 `PlatformViewId`s) | `dev-app` rail component | ✅ Live — keep |
| Contextual sidebar | per-view sidebar | 🟢 Unified header shipped — `PlatformSidebarHeader` tops the rail |
| Journey bar | `GoldenThreadJourneyBar` | 🟢 Demoted to golden-thread scope — renders on home/nocode + all views in Guided Non-Coder (`isGoldenThreadScopedView`) |
| Workspace bar | `PlatformWorkspaceBar` | 🟢 Consolidated — component removed; identity cluster + workspace switcher absorbed into sidebar header |
| Command palette | `CommandPalette` | ✅ Live — verify dialog semantics (a11y §2) |
| Status bar (unified connectivity) | `DevAppShell` footer | ✅ Shipped — single footer is the source for: runtime dot+label (30s probe), vault chip (new `GET /v1/platform/vault/status` — encryption/journal-mode/secret-count, hidden when unreachable), model/provider + `StatusBarEgress` (egress mode, offline, deploy-pending, fallback counts, api errors), branch, record seq, chain verify, running count, Bosun, alerts, logs, ⌘K |
| Execution panel | `TasksWorkspace` bottom panel | 🟢 `--z-*` semantic layering adopted |

### No-Code Tasks (NO_CODE_TASKS_V2.md → code)

| Surface | Code target | Status |
|---|---|---|
| Level-1 task queue | `TaskQueueView.tsx` + App routing | ✅ Shipped (NO_CODE_TASKS_V2 §2) — default Tasks pane lists `/v1/agent/runs`-merged tasks w/ status multi-select + agent/priority/branch dropdowns + `q` search; filters URL-synced (`taskStatus`, `taskAgent`, `taskPriority`, `taskBranch`, `taskQ`) both directions; `?task=` deep links open workspace detail |
| Task workspace reorganize | `TasksWorkspace.tsx` | ✅ Live runs adopt timeline-as-canonical layout (`TaskTimeline`, KEEL-APP-117); static path unchanged |
| Receipt-anchored timeline | merge `StepReceiptItem` + plan steps + conversation + gate events | ✅ `buildTaskTimeline` merges messages + plan + paired tool receipts + gate events chronologically (KEEL-APP-117) |
| P-10 inline decisions | `p10-approval-safety` components | ✅ `P10ApprovalCard` renders inline at its `approval_requested` event in the timeline (KEEL-APP-117) |
| Progressive disclosure (no-code path) | `NoCodeBuilderView.tsx` | ✅ Live — align copy/steps to 25.5 wizard spec |

### Screen coverage → code

| Screen (artboard) | Live today? | Implementation notes |
|---|---|---|
| 25.4 First launch/onboarding | 🟢 Shipped | `OnboardingModal` is now the spec'd 4-step flow: 1 Verify runtime (sovereign-defaults cards + auto-run `/v1/system/doctor` checks w/ remediation) → 2 Provider (default model w/ live-vs-simulated badge + local_first/local_only/cloud_only routing) → 3 Workspace (path input + open-workspace verification) → 4 First task (optional objective + review summary of all choices). Payload carries routingPolicy/defaultModel/firstTask; App seeds the task composer + navigates to Tasks when a first task is given. Back navigation + reopen-reset preserved, Bosun reflects doctor state on step 1 |
| 25.5 Agent creation wizard | 🟢 Shipped | `AgentsWorkspaceView` create section is now a 4-step wizard (accessible step nav with `aria-current`, Back/Next): 1 Identity (template/name/role/instructions) → 2 Model & runtime (model w/ live-vs-simulated badge, routing, deploy target) → 3 Tools & bounds (tool scopes, budget cap, max steps, eval command, P-10) → 4 Review grants (readable grant table: agent, model/runtime, tool-grant chips, autonomy tier, run bounds + AgentSpec preview) before save; progression gated on name+role, backward jumps preserve state |
| 25.6 Model/provider config | ✅ Providers exist in settings | Re-skin cards with egress-posture badges; routing policy panel new |
| 25.7 Agent sessions | 🟢 Shipped | Chat session rail shows per-session agent/model linkage + `chain ✓` receipt-coverage label (honestly absent when the runtime reports neither); TaskQueueView carries the same metadata |
| 25.8/25.25 Orchestration + command center | 🟢 Shipped | `OrchestrationMap` (stage-column nodes, team-handoff edges w/ tool envelope + P-10 flags, attention roll-up, accessible edge list) + `LiveRunsRollup` command-center panel in the map pane: polls `GET /v1/kflow/dags` every 4s, per-flow status badge + per-node state chips (pending/running/completed/failed/blocked/cancelled), expandable step table w/ checkpoint hash, honest unreachable/idle states |
| 25.9 Approval queue | 🟢 Shipped | `ApprovalQueueView` aggregates all pending P-10 gates with Tier 3/Tier 2 risk chips (shape + text, never color alone), tier-first sorting, scoped-rule creation, and task deep-links |
| 25.10 Logs & traces | 🟢 Shipped | Record view gains a Ledger/Traces toggle: `RecordTracesTable` lists flight tapes (`/v1/flight/tapes`) joined to SHA-256 audit receipts via task-id matching (accessible "Receipt … sealed" links jump to the ledger entry); expandable rows reveal chronological tape event frames; missing receipts + load failures reported honestly |
| 25.11 Agent registry | 🟢 Grants/egress/tier shipped | Agent cards join `/v1/agents/manifests` by name: `grants:N tools` (title lists names), `egress:allowed|denied|undeclared` from `networkAllowed`, `tier:T{maxTier}` (fallback `requiresP10`→T3/T2); fetch failure reports undeclared, never healthy. Per-agent cost column remains open — usage metering is exec-level, not per-agent |
| 25.12 Workflow editor | 🟢 Shipped | `WorkflowCanvasPanel` (new "Workflow canvas" pane in Agents workspace): flow id/goal/max-fan-out fields, node cards (id/name/role/tool + dep checkboxes), layered SVG edge canvas (aria-hidden) with a fully accessible node list as the semantic equivalent, client-side validation (unique ids, dep targets, cycle detection) before `POST /v1/kflow/dag`, honest error/registration states |
| 25.13 Tools & MCP | 🟢 Shipped | `McpInspectorPanel` server table (transport/protocol/status, SSRF-guarded register/remove) + live tool tester + **tool-grants table**: per-tool server, mutating/read-only class badge, param count, and honest grant label (`invoke`/`invoke · receipt`/`role-gated` by RBAC) |
| 25.14 Skills library | 🟢 Shipped | `SkillsLibraryView` in Agents workspace skills pane: 22-skill bundled catalog + live `/v1/kstack/skills` decode w/ honest source label, search + role filters, expandable typed contracts. Custom-skill authoring shipped: `SkillAuthorPanel` composes SKILL.md source → `POST /v1/kstack/skills/validate` dry-run (errors listed, Register gated on pass) → `POST /v1/kstack/skills/author` registers into the registry (EXECUTE_AGENT-gated, audited, persisted under `.keelway/kstack/imported/` + reloaded on restart via `_load_imported`); authoring disabled with honest note when only the bundled catalog is reachable |
| 25.15 Schedules/triggers | 🟢 Shipped | `SchedulesPanel` in Automation view consumes live `/v1/schedules` + `/v1/kflow/dags`: per-schedule flow/interval/next-run/runs/last-status, persistence label (survives restarts vs in-memory), RBAC-gated create (min 60s, registered-DAG select) + delete; unreachable registry reported honestly, viewer role read-only |
| 25.16 Cost monitoring | 🟢 Shipped | `CostEconomicsPanel` in Ops view consumes live `/v1/models/economics` + `/v1/models/ledger`: savings counter vs cloud baseline, billed spend, net benefit/ROI/SEI, local-inference ratio, monthly/annual projections, per-provider + per-model breakdown tables (inferences/tokens/billed/saved/p95), recent ledger entries; unreachable ledger reports "unmeasured, not zero" |
| 25.17 Audit history | 🟢 Shipped | Filter bar (search + actor/action/target/model/outcome/date) + forensic bundle export (JSONL+CSV+verifier) now carries a fresh signed head anchor (`POST /v1/audit/anchor`, HMAC-SHA256); unsigned exports are labeled honestly |
| 25.18 Runtime health | 🟢 Shipped | Settings → Runtime Health panel: `/health` probe (unreachable reported honestly, never assumed healthy), system-doctor component grid with remediation, audit-chain verification, manual diagnostics runner |
| 25.19 Settings | ✅ Settings view exists | ✅ KEEL-APP-112 — grouped nav + danger zone shipped; HC theme (APP-110) + density prefs live |
| 25.20 Notifications | 🟢 Shipped | Notification center drawer + persistent local feed (toasts, runtime health, API errors, approval growth), filters/read-state/deep-links, honest local-only label; OS-level notifications shipped — opt-in Web Notifications bridge (off by default, permission prompt on enable, honest unsupported/blocked states, click-to-focus) |
| 25.21 Help/docs | 🟢 Partial (KEEL-APP-116) | `OperatorHelpCenter` shipped — sectioned guide index + search + quick topics + real shortcut table + redacted diagnostic bundle; Diataxis studio preserved behind tab |
| 25.22 Error recovery | 🟢 Shipped | Unified recovery surface: persistent shell banner above the workspace (`role="alert"` unreachable / `role="status"` degraded) with reachable scope text + working Re-check; Settings → Runtime Health "Recovery guidance" card renders ordered step lists derived from live probe/doctor/chain state plus a Run diagnostics action; health transitions still notify via the notification center |
| 25.23 Desktop update | 🟢 Shipped | `tauri-plugin-updater` wired (pubkey + signed-manifest endpoint, `createUpdaterArtifacts`); Settings → Desktop Updates panel: branded Radix dialog (BrandMark assemble), signature-verified badge, download progressbar, install-and-relaunch; honest states for browser session / unregistered plugin / check failure |
| 25.24 Marketplace/account | 🟢 Shipped | Marketplace catalog + honest install/publish flows + Account · optional pairing rail; grant chips per paired device mirror `ROLE_PERMISSIONS`; device-fingerprint ceremony: `whoami.runtime_fingerprint` (sha256 of workspace root) shown on desktop pairing panel and stored/displayed by the mobile companion for operator comparison |

### Website (W1–W5 → `web-next/`)

| Page | Status |
|---|---|
| Homepage | ✅ KEEL-WEB-060 — Maritime v3 live; tagline "Your agents. Your infrastructure." (founder-approved) |
| Product/security/enterprise | ✅ KEEL-WEB-060 — `/security` per W3 (two-zone egress, SHIPS TODAY vs PLANNED); honest-claims audit applied |
| Sorvex Labs section (`/labs`, `/labs/research`, `/labs/posture`, `/labs/careers`) | ✅ KEEL-WEB-059 + KEEL-WEB-061 — Paper 28.1–28.4, steel-accent `[data-labs]` scope, own LabsMark + animated orbit/figures, careers notify-me capture |
| Downloads/docs/changelog/status/community/legal | ✅ KEEL-WEB-060 — `/downloads` `/status` `/community` added; footer rebuilt per W4 spec |
| Pricing | ❌ Not approved | W5 is concept-only — do NOT implement until founder approves |

### CLI/desktop (C1–C3)

| Surface | Code target | Status |
|---|---|---|
| CLI help/identity | `cli.py` (sole CLI — no separate Rust/gateway CLI exists) | 🟢 Aligned — collapsed usage (`<command>` metavar), grouped command guide epilog auto-built from registered subparsers, banner corrected to 12-view workspace; "keelway companion" refers to the mobile app, not a CLI subcommand |
| Desktop chrome | `desktop/src-tauri` + dev-app | 🟢 Shell V2 applied — sidebar-header consolidation ships in the Tauri webview; status bar carries Bosun mini glyph (real `/v1/agent/runs` loop states) + live-run count |
| Mobile companion | 🟢 Exists (KEEL-MOB-001..007) | RN app: pairing, runs, receipts+Merkle verify, biometric approvals, air-gap toggle; 25.21-c3 "Open studio" deep link added (MOB-007). Spec read-only scope intentionally exceeded per MOB-003 |

## 3. Missing implementation work (prioritized)

1. ~~**Task queue Level-1 view**~~ — ✅ KEEL-APP-107 (`TaskQueueView`, `?pane=` deep links, filters URL-synced).
2. ~~**Unified status bar**~~ — ✅ KEEL-APP-108 (runtime dot, chain chip, run count, Bosun glyph, ⌘K hint).
3. ~~**P-10 approval queue view**~~ — ✅ KEEL-APP-109 (`ApprovalQueueView` at `?pane=approvals`).
4. ~~**Receipt-joined timeline model**~~ — ✅ KEEL-APP-117 (`buildTaskTimeline` + `TaskTimeline`: conversation + plan + paired tool_call→result receipts + gate events merged chronologically; P-10 card inline at its request event; live-run path only, static demo path unchanged).
5. ~~**High-contrast theme tokens**~~ — ✅ KEEL-APP-110 (`data-contrast="high"` dark+light HC palettes, Appearance toggle).
6. ~~**Orchestration graph + accessible list**~~ — ✅ KEEL-APP-111 (`OrchestrationMap`, Graph/List toggle, axe-verified); live-run edge overlay remains future work.
7. ~~**Settings reorganization**~~ — ✅ KEEL-APP-112 (`SETTINGS_NAV_GROUPS` + `SettingsDangerPanel`, `?settings=danger` deep link, axe-verified).
8. ~~**Website re-skin**~~ — ✅ KEEL-WEB-059 (`/labs*` Sorvex section) + KEEL-WEB-060 (W3 `/security`, W4 `/downloads` `/status` `/community`, tagline, footer spec, copy audit). W5 pricing remains concept-only pending founder approval.
9. **New surfaces**: ~~skills library~~ (KEEL-APP-113 — catalog + contracts shipped, authoring open), ~~notifications center~~ (KEEL-APP-114 — local persistent feed + drawer shipped, OS notifications open), ~~marketplace honest-state alignment~~ (KEEL-APP-115), ~~help/docs browser refinement~~ (KEEL-APP-116 — task-first index + diagnostics shipped, studio kept), ~~mobile companion~~ (KEEL-MOB-007 — RN app + "Open studio" deep link shipped).

## 4. Traceability rules for implementation PRs

- Every UI PR must cite the artboard/spec it implements (e.g., "Implements 25.9 per `NO_CODE_TASKS_V2.md`").
- Honest-state rules (§12 contract) are acceptance criteria, not suggestions: no fabricated statuses, per-decision P-10, egress labels before connect.
- Token changes go through `tokens.css` → `make tokens-sync` → `make tokens-check` (CI enforced).
- A11y checklist in `ACCESSIBILITY_V2.md` §3 is part of DoD for UI PRs.
