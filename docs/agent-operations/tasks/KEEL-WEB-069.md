# KEEL-WEB-069 — P1 reconstruction R-09/R-10/R-11: 6-destination nav, actionable Home, unified session workspace

- **TASK ID**: KEEL-WEB-069
- **TASK TITLE**: P1 R-09/R-10/R-11 — grouped nav, Home start-work surface, session context panel
- **CURRENT STATUS**: READY_FOR_REVIEW
- **LAST AGENT**: Devin
- **DATE**: 2025-12-16
- **BRANCH**: feat/product-reconstruction
- **HEAD COMMIT**: (this commit)

## OBJECTIVE & ACCEPTANCE CRITERIA

Per `docs/roadmap/PRODUCT_RECONSTRUCTION.md` P1 items and `docs/design/INFORMATION_ARCHITECTURE.md`:

- [x] R-09: Nav rail reorganized from a flat 12-view list into 6 destinations — Home · Sessions · Projects · Workflows · Extensions · Settings — matching the IA blueprint. Destination headers navigate to the group's primary view; absorbed views render as indented children (deep links and `PlatformViewId` routing unchanged). Settings header opens the rail Settings section.
- [x] R-10: `HomeOverviewView` rebuilt as an actionable developer starting point — "Start work" CTAs (New agent session → live composer, Open a repository → onboarding modal, Browse extensions → Extensions), "Resume a session" (real recent tasks with status chips), kept real "Needs attention" items, and demoted the SC-7/metrics wall to a compact linked status strip (sessions, agents, egress, ledger seq).
- [x] R-11 (increment): Session workspace gains a persistent contextual right panel (`SessionContextPanel`) with real data only — Files (per-path diff aggregation, click-through to Files view), Activity (live receipts), Plan (step status). No fabricated content; honest empty states.
- [x] `tsc --noEmit` clean; `vite build` regenerated `core/dev_app_dist/`.
- [x] `vitest run`: 349/349 pass (52 files).
- [x] Live-verified on isolated stack (:54882): grouped nav renders, Home CTAs/cards render, Session context rail renders with honest empty state.

## WORK COMPLETED & FILES MODIFIED

- `dev-app/src/components/platform/PlatformViewList.tsx`: rewritten — `NAV_DESTINATIONS` 6-group model, header+children rendering, `onOpenSettings`/`settingsActive` props.
- `dev-app/src/components/screens/HomeOverviewView.tsx`: rebuilt as start-work surface (props +`onNewSession`, `onOpenOnboarding`).
- `dev-app/src/components/screens/SessionContextPanel.tsx`: new — Files/Activity/Plan tabbed right rail.
- `dev-app/src/components/screens/TasksWorkspace.tsx`: mounts `SessionContextPanel`; new `onOpenFile` prop.
- `dev-app/src/App.tsx`: wires `onOpenSettings`/`settingsActive`, `onNewSession`→composer, `onOpenOnboarding`, `onOpenFile`→Files nav target.
- `dev-app/src/__tests__/unified-10view-platform.test.tsx`: heading assertion updated for rebuilt Home.
- `core/dev_app_dist/`: rebuilt.
- `docs/engineering/evidence/p1-home-nav.png`, `p1-session-context.png`: screenshots.

## TESTS EXECUTED & EVIDENCE

- `./node_modules/.bin/tsc --noEmit`: clean.
- `./node_modules/.bin/vitest run`: 349 passed / 52 files.
- Isolated stack + browser harness: grouped nav, new Home, Session context rail confirmed via snapshot + screenshots.

## CONTINUATION — deeper destination merges (follow-on commit)

- `dev-app/src/components/platform/DestinationTabs.tsx`: new shared in-canvas tab strip (`role="tablist"`) for merged destination groups.
- `dev-app/src/components/platform/useUnifiedPlatformState.tsx`: `DESTINATION_TABS` map — Projects (Issues/Specs), Workflows (Automations/Builder), Settings (Trust & Security/Documentation/Admin); `renderPlatformCanvas` wraps grouped views in `DestinationTabs` + canvas.
- `dev-app/src/App.tsx`: `ide` task detail now wraps `tasksWorkspaceEl` in `ChatWorkspaceView`'s sessions rail — IDE and Chat share the unified session shell (sessions list + workspace + Session context panel).
- `dev-app/src/components/screens/ChatWorkspaceView.tsx`: rail aria-label "Chat sessions" → "Sessions" (test assertions updated in `chat-sessions.test.tsx`, `unified-10view-platform.test.tsx`).
- Verified live on isolated stack (:61897): `navigation "Sessions"` + `complementary "Session context"` in ide; `tablist "Projects surfaces"` (Issues/Specs), `"Workflows surfaces"` (Automations/Builder), `"Settings surfaces"` (Trust & Security/Documentation/Admin) all switch canvases. Evidence: `docs/engineering/evidence/p1-sessions-shell.png`, `p1-projects-tabs.png`, `p1-settings-tabs.png`.
- `tsc` clean; 349/349 vitest; `core/dev_app_dist/` rebuilt.
- Paper.design file 01M7T488WTKN3AQNQ2K9DB40TN page "12 - App Interfaces": artboards 12.12 (Home · Start work), 12.13 (Sessions · Unified workspace), 12.14 (Projects · Issues + Specs) drawn and screenshot-verified in the file's existing grammar.

## KNOWN RISKS & BLOCKERS

- `?view=` redirect map for absorbed routes remains (deep links land on the absorbed view id, which renders inside its destination tab — acceptable but un-renamed).
- SessionContextPanel hides below `lg`; Files tab click-through needs `onOpenFile` (wired in App; tests render the workspace without it — button disables gracefully).
- IA calls Settings children "Trust & Security/Admin/Docs"; nav keeps existing view labels pending R-13 terminology pass (deliberate — avoids doc-title/test churn mid-flight). Agents catalog relocation to Settings→Agents and docs→Help surface still open.

## CONTINUATION — R-13 terminology pass (follow-on commit)

- `dev-app/src/components/platform/PlatformViewList.tsx`: nav children renamed to IA terms — Projects: Issues/Specs, Workflows: Automations/Builder, Settings: Trust & Security/Help/Admin + **Agents relocated from Sessions into Settings** (catalog = advanced surface per IA old→new map). Sessions children now just IDE/Chat.
- `dev-app/src/components/platform/useUnifiedPlatformState.tsx`: `agents` added to the Settings `DESTINATION_TABS` group; "Documentation" tab → "Help".
- `dev-app/src/lib/routing.ts`: `VIEW_TITLES` renamed to destination language — ide/chat→"Sessions", pm/product→"Projects", automation/nocode→"Workflows", marketplace→"Extensions", security→"Trust & Security", docs→"Help", operations→"Admin".
- ~75 nav-button selectors updated across 11 test files + `url-routing.test.tsx` title assertions.
- Verified live (:62631): nav renders renamed groups; `Keelway — Help`/`Keelway — Agents` doc titles; Agents catalog renders inside Settings tab strip. Evidence: `docs/engineering/evidence/p1-r13-nav-titles.png`.
- `tsc` clean; 349/349 vitest; `core/dev_app_dist/` rebuilt.
- Deliberately out of scope: view-internal heading/copy renames (e.g. "Automation · KFlow DAG…" page headings, P-10→"Approval required" copy pass) — tracked as a follow-up terminology sweep.

## CONTINUATION — R-08 e2e smoke journey (this commit)

- `.cursor/skills/verify-keelway/scripts/control-keelway.mjs`: new `smoke` subcommand — 19 named checks on a fresh isolated DB: shell mounts, per-view no-fabricated-text sweep (13 views, forbidden fixture strings), workspaces contract + phantom-workspace scan, fresh inbox pending state, real run dispatch (`POST /v1/platform/execution/runs`), SSE run-events parse incl. `receipt_sha256`, `/v1/audit/verify` chain validity. Writes `docs/engineering/evidence/r08-smoke.json`.
- First smoke run caught real residual fabrications (regression value confirmed): `platformApi.ts decodeServerIssue` synthesized `sprint`/`milestone` display names ("Sprint 14 · Sovereign Platform", "v1.1 Unified GA") from real `sprint_id`/`milestone_id` values; `PmAndProductViews` hardcoded header badges, synthesized issue descriptions ("Deliver {title} under Seatbelt isolation…"), and seeded `PRD-01`/`PRD-02` phantom ids in draft/known-PRD/feedback pickers. All removed — real backend rows (KEEL-101/PRD-101) now render verbatim; sprint/milestone badges derive from actual issue data.
- `decodeServerFeedback` `linkedPrdId` fallback `"PRD-01"` → `""`.
- Result: **19/19 checks PASS** on fresh isolated stack (:63379) — `run-9885c3f811` streamed 4 real events incl. receipt; audit chain `valid=true entries=6`.
- `tsc` clean; 349/349 vitest; `core/dev_app_dist/` rebuilt.
- Evidence: `docs/engineering/evidence/r08-smoke.json`.
- Remaining latent fixtures (backend-gated, never render live): `platformData.ts` KEEL-102/103/104 + "Sprint 14" strings, `platformActions.ts:126-128` blueprint path synthesizing "Sprint 15 · Blueprint Delivery" issues.

## NEXT RECOMMENDED ACTION

Optional residual copy-level terminology sweep (P-10→"Approval required" etc.) if the user wants the full translation table applied; purge latent fixture ids from `platformData.ts`/`platformActions.ts`; then the P1 reconstruction backlog is closed.

## CONTINUATION — IA terminology sweep + backend seeded-copy translation (this commit)

Copy-level pass completing the IA translation table (`docs/design/INFORMATION_ARCHITECTURE.md` old→new terms) across frontend chrome AND backend-served display copy. Wire/identifier terms deliberately preserved: `p10_*` API fields, `P10` camelCase identifiers, skill names (`kstack/p10-gate`, `kstack/flight-tape-verify`), `flight_tape_sha256` field keys, `4D[code:…]` debug spans, Prometheus metric names (`keelway_p10_quorum_approved_total`), and `provenance_4d` field name.

- **Frontend**: ~76 files — P-10→"approval"/"human approval" (ordered sed + word-order/casing artifact fixes), "flight tape"→"audit record", "4D routing"→"automatic model selection", "lifecycle agents"→"agents", "manifest digest"→"integrity hash", Bosun→"Assistant" chrome copy (component identifiers/imports kept). 18 test files' selectors updated.
- **Backend API-served copy**: `core/platform/workspace_hub.py` (PLATFORM_VIEWS names/summaries, stage names — also renamed stale pre-R-13 labels "Project Manager"/"Documentation"→IA terms), `platform_marketplace.py`, `execution_stream.py`, `enterprise.py` posture titles, `enterprise_identity_siem.py` (Prometheus HELP text, quorum error messages, SIEM event `message`), `step_debugger.py` (`provenance_4d` value "P-10-Gated"→"Approval-Gated"; test assertion updated).
- **Signed KStack manifest**: translated prose in 9 SKILL.md files (`p10-gate`, `plan`, `schedule-ops`, `kbrain-fact`, `kflow-orchestrate`, `modernize`, `qa`, `ship`, `flight-tape-verify`, `investigate`) — digest covers `{name,version,role,permissions,instructions}` so `manifest.json` regenerated via `kstack_registry.export_manifest()`; `verify_manifest()` clean. `kstackSkillsFixture.ts` regenerated from SKILL.md (format preserved).
- **Smoke harness**: `P-10`/`flight tape`/`Flight tape` added to `SMOKE_FORBIDDEN_TEXT` — terminology is now a checkable invariant.
- Verified: smoke **19/19 PASS** on fresh stack (:50856, `run-f4058e00f0`, audit `valid=true entries=6`); tsc clean; 349/349 vitest; 103 targeted pytest green (kstack manifest integrity, enterprise SIEM, step debugger, unified platform, sdk, khub mirror/bundle, doctor, phase8/11/12 parity).
- Remaining documented residue (non-blocking): `?view=` redirect map ids un-renamed; marketing `product-facts.json` untouched (separate surface); docstrings/internal comments retain protocol terms.

## CONTINUATION — latent fixture purge + blueprint honesty (this commit)

- `platformData.ts` (test-gated fixtures): fabricated-brand strings neutralized to clearly-sample values — "Sprint 14 · Sovereign Platform"→"Sprint 1 · Sample Backlog", "Sprint 15 · Ecosystem"→"Sprint 2 · Sample Backlog", "v1.1 Unified GA"→"v0.1 Sample Milestone". Ids (KEEL-10x/PRD-0x) kept — arbitrary fixture keys; one test asserts `PRD-01`.
- `platformActions.ts generateLocalBlueprint` (live prod path): generated draft PRDs no longer claim unearned state — acceptance criteria `met: true`→`false` (generated criteria are proposed, not verified), `riceScore: 89`→`0` (unscored draft), `releaseStage: "in_delivery"`→`"discovery"`, `previewUrl` `http://127.0.0.1:7420/preview/…`→`sandbox://preview/…` (non-navigable scheme — the preview is a simulated form, not a served app).
- `NoCodeBuilderView.tsx`: "Interactive Live App Preview" → "Simulated App Preview" + region aria-label — simulation labeled per epistemic-honesty invariant. Verified live: region renders "Simulated App Preview · Invoice Approval & Audit Portal".
- Verified: smoke 19/19 PASS fresh stack (:51461); tsc clean; 349/349 vitest; dist rebuilt.

## NEXT RECOMMENDED ACTION

P1 reconstruction backlog fully closed — audit, defect register, R-01..R-13, Paper screens, e2e smoke harness, terminology sweep, fixture purge all committed. Optional: sweep marketing `product-facts.json` if that surface joins the IA contract.

## FINAL GATE — full-suite pytest + residual scope decisions

- Full `pytest tests/` (224 files): **1612 passed, 9 skipped**. Two non-code findings:
  - `test_early_access_node_security_suite` fails under Node v24.11.1 — `api/early-access.js` (untouched, CJS) loses its default export under Node-24 ESM resolution. Pre-existing environment issue, unrelated to this branch.
  - `test_mcp_remote_dispatch.py` (6 tests) fails only when pytest is invoked via a relative interpreter path (`../../keelway/.venv/bin/python` → `sys.executable` contains `..`, tripping the MCP stdio traversal guard — the guard working as designed). All 11 pass with an absolute interpreter path.
- Scope decisions recorded: `?view=` legacy ids (`pm`, `product`, …) kept — stable contract identifiers, like wire field names; `web-next/product-facts.json` kept — deliberately test-pinned marketing surface where P-10/Flight-Tape are feature nomenclature (`test_webnext_facts.py:248` asserts `"P-10"` on the homepage).
