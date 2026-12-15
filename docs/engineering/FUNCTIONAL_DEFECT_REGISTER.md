# FUNCTIONAL DEFECT REGISTER — Keelway Dev App (P0 Reconstruction)

**Audit basis**: isolated runtime stack (`control-keelway launch --state-dir /tmp/keelway-p0-audit`), fresh `$HOME` + fresh DBs, `AUTH_REQUIRED=true`, real headless Chrome driven over CDP. Every claim below was reproduced against the live app **and** cross-checked against the REST API and both SQLite stores (`keelway.db`, `platform_runtime.db`).

**Evidence**: `~/keelway-p0-evidence/` — `onboarding-step{1..4}.png`, `view-*.png` (12 views), `tab-{files,record,settings}.png`, `snap-*.txt` (ARIA trees), this register's API/DB outputs quoted inline.

**Test env**: macOS, `feat/product-reconstruction` @ `3ac1ed40`, server `cli.py dev` on :8894, app at `/app`.

Severity: **P0-Critical** = presents fabricated product state or simulates success; **P0-High** = primary workflow broken/misleading; **P1-Medium** = real defect, degraded trust/clarity; **P2-Low** = polish/copy.

---

## A. Fabricated product state (epistemic-honesty violations)

These are the load-bearing findings. The app renders a convincing-but-fake product layer on top of an otherwise honest backend — violating the AGENTS.md Epistemic Honesty invariant.

### D-001 · Workspace switcher renders 3 nonexistent workspaces — P0-Critical
- **Repro**: Fresh install → sidebar "Active workspace switcher" shows `Sovereign Core`, `HIPAA Sandbox`, `EU FinOps Ledger`.
- **Truth**: `GET /v1/workspaces` → exactly one workspace `ws_cb891bf8` ("workspace" @ `/private/tmp/keelway-p0-audit/workspace`).
- **Root cause**: `dev-app/src/lib/platformRuntimeApi.ts:38-40` — hardcoded fallback array rendered unconditionally when the API list is unavailable/short.
- **Fix**: Bind switcher to `/v1/workspaces`; show the single real workspace; "New workspace" → real bind flow.
- **Test**: e2e — switcher options must equal API workspace set on a fresh DB.

### D-002 · Sidebar/status-bar fabricate workspace path + git branch — P0-Critical
- **Repro**: Sidebar shows `code: /workspace/keelway` and `code: feat/unified-dev-app`; status bar repeats the branch.
- **Truth**: doctor → `root_path=/private/tmp/keelway-p0-audit/workspace · is_git=false · branch=`; `/v1/platform/overview` reports `branch:"main"` (a third, different fabrication).
- **Root cause**: `platformRuntimeApi.ts:38` fallback constants (`branch: "feat/unified-dev-app"`, `path: "/workspace/keelway"`); overview endpoint reports a default when no git context exists.
- **Fix**: Display actual `root_path`; render branch only when `is_git=true`, else "not a git repo"; overview must return `branch: null`.
- **Test**: contract test — overview branch == workspace `git_branch`; e2e on non-git workspace shows no branch.

### D-003 · Fabricated pending P-10 approval + task — P0-Critical
- **Repro**: Tasks queue → "Approvals (1)"; card "Run pytest Studio CSP suite", `cwd: /workspace/keelway`, "waiting 30d". Sidebar seeded tasks "Harden loopback CSP…", "Audit SHA-256 Merkle inclusion proofs".
- **Truth**: zero sessions with `pending_approval` (session JSON `pending_approval: null`); no approvals endpoint returns it. `createdAt: "2026-11-14"` → the "30d" age.
- **Root cause**: `dev-app/src/lib/appStateHelpers.ts:92-132` — `INITIAL_TASKS` + `INITIAL_PROPOSALS` hardcoded fixtures merged into live state.
- **Impact**: A user can "approve" a pytest command that was never requested by any agent — fake governance.
- **Fix**: Approvals/task list sourced solely from session pending_approval + task APIs; fixtures moved behind a dev-only demo flag.
- **Test**: fresh-DB e2e asserts 0 approvals; approving `prop-csp-pytest` must 404.

### D-004 · Client fabricates a successful run when SSE fetch fails — P0-Critical
- **Repro**: Block `/v1/*/stream` (offline/kill server) → dispatch a run → UI still streams `run.started → step.tool_call → step.completed → p10.held/run.completed` and mints a `sha256:…` receipt locally.
- **Root cause**: `platformRuntimeApi.ts:309-322` — `catch { /* offline fallback */ }` pushes `fallbackEvents` including `receiptSha256` computed by `computeLocalFingerprintHex`. Comment says fallback; UI renders it as a real receipt.
- **Impact**: The crown-jewel claim (verifiable execution receipts) can be forged client-side. Worst defect in the register.
- **Fix**: Delete the fabricated event stream. On SSE failure: explicit "Backend unreachable" state + retry; never mint receipts client-side (receipt must come from the committed tape).
- **Test**: contract — no run may reach `completed` without a server-side `tape_sha256`; e2e offline dispatch shows error state, no events.

### D-005 · Seeded PM/Product entities presented as real — P0-High
- **Repro**: PM view → "Sprint 14 · Sovereign Platform", "Milestone: v1.1 Unified GA", 4 issues (KEEL-101..); Product → "3 Active PRDs" (PRD-101 etc.), RICE 90.
- **Truth**: no PM/PRD tables or endpoints hold these; `platformData.ts:292-330` `INITIAL_PM_ISSUES`/`INITIAL_PRODUCT_PRDS`/`INITIAL_USER_FEEDBACK` constants.
- **Fix**: Empty states ("No issues yet — create one") when store is empty; seed only via an explicit demo-mode toggle.
- **Test**: fresh-DB e2e asserts empty-state copy, not KEEL-101.

### D-006 · Hardcoded ops metrics rendered as live telemetry — P0-High
- **Repro**: Operations → "Daily Open-Weight Pool Quota 42,000 / 2,500,000 tokens", "TTFT p50: 148 ms · p95: 390 ms", "Runner Availability: 99.96% (SLO Met)".
- **Truth**: `AutomationAndOpsViews.tsx:382` `const dailyUsed = 42_000;` and literal strings at :414-415. Zero inference traffic on the fresh DB.
- **Fix**: Wire to the real cost/metrics ledger (it exists — see Savings ledger reading $0.00 honestly) or show "No traffic yet".
- **Test**: component test — metrics derive from API payload, not constants.

### D-007 · Home mislabels manifest approval as a live P-10 hold — P0-High
- **Repro**: Home NEEDS ATTENTION → "devops-sre is holding at a P-10 checkpoint" (fresh DB, zero runs).
- **Truth**: Agents view shows `devops-sre` status "Needs approval" — a *manifest* approval/enablement state, not a running execution held at a gate. `platform_p10_quorums` = 0 rows.
- **Fix**: Copy → "devops-sre manifest requires approval before use"; distinguish manifest-gating from run-gating.
- **Test**: fresh-DB home shows manifest-approval phrasing, never "holding at a checkpoint" with 0 runs.

### D-008 · "Active Tier · Pro" contradicts real entitlements — P0-High
- **Repro**: Operations header "Active Tier · Pro"; doctor → `tier=community · status=COMMUNITY`.
- **Root cause**: `subscriptionTier` state defaults to a paid tier unrelated to the entitlements endpoint.
- **Fix**: Tier bound to `/v1/entitlements` (or doctor) response.
- **Test**: tier badge == entitlements tier on fresh install (community).

### D-009 · "OIDC + PKCE Active" with zero providers — P1-Medium
- **Repro**: Security → "OIDC + PKCE Active"; `platform_oidc_providers`/`platform_scim_users` = 0 rows; issuer field empty.
- **Fix**: Badge reflects provider count: "Not configured" → setup CTA.
- **Test**: badge text driven by provider list length.

### D-010 · Compliance "Score: 100%" self-asserted, contradicts SC-7 — P1-Medium
- **Repro**: Security evaluator → "Score: 100%" (SOC2) while doctor/onboarding report Air-Gap SC-7 `4/5 checks, compliant=false`. Score derives from three user-tickable checkboxes.
- **Fix**: Score = evaluated runtime checks (doctor/SC-7), not self-attestation; show failing check names.
- **Test**: score < 100% whenever any runtime check fails.

### D-011 · "Egress open" vs "Offline (setting)" contradiction — P1-Medium
- **Repro**: Home SOVEREIGNTY → "Egress open — cloud calls metered below"; status bar simultaneously "Offline (setting)".
- **Fix**: Single source of truth for egress mode; Home mirrors the actual routing policy (`local_first` set during onboarding ≠ offline anyway — resolve semantics).
- **Test**: home sovereignty copy equals routing-policy setting.

### D-012 · Marketplace implies commercial publisher program — P1-Medium
- **Repro**: Filters "Verified 3rd-Party (85/15)", "Enterprise Partner (80/20)"; all listings are "By Sorvex Labs".
- **Fix**: Remove revenue-split tiers until third-party publishers exist (or label "planned").
- **Test**: no publisher-tier copy without a real second publisher.

## B. Primary-workflow defects

### D-013 · Agent runs are fully manual; plan tracker disconnected — P0-High
- **Repro**: Compose "Summarize the files in this workspace" → Plan run → plan lists 4 steps, stays "0/4". Run sits at PLANNING/"Running now" until the user picks a tool + JSON args and clicks "Run step" per step. After `list_dir` succeeded (flight tape confirms real execution), plan still reads "0/4".
- **Impact**: The primary coding workflow cannot complete itself; a new user cannot tell what to do next. Journey A fails at step "observe execution".
- **Fix**: (a) Auto-advance through plan steps with per-step status; (b) wire executed tool calls to plan items (check off `Inspect workspace files` when `list_dir` runs); (c) surface "run is waiting for a human step" explicitly.
- **Test**: e2e — dispatch run → plan steps tick as tools execute → terminal state reachable without manual tool selection.

### D-014 · Bosun "Draft" → indefinite "Running", zero events, no timeout — P0-High
- **Repro**: IDE → Ask Bosun "What can you do?" → Draft → "Bosun: Running" persists >15s; flight tape still 2 events (nothing executed); no error, retry, or cancel affordance.
- **Root cause**: Bosun dispatch path has no surfaced failure state (request silently dies or stream stalls).
- **Fix**: 15s timeout → error card + retry; record bosun turns to the tape; disable re-submit while running.
- **Test**: e2e — killed backend → Bosun shows "unavailable" within timeout, never stuck.

### D-015 · Status semantics desync across surfaces — P1-Medium
- **Repro**: Same run = "Running now" (workspace), "Queued" (queue), session JSON `status: idle`, `events: 0` while tape holds 2 events.
- **Fix**: One run-state enum end-to-end; session JSON updated on each committed event.
- **Test**: status shown on queue == session `state.status` == tape-derived status.

### D-016 · Chat view duplicates the IDE composer — P1-Medium
- **Repro**: Chat = identical "New agent run" panel + empty "Agent sessions" listbox; no distinct chat experience.
- **Fix**: Merge Chat into the session workspace (per IA rebuild) or give it real thread management.
- **Test**: nav deduplication — one conversational surface.

### D-017 · `[object Object]` leaks into doctor output — P1-Medium
- **Repro**: Onboarding step 1 → Agent Builder Templates → `templates=[object Object]`.
- **Fix**: `JSON.stringify`/`join` the array before render.
- **Test**: snapshot assertion on doctor detail text.

### D-018 · Egress metering claimed but unmeasured — P1-Medium
- **Repro**: Status bar "sent: unmeasured", "No counter yet"; Home claims "cloud calls metered below" with 0 endpoints.
- **Fix**: Implement the egress counter (wrap fetch/socket layer) or drop "metered" claims until real.
- **Test**: a dispatched run with network step increments the counter.

### D-019 · Onboarding workspace default ≠ actual bound path — P2-Low
- **Repro**: Step 3 input prefilled `/workspace/keelway`; actual root `/private/tmp/keelway-p0-audit/workspace`.
- **Fix**: Prefill from `/v1/workspaces` active workspace.
- **Test**: input value == active workspace path.

### D-020 · Onboarding CTA trio ambiguous — P2-Low
- **Repro**: Step 1 offers "Skip — workspace stays local" / "Change in Settings later" / "Continue to provider" — two look like cancels, no primary affordance.
- **Fix**: One primary "Continue", one "Skip setup" ghost button; drop the third.
- **Test**: single primary action per step.

### D-021 · Jargon + ASCII art in a11y tree — P2-Low
- **Repro**: Dialog title "Welcome to Keelway — Verify Runtime" (internal term); Bosun image alt `┌─────┐ ═══·═══ └─────┘` read as content.
- **Fix**: "Set up your workspace"; mark the ASCII decorative `aria-hidden`, alt = "Bosun idle".
- **Test**: axe scan — no raw ASCII accessible names.

### D-022 · Air-gap "Warning" severity on stock macOS — P2-Low
- **Repro**: Onboarding doctor → Air-Gap Compliance Warning `compliant=false · 4/5`; Sandbox Warning `bubblewrap_available=false` (irrelevant on macOS — seatbelt is the correct backend).
- **Fix**: Name the failing SC-7 check; grade bubblewrap NA on Darwin.
- **Test**: doctor on macOS reports seatbelt as satisfying, names the failed SC-7 check.

### D-023 · Deep links land behind onboarding modal — P1-Medium
- **Repro**: `?view=security` on un-onboarded install still gates behind modal; all `cb capture` shots were modal-blocked.
- **Fix**: Modal is fine as first-run gate — but it should state why it blocks and offer "skip" (it does) *and* honor the requested view after dismissal. Verified: dismissal lands on last view — acceptable; keep.
- **Status**: Minor UX note, not a defect — recorded for IA design.

### D-024 · Harness `launch` DOM-check can attach to non-/app target — P1-Medium (test-infra)
- **Repro**: `withCdpPage` falls back to *any* page target; before the selector fix it polled `about:blank` until timeout even though `/app` mounted in 0.5s.
- **Fix**: Fail fast when no `/app` target exists after Chrome nav; log targets on timeout.
- **Test**: launch against fresh dist completes DOM check < 5s.

## C. Verified-real functionality (do NOT regress)

Confirmed against live API/DB — these survive the reconstruction:

| Capability | Evidence |
|---|---|
| 4-step onboarding (model, routing, workspace, first task) | Full walkthrough; honest "nothing runs yet" |
| System doctor (10 checks: DB WAL, air-gap SC-7, HAL, skills manifest, SBOM) | Real results incl. honest warnings |
| Hash-chained audit ledger `keelway_audit_events` | 5→6 chained entries; "Verify chain" → "6 entries · no gaps" |
| Per-task flight tapes | `recordings/task_*.flight.json`: `plan_initialized`, `tool:list_dir` w/ real tree + `tape_sha256` |
| Live run dispatch + manual step executor | `task_1797300424868126000`; `list_dir` really ran (0.58ms) |
| Security scanner | `curl\|sh` + `sk-live-` → "BLOCKED · DANGEROUS_EXECUTION_HOOK" |
| Settings: standing rules, P-10 invariants, manifest registry | Real panels, real manifests (12 rows) |
| Marketplace KHub mirror | Real sha256 digests (22 bundles) — presentation too digest-heavy (UX issue, not fake) |
| Files view | Honest empty state; VS Code honestly `[disabled]` |
| "Simulated" model flag; "Estimates are labeled estimates" | Honest labeling — keep this pattern |
| Task queue + Approvals surfaces + filters + ⌘K/⌘J hints | Functional shell |

**Pattern**: the *backend* is honest; the *frontend* wraps it in fabricated fixtures and client-side simulation. Reconstruction = delete the fixture layer and bind real data, not rebuild the engine.

## D. Open probes (next pass)
- `Inspect & Supervise` per-agent panel depth; "Orchestration map", "Skills library", "Workflow canvas" panes.
- KFlow "Sync Code → Graph" — client-only or backend-compiled; "Cycle (Bounded)" execution against the real DAG engine (`/v1/workflows/dag/runs`).
- "Diagnose Root Cause" / "Apply Patch & Promote Golden Eval" (self-healing) — real or staged.
- `Provision SCIM 2.0 User`, `Sign P-10 Quorum`, `Intercept Tool Call`, `Evaluate Worktree CI Gate`, `MiroFish` simulator — interaction verification pending.
- Command palette (⌘K) coverage; `+ Attach files`, `@ file/symbol`, `/ command` affordances.
- No-Code "Generate Project Blueprint" → verify it writes real PRD/issues/DAG via API vs renders a mock.
