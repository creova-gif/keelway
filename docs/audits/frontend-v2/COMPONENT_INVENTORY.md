# Component Inventory — Keelway Dev App (Frontend V2)

> Program V2.0 deliverable · 2026-12-14 · Census of `dev-app/src/components/` (93 files).
> Companion to `docs/design/COMPONENT_INVENTORY.md` (KDS-level primitives) — this doc covers
> view-level composition. Status: SHARED = reusable, VIEW = single-view local, SHELL = app chrome.

## Shared primitives — `components/ui/` (7)

| Component | Role |
|---|---|
| `Button.tsx` | Canonical action button (variants per KDS) |
| `SemanticBadge.tsx` | Status pills; exports `badgeKindForTaskStatus` (shared by queue + workspace) |
| `EmptyState.tsx` | Honest empty states (`role="status"`) |
| `CalloutBanner.tsx` | Inline warnings/notices |
| `StatCard.tsx` | Label + mono value + optional delta |
| `FilterBar.tsx` | Search + chips + select filter strip |
| `BrandMark.tsx` | Keelway K mark lockup |

Plus `@radix-ui/*` behaviors (Dialog, Tabs, Popover, Tooltip) styled per call site — zero-dep posture kept for everything else.

## Shell chrome — `components/shell/` (8)

| Component | Role |
|---|---|
| `DevAppShell.tsx` | Rail + sidebar + main + drawers + status bar; owns the global keyboard map (F6 regions, ⌘1/2/3, ⌘J logs, ⌘K palette, ⌘⇧R record, ⌘⇧A approvals) |
| `CommandPalette.tsx` | ⌘K action launcher |
| `DesktopTitleBar.tsx` | Desktop window chrome (`isDesktopApp`) |
| `InboxPopover.tsx` | Notification inbox |
| `OnboardingModal.tsx` | First-run setup/doctor flow |
| `StatusBarEgress.tsx` | Egress/air-gap status indicator |
| `ToastViewport.tsx` | Toast region |
| `ViewErrorBoundary.tsx` | Per-view crash isolation |

## IDE screens — `components/screens/` (14)

| Component | View | Notes |
|---|---|---|
| `TasksWorkspace.tsx` | section=tasks · detail pane | ~1350 lines: header (back link, status pill, Retry), tab strip (Timeline/Conversation/Review/Logs), ⌘\ inspector, P-10 cards on Timeline |
| `TaskQueueView.tsx` | section=tasks · queue pane | Paper 25.2: facets, dense table, URL-synced filters, bulk cancel |
| `TasksDrawers.tsx` | shared | Review/Logs drawer sections + `embedded` logs variant for the Logs tab |
| `AgentComposer.tsx` | tasks | Goal input → `POST /v1/agent/run` (sends `activeModelId`, not label) |
| `P10ApprovalCard.tsx` | tasks | Approve once / Deny / Always-allow (session) |
| `ChatWorkspaceView.tsx` | section=chat | Messaging surface |
| `FilesWorkspace.tsx` + `FilesExplorerSidebar.tsx` + `FilesDiffAndCommit.tsx` | section=files | Tree, editor, diff/commit |
| `RecordAuditLedger.tsx` + `RecordEntryInspector.tsx` | section=record | Hash-chained audit ledger + Merkle proofs |
| `SettingsWorkspace.tsx` | section=settings | 9 subsections (permissions…keyboard) |
| `HomeOverviewView.tsx` | view=home | Overview/dashboard |

## Platform views — `components/platform/` (34)

Workspace views: `PlatformViewList`, `PlatformWorkspaceBar`, `AgentsWorkspaceView`, `DocumentationWorkspaceView`, `MarketplaceAndDocsViews`, `PmAndProductViews`, `AutomationAndOpsViews`, `NoCodeBuilderView`, `SecurityWorkspaceView`, plus `useUnifiedPlatformState` (shared hydration/mutation hook) and ~20 feature panels (KBrain, KHub, FlightTape, GoldenThread, KFlow CRDT/SBOM, MCP inspector/lockfile/bench, GoldenEvals, ShadowCache, SelfHealing, EdgeMesh, Coharness/CiGate, QuotaSimulator, Vault/Webhooks, EnterpriseIdentity/Quorum, LangGraphMigrator, StepDebugger, CyclicKflow/Autopilot, KSpaces, LiveExecutionDrawer, AgentProfilePanel, GoldenEvalScorecardPanel, BidirectionalKflowStudioPanel, CycloneDxSbomPanel, FormalSafetyAndEdgeMeshPanel, SiemAndObservabilityPanel, StructuredOutputAndSelfHealingPanel, McpInspectorPanel, McpLockfileAndBenchPanel, ShadowCacheAndDistillationPanel, AgentCoharnessAndCiGatePanel, VaultAndWebhooksPanel, EnterpriseIdentityAndQuorumPanel, QuotaAndPricingSimulatorPanel, KBrainMemoryGraphPanel, KHubAirgapMirrorPanel, KSpacesCrdtAndKflowPanel, FlightTapeDebuggerPanel, FlightTapeScrubberAndRadar, GoldenThreadJourneyBar, LangGraphMigratorPanel, StepDebuggerAndBridgePanel, CyclicKflowAndAutopilotPanel, CycloneDxSbomPanel, SiemAndObservabilityPanel, StructuredOutputAndSelfHealingPanel, McpInspectorPanel, McpLockfileAndBenchPanel, ShadowCacheAndDistillationPanel, AgentCoharnessAndCiGatePanel, VaultAndWebhooksPanel, EnterpriseIdentityAndQuorumPanel, QuotaAndPricingSimulatorPanel).

## `lib/` modules (30)

API clients: `api.ts` (fetch core + auth), `agentLoopApi.ts`, `agentBuilderApi.ts`, `platformApi.ts`, `platformData.ts`, `platform{Actions,SafetyMesh,Healing,Distill,Studio,Debugger,Devx,Enterprise,SupplyChain,McpEval,Cyclic,Harness,Kflow,Runtime,Kbrain}Api.ts`, `apiDecoders.ts`, `apiFallbacks.ts`.
Utilities: `routing.ts`, `types.ts`, `appStateHelpers.ts`, `workspaceLinks.ts`, `customAgents.ts`, `crossTabSync.ts`, `toasts.ts`, `diagnostics.ts`.

## Composition rule

Components receive data + callbacks as props from `App.tsx`; they do not fetch directly (API calls live in `lib/`). This is what made the zero-demo gating tractable: every fabricated path could be gated at the prop source.
