# KEEL-APP-118 — Live-UI Product Stress Test & Remediation (D1–D5)

- **STATUS**: COMPLETED (merged to `main` via PRs #449, #450; docs via #451)
- **LAST AGENT**: Devin
- **DATE**: 2026-12-18
- **BRANCHES**: `fix/new-task-draft-composer`, `fix/stress-test-remaining-findings` (both merged)
- **HEAD**: `1922419c` on `main`

## Objective

Run a live, end-to-end product stress test on the isolated Keelway stack
(`control-keelway launch`, real FastAPI + SQLite WAL + headless Chromium) and
remediate findings. Trigger: owner asked whether frontend dissatisfaction was
unshipped plan work or real defects before committing more build.

## Findings & Dispositions

| ID | Finding | Disposition |
|---|---|---|
| D1 | All "New task"/"Describe a task" CTAs dead — `handleNewTask` closed the workspace (`taskDetailOpen=false`) then focused a composer that only renders when the workspace is open | **FIXED** `ce0acf8c` — draft sentinel opens a clean "New agent run" composer; regression test added; verified live (composer → submit → governed run) |
| D2 | "IDE" nav label rendered a "Tasks"-led view spanning Tasks/Files/Record/Settings | **FIXED** `ac19b128` — label → "Workspace"; live title "Keelway — Workspace" |
| D3 | `POST /v1/tasks` writes to a durable store the UI never reads (UI lists `/v1/agent/runs` only) | **LABELED** `a76f953a` — `/v1/tasks` is the SDK's durable work-item ledger; labeled, not merged |
| D4a | Approvals pane showed "Run pytest Studio CSP suite / waiting 34d" — leaked `INITIAL_PROPOSALS` fixture missing the `isTestEnv` gate | **FIXED** `3167a4a7` — gated; live pane clean |
| D4b | Fresh install seeds sprint/PRD/docs/approval records indistinguishable from real data | **FIXED** `1d10303a` — `seeded:true` on all seed templates + "Seed" SemanticBadge in PM/Product/Automation/Docs-studio; verified live after server restart |
| D5 | Onboarding step 3 prefilled nonexistent `/workspace/keelway` | **FIXED** `428dd9eb` — binds real path from `GET /v1/workspaces`; context bar verified |

## Verified Working (evidence)

- Full governed loop live: run → `write_file` → P-10 gate → UI approval →
  "receipt sealed · seq 3 · allow_once" → file on disk → Merkle head advanced.
- All 12 views render live data; honesty labels ("keyword-planned, not
  model-driven"; "simulated, zero tokens") confirmed.
- MiroFish pricing sim via `pricing-eval`: 96.5 health score, 5/5 personas
  (simulated rationales — not buyer evidence).

## Corrections Recorded

- CEO review's "SSO/SCIM deferred" claim was wrong: OIDC+PKCE, SCIM v2, 2-of-2
  quorum, SIEM export are real backend code. Amended in
  `CEO_HOLD_SCOPE_REVIEW_2026-12-18.md` — true gap is an IdP-validated
  deployment.

## Tests & Evidence

- `pytest tests/test_tasks*` — 31 passed; `tests/test_unified_platform.py` — 26 passed (`.venv/bin/python`)
- dev-app vitest — 356/356 (serial); parallel run resource-flaky under live stack
- Live verification evidence: `/tmp/keelway-evidence-ui-audit/` (31 PNGs, ephemeral)
- `core/dev_app_dist` rebuilt and committed (`1dd82d42`)

## Known Risks / Follow-ups

- Home "start work" surface (Paper 12.12) is a design decision — /design-review.
- CEO review decisions D1–D4 and T10 pilot leads remain the real blockers.
- Vercel account blocked — deploy previews dead repo-wide (account action).
- Merged topic branches on origin not yet deleted (prohibited w/o approval).
