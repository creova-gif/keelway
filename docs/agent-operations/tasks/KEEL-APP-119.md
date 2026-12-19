# KEEL-APP-119 — Home "Start work" surface + grouped destinations (Paper 12.12)

### TASK HANDOFF RECORD
- **TASK ID**: KEEL-APP-119
- **TASK TITLE**: Home start-work surface + six-destination sidebar (artboard 12.12)
- **CURRENT STATUS**: READY_FOR_REVIEW (PR #454)
- **LAST AGENT**: Devin
- **DATE**: 2026-12-19
- **BRANCH**: `feature/home-start-work-12-12`
- **HEAD COMMIT**: see `git log -1 feature/home-start-work-12-12`

#### OBJECTIVE & ACCEPTANCE CRITERIA
- [x] Home is a start-work surface, not a metrics wall — START WORK hero is the
      dominant element; verified live (screenshot `/tmp/home-start-work-12-12.png`)
- [x] One dominant action: "New agent session" opens the draft composer (verified:
      click → Workspace "New agent run" draft via #449 sentinel)
- [x] In-flight sessions sourced live from `/v1/agent/runs` with resume deep-links
      (verified: no sessions → section hidden, honest; gate row live)
- [x] ATTENTION REQUIRED queue with honest empty state (EmptyState copy, zero fabrication)
- [x] Compact stats honest: ledger shows real `/v1/audit/merkle/proof` result
      ("verified" measured live), egress reports "unmeasured" until measured
- [x] Sidebar = six destinations per 12.12 (verified live: DESTINATIONS +
      Sessions/Projects/Workflows/Extensions/Settings groups)

#### WORK COMPLETED & FILES MODIFIED
- `dev-app/src/components/screens/HomeOverviewView.tsx`: full rebuild per 12.12
- `dev-app/src/components/platform/PlatformViewList.tsx`: PLATFORM_VIEW_GROUPS rendering
- `dev-app/src/App.tsx`: new props wiring; `handleOpenTaskFromHome` removed
- `dev-app/src/__tests__/unified-10view-platform.test.tsx`: assertions updated to 12.12
- `core/dev_app_dist`: rebuilt artifact
- `docs/audits/PRODUCT_STRESS_TEST_2026-12-18.md`: §6 item 2 marked done
- `docs/agent-operations/ACTIVE_TASKS.md`: this row

#### TESTS EXECUTED & EVIDENCE
- `npx tsc --noEmit`: clean
- `npx vitest run unified-10view-platform design-conformance url-routing`: 44/44 pass (30.5s)
- Live (isolated stack, `/tmp/keelway-home-run`): grouped DESTINATIONS nav; hero;
  "New agent session" → draft composer; ATTENTION REQUIRED · 1 real devops-sre
  gate row; RECORD LEDGER "verified" via real merkle proof; EGRESS "unmeasured"

#### KNOWN RISKS & BLOCKERS
- Artboard shows "IDE" under Sessions; implementation keeps "Workspace" (D2 rename
  decision supersedes the older artboard label).
- No in-flight session cards visible in the evidence shot — live stack had zero
  runs; cards render when `/v1/agent/runs` returns non-terminal runs.
- Ledger stat only verifies the head record's proof, not full-chain verification
  (full verification remains a Security-view action).

#### NEXT RECOMMENDED ACTION
- Merge PR #454 after CI; then remaining program items are CEO review D1–D4 + T10 pilots.
