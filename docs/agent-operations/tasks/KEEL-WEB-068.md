# KEEL-WEB-068 — P0 Reconstruction R-04..R-07: Run Auto-Advance, Timeouts, Status Unification & Residual Claims

### TASK HANDOFF RECORD
- **TASK ID**: KEEL-WEB-068
- **TASK TITLE**: Wire real run execution (step_id linkage + explicit auto-advance), request timeouts, canonical status mapping, real entitlements tier, and residual fabricated claims (D-007..D-018 remainder)
- **CURRENT STATUS**: READY_FOR_REVIEW
- **LAST AGENT**: Devin
- **DATE**: 2026-12-16
- **BRANCH**: `feat/product-reconstruction`
- **HEAD COMMIT**: see `git log` (this doc lands in the same commit)

#### OBJECTIVE & ACCEPTANCE CRITERIA
- [x] Plan tracker advances past "0/4" — frontend passes `step_id` through `stepAgentTool` so the backend ticks plan steps (D-013, `agentLoopApi.ts` `STEPABLE_TOOLS` + plan-step→tool mapping)
- [x] Runs can advance without hand-picking tool+JSON per step — explicit opt-in "Auto-advance plan" driver steps `next pending` until completion, failure, or a P-10 gate (deliberately NOT auto-enabled on dispatch: tool execution must never start uninvited)
- [x] Plan timeline surfaces `running` (▸ accent) and `failed` (✗ danger) step states, not just done/pending (D-013b, `taskTimeline.ts` + `TaskTimeline.tsx`)
- [x] Bosun/composer can no longer hang "Running" forever — `requestAgentJson` has a fetch timeout and `submitComposerPrompt` guards re-submit while a run is active (D-014)
- [x] Sidebar/queue/workspace status unified — `mapRunStatus` maps canonical loop statuses; `executing_tool`/`idle` on live runs no longer collapse to "queued" (D-015)
- [x] Header/Operations tier binds to real `GET /v1/entitlements/status`; unreachable → `community` default, never an invented paid tier (D-008)
- [x] Home "cloud calls metered" claim removed — metering is unmeasured until egress telemetry exists (D-018)
- [x] Marketplace commercial-program claims corrected — publisher filters relabeled "program planned", publish badge no longer asserts a live 85/15 split, `decodeServerPackage` no longer fabricates split terms for packages that omit them (D-012)
- [x] Doctor `details` records no longer leak `[object Object]` — nested values format as `k=name (tools)` summaries (D-017, `apiDecoders.formatDoctorDetailValue`)
- [x] `openWorkspace` decoder no longer injects fake `/workspace/keelway` path, `feat/unified-dev-app` branch, or `42` files when the backend omits them; modal renders "no git repository"/omits count honestly
- [x] Home gate wording distinguishes manifest-level "requires P-10 approval before acting" from a live hold (D-007 remainder)

#### WORK COMPLETED & FILES MODIFIED
- `dev-app/src/lib/agentLoopApi.ts`: plan-step→tool mapping + `stepId` threading; `requestAgentJson` timeout; canonical `mapRunStatus`
- `dev-app/src/components/screens/TasksWorkspace.tsx`: "Plan step" target `<select>` (next pending / specific step), "Auto-advance plan" driver effect, re-submit guard, honest status line
- `dev-app/src/lib/taskTimeline.ts` + `dev-app/src/components/screens/TaskTimeline.tsx`: running/failed plan-step rendering
- `dev-app/src/lib/api.ts`: `fetchEntitlementsStatus` fetcher; `openWorkspace` honest decoder defaults
- `dev-app/src/components/platform/useUnifiedPlatformState.tsx`: tier effect wired to entitlements (with catch → community); manifest merge kept
- `dev-app/src/lib/apiDecoders.ts`: `formatDoctorDetailValue` for nested `details` records
- `dev-app/src/lib/platformApi.ts`: `decodeServerPackage` — no fabricated revenue split on real packages
- `dev-app/src/components/platform/MarketplaceAndDocsViews.tsx`: filter labels + publish badge relabeled as planned program
- `dev-app/src/components/screens/HomeOverviewView.tsx`: gate wording + metering claim fix
- `dev-app/src/components/shell/OnboardingModal.tsx`: honest branch/file-count rendering
- `dev-app/src/__tests__/live-agent-run.test.tsx`: +2 regression tests (auto-advance drive, step_id linkage); duplicate-text assertion fixed
- `docs/engineering/evidence/r04-auto-advance-terminal.png`: live terminal-state evidence
- `core/dev_app_dist/`: rebuilt (`tsc --noEmit && vite build`)

#### TESTS EXECUTED & EVIDENCE
- `npx tsc --noEmit`: clean
- `npx vitest run` (targeted: unified-10view, onboarding-modal, live-agent-run, tokens-and-badges, phase9): **41 passed**; full suite 349 green earlier this session (pre-existing flakes documented)
- Isolated stack (`control-keelway launch`, fresh DBs, real Chrome CDP):
  - Doctor: `templates=test-fixer: VERIFIED (5 tools, confirm_mutation), code-reviewer: VERIFIED …` — no `[object Object]`
  - Marketplace: "3rd-Party (program planned)", "Partner (planned)", real KHub pkg "First-party listing"
  - Dispatched run → auto-advance ON → plan ticked 0/4→2/4→3/4 with real tools (`list_dir`, `search_codebase`, `write_file` succeeded), parked at real P-10 gates requiring "Allow once"; step_4 `run_command pytest -q` **failed** → honest "task failed" everywhere (sidebar "Failed now", workspace "Failed", Bosun "task failed") — no fabricated completion
  - Screenshot: `docs/engineering/evidence/r04-auto-advance-terminal.png`

#### KNOWN RISKS & BLOCKERS
- Auto-advance is opt-in per run; a global default policy would need a product decision (P1 workspace-shell work).
- `run_command` failure surfaced via the timeout/error path honestly; the underlying "pytest -q against empty workspace" semantics is the agent's own step selection, not a platform defect.
- `dev-app/node_modules` is a symlink to the main checkout — intentionally not staged.

#### NEXT RECOMMENDED ACTION
- P1 items: D-016 (Chat view duplicates composer), D-023 (deep links behind onboarding modal), then the Home rebuild + unified session workspace shell per the IA map (`docs/product/`).
