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

## KNOWN RISKS & BLOCKERS

- R-09 is structural (grouped rail); the deeper merges (chat→session workspace, security→Settings tabs) and `?view=` redirect map remain for follow-up R-09/R-13 work.
- SessionContextPanel hides below `lg`; Files tab click-through needs `onOpenFile` (wired in App; tests render the workspace without it — button disables gracefully).
- IA calls Settings children "Trust & Security/Admin/Docs"; nav keeps existing view labels pending R-13 terminology pass (deliberate — avoids doc-title/test churn mid-flight).

## NEXT RECOMMENDED ACTION

Paper.design artboards for new direction (user-supplied file 01M7T488WTKN3AQNQ2K9DB40TN), then R-13 terminology pass (rename view labels + doc titles + tests together) and R-08 e2e smoke journey.
