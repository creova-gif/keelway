# KEEL-WEB-067 — P0 Reconstruction R-01/R-02: Fixture Layer Removal & Honest Empty States

### TASK HANDOFF RECORD
- **TASK ID**: KEEL-WEB-067
- **TASK TITLE**: Kill the dev-app frontend fixture layer and client-side simulated-run fabrication (D-001..D-006 from the P0 defect register)
- **CURRENT STATUS**: READY_FOR_REVIEW
- **LAST AGENT**: Devin
- **DATE**: 2026-12-16
- **BRANCH**: `feat/product-reconstruction`
- **HEAD COMMIT**: see `git log` (this doc lands in the same commit)

#### OBJECTIVE & ACCEPTANCE CRITERIA
- [x] Client never fabricates `run.started→completed` events or mints local sha256 receipts on SSE failure — emits honest `run.unreachable` instead (D-004, `platformRuntimeApi.ts`)
- [x] `postExecutionP10Decision` no longer mints a receipt or reports `ok` on a dead backend (D-004b)
- [x] 3 fake workspaces ("Sovereign Core"/"HIPAA Sandbox"/"EU FinOps Ledger"), fake `/workspace/keelway` path, and fake `feat/unified-dev-app` branch removed outside test mode — sidebar shows the 1 real backend workspace (D-001/006)
- [x] Fabricated "waiting 30d" P-10 approval gated to test env; Inbox shows "nothing pending" on fresh DB (D-003)
- [x] Hardcoded ops metrics (`42,000` tokens, `148ms` TTFT, `99.96%` SLO) replaced with "no telemetry recorded yet" (D-005)
- [x] Enterprise `getOrSeedOidc`/`getOrSeedScimUsers` seed honest empty state instead of a fake enabled IdP + fake SCIM user; issuer fallback removed; OIDC badge reads "OIDC Not Configured" when unset
- [x] Pricing simulator no longer renders fabricated personas/health score on backend failure — returns explicit `unavailable` result + honest panel notice
- [x] Security "Score: 100%" relabeled "Self-reported controls met: N%" (unmeasured kind) — self-checked toggles are not a compliance verdict
- [x] Agent catalog derives from real `GET /v1/studio/manifests` + registry in prod (12 real manifests w/ digests, tools, tiers); `INITIAL_LIFECYCLE_AGENTS` gated to test env
- [x] `subscriptionTier` no longer defaults to "pro" contradicting real `tier=community`; `offlineSetting` wired to real `egress.airGapLocked` (kills "Offline" vs "Egress open" contradiction)
- [x] PM/Product/Automation/Marketplace/Docs/Deployments seeds gated under `isTestEnv` — prod renders real backend data or honest empty state

#### WORK COMPLETED & FILES MODIFIED
- `dev-app/src/lib/platformRuntimeApi.ts`: `unreachable` status + `run.unreachable` event type; honest stream failure path; honest P-10 decision failure; `PricingSimulationResult.unavailable` + early return
- `dev-app/src/components/platform/LiveExecutionDrawer.tsx`: `unreachable` badge/tone/event-tag handling
- `dev-app/src/lib/workspaceLinks.ts`: `initialWorkspacePool()` seeds `DEFAULT_WORKSPACES` only in test mode
- `dev-app/src/components/platform/PlatformSidebarHeader.tsx`: same gating for `localWorkspaces` initial state
- `dev-app/src/components/platform/AgentsWorkspaceView.tsx`: manifest-derived `catalogAgents` (real description/tools/tier per card); agent status derived from `agentRegistry` + manifest instead of hardcoded `needs_approval`
- `dev-app/src/components/platform/useUnifiedPlatformState.tsx`: all `INITIAL_*` entity seeds gated under `isTestEnv`; manifest-merge effect appends real registered agents to `agents`; tier default `community`; workspace adoption from `fetchWorkspacesList`
- `dev-app/src/App.tsx`: `INITIAL_PROPOSALS` gated; `workspacePath`/`workspaceBranch` derive from the real workspace item; `offlineSetting={egress.airGapLocked}`
- `dev-app/src/components/screens/HomeOverviewView.tsx`: honest "Air-gap posture unmeasured" + SC-7 wording
- `dev-app/src/components/platform/AutomationAndOpsViews.tsx`: `dailyUsed`/`TTFT`/`99.96%` literals → "No runner telemetry recorded yet"
- `dev-app/src/lib/platformEnterpriseApi.ts`: `getOrSeedOidc` seeds disabled/empty config; `getOrSeedScimUsers` seeds `[]`; `decodeOidcConfig` issuer fallback removed
- `dev-app/src/components/platform/EnterpriseIdentityAndQuorumPanel.tsx`: "No issuer configured" display; badge reflects real `enabled`
- `dev-app/src/components/platform/SecurityWorkspaceView.tsx`: self-reported coverage label, unmeasured badge
- `dev-app/src/components/platform/QuotaAndPricingSimulatorPanel.tsx`: `unavailable` result renders honest notice
- `dev-app/src/lib/customAgents.ts`: `initialAgentPool` gates `INITIAL_LIFECYCLE_AGENTS` to test mode
- `dev-app/src/__tests__/phase9-enterprise-siem-observability.test.tsx`: assertions updated to the honest seeded state
- `core/dev_app_dist/`: rebuilt (`tsc --noEmit && vite build`)

#### TESTS EXECUTED & EVIDENCE
- `npx tsc --noEmit` in `dev-app/`: clean
- `npx vitest run`: **347 passed** (52 files) after updating 2 assertions that had encoded the fabricated defaults
- Isolated stack (`control-keelway launch --state-dir /tmp/keelway-p0-verify`, fresh DBs): sidebar shows 1 real workspace; Inbox "nothing pending"; Home "0 — Fleet is clear", "12 lifecycle agents registered" (real registry), "Air-gap posture unmeasured"; Agents catalog 12/12 enabled with real digests; Security "Self-reported controls met: 100%" + "OIDC Not Configured"; Operations "No runner telemetry recorded yet"; Marketplace real KHub catalog + "0 Installed"; PM shows the 1 real backend issue; real task dispatch still works (`task_1797455617516168000`, 4-step plan)

#### KNOWN RISKS & BLOCKERS
- `run.unreachable` drawer's negative path was code-verified + typechecked; not exercised in-browser (requires killing SSE mid-stream).
- PM sprint label "Sprint 14 · Sovereign Platform" persists as a *decoder fallback* in `platformApi.ts` when backend omits `sprint` — softer claim; flagged for R-03+.
- `/workspace/default` path is client-synthesized (backend returns no `path`); branch falls back to `"main"` in `fetchWorkspacesList` when backend returns null.
- Remaining roadmap in `docs/roadmap/PRODUCT_RECONSTRUCTION.md`: R-03+ (nav → 6 destinations, run auto-advance D-013/014, Bosun hang timeout, Chat dedup, Marketplace revenue-split polish).

#### NEXT RECOMMENDED ACTION
- R-03: simplify nav to ~6 destinations per `docs/design/INFORMATION_ARCHITECTURE.md`; implement run auto-advance (D-013/014) and Bosun timeout; then P1 Home rebuild + unified session workspace shell.
