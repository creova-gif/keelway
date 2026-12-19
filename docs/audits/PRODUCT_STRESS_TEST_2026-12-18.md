# PRODUCT STRESS TEST — LIVE UI DEEP DIVE

**Date**: 2026-12-18 · **Scope**: Isolated live instance (verify-keelway harness,
own SQLite WAL + token, `~/.keelway` untouched) — onboarding, all 12 views,
governed agent run through the P-10 gate, MiroFish pricing simulator, CLI + API
cross-checks. **Branch context**: `docs/market-audit-ceo-review` +
`fix/new-task-draft-composer`.

> Epistemic honesty note: every claim below cites what was executed and observed
> (`/tmp/keelway-evidence-ui-audit/*.png`, API responses, on-disk readback).
> Simulated surfaces are labeled simulated.

---

## 1. Verdict

**The backend and the governed-run loop are real and strong. The product was
unusable at its front door until today.** Every view renders live data, the
P-10 gate → sealed receipt → Merkle chain path works end-to-end, and honesty
labeling ("keyword-planned, not model-driven"; "simulated, zero tokens") is
genuine. But the primary task-creation path was dead by construction — a wiring
bug, not a design gap — and is now fixed on `fix/new-task-draft-composer`
(commit `ce0acf8c`, verified live).

The "frontend dissatisfaction" decomposes into: (a) the dead entry path — fixed;
(b) information density — 12 dense views where every panel competes for
attention; (c) a handful of IA/labeling confusions below. It is **not** missing
plan work: T7's in-session approval cards are already shipped and working.

## 2. Verified working (evidence)

| Flow | Result | Evidence |
|---|---|---|
| Onboarding (4 steps) | Completes; System Doctor honest — flagged Air-Gap `compliant=false` (4/5) on default config | `onboard-2..4.png` |
| Agents view | 12 lifecycle agents, digests, scopes, P-10 gates, inspect/profile/disable | `agents.png` |
| `POST /v1/agent/run` | 201, 4-step keyword plan, `confirm_mutation` policy | API response |
| Read tool step | `list_dir` succeeded, sandbox rooted at runtime workspace dir | `tasks-live.png` |
| P-10 gate | `write_file` paused → `awaiting_approval` with full pending payload | `workspace-gate.png` |
| UI approval | "Allow once" → toast **"P-10 approved — receipt sealed · seq 3 · allow_once"** → `write_file succeeded` | `post-approve.png` |
| Side effect | `NOTES.md` written to sandboxed workspace; Merkle chain advanced (Record #5, "chain verified") | on-disk readback |
| Task list | `/v1/agent/runs` hydration is correct and live — "0 of 0" was accurate when zero runs existed | `tasks-live.png` |
| Security view | Compliance evaluator (SOC2/HIPAA/ISO27001/GDPR, CC6.1–CC8.1 PASS), secret/prompt-injection scanner, **real** OIDC+PKCE + SCIM v2 + dual-human quorum backends | `view-Security.png`, `core/api/platform_enterprise_routes.py` |
| Automation view | KFlow DAG ↔ AST code bidirectional studio, per-node P-10 locks, zero-drift span sync | `view-Automation.png` |
| Marketplace | KHub air-gapped registry, 22 skills, SHA-256 digests, mirror verifier | `view-Marketplace.png` |
| MiroFish pricing sim | `keelway pricing-eval --schedule calibrated`: health 96.5, 5/5 personas supportive (vs 2/5 legacy), BYOM p50 margin 98.5%, Pro 93.2% | CLI JSON — **persona rationales are simulated by local OpenCore Nano, not real buyer evidence** |

## 3. Defects found

### D1 — CRITICAL · dead task-creation path (FIXED, `ce0acf8c`)

All three create-task CTAs ("New task" ×2, "Describe a task") called
`handleNewTask`, which set `taskDetailOpen(false)` then focused a composer that
only renders when `taskDetailOpen=true`. After leaving the workspace once
(onboarding finish or "← Queue"), **no UI path could start a task** — the
product's core action was unreachable without a page reload.

Fix: `handleNewTask` now opens the Level-2 workspace bound to a draft sentinel
(`NEW_RUN_DRAFT_ID`); the 4 s runs-poll preserves it; it never serializes to
`?task=`. Covered by a new url-routing test; verified live (draft opens,
composer submits, governed run starts). 356/356 vitest pass.

### D2 — IA confusion: "IDE" nav renders "Tasks" (FIXED, `ac19b128`)

Sidebar "IDE" lands on a view titled **Tasks**. The Tasks section under IDE is
designed (NO_CODE_TASKS_V2 §2), but the label mismatch read as a bug to a
first-time user. Resolution: nav label renamed to "Workspace" (the view spans
Tasks, Files, Record, Settings — "IDE" undersold it). Verified live: title is
"Keelway — Workspace", nav button reads "Workspace".

### D3 — Two parallel task concepts (FIXED, `a76f953a`)

`POST /v1/tasks` (durable tasks store, returns 201) is invisible to the UI,
which lists `/v1/agent/runs` exclusively. A durable task created via API
silently never appeared anywhere. Resolution: labeled rather than merged —
`/v1/tasks` is the SDK's durable work-item ledger (`core/sdk/client.py` consumes
it), `/v1/agent/runs` is the execution surface the UI renders. Route docs in
`core/api/routes.py` and SDK docs in `core/sdk/client.py` now state the split
explicitly. `tests/test_tasks`: 31 passed.

### D4 — Seeded fixtures on fresh install (FIXED, `3167a4a7` + `1d10303a`)

Fresh isolated install shipped: issue KEEL-101 "In Progress" on Sprint 14,
PRD-101 "IN DELIVERY", and a pending P-10 approval "waiting 34d". Root cause
split in two:

- **D4a — leaked test fixture.** The consolidated approvals queue used
  `INITIAL_PROPOSALS` without the `isTestEnv` gate every other fixture path
  already had — the "Run pytest Studio CSP suite" card was a dev fixture
  rendering in production. Now gated (`3167a4a7`). Verified live: approvals
  pane shows only the P-10 model explainer, no fixture.
- **D4b — unmarked seeds.** Backend seed templates in
  `core/platform/workspace_hub.py` now carry `seeded: true`; the frontend
  decodes the flag and renders a "Seed" `SemanticBadge` on seeded records
  (`1d10303a`). Verified live after a server restart: PM, Product, Automation,
  and Docs-studio views all show Seed badges; `GET /v1/platform/pm/issues`
  returns `"seeded": true`.

Seeds remain for first-run orientation, but are now honest about what they
are. If zero-demo posture is ever made strict, gate seeding behind a flag —
the marker makes that a one-line change.

### D5 — Minor: onboarding workspace prefill (FIXED, `428dd9eb`)

Step 3 prefilled `/workspace/keelway`, which did not exist in the runtime.
Onboarding now binds the real active workspace path from `GET /v1/workspaces`.
Verified live: context bar shows `/private/tmp/keelway-ui-run/workspace`.

## 4. Correction to CEO_HOLD_SCOPE_REVIEW_2026-12-18

The review claimed "SSO/SCIM deferred" — **wrong**. OIDC+PKCE exchange, SCIM
v2 user provisioning, 2-of-2 P-10 quorum, and SIEM export are real backend
implementations (JWKS verification, SSRF-guarded discovery). The honest gap is
an IdP-validated deployment and SOC 2 posture, not the features. Amended in
place.

## 5. Plan reconciliation (T-board)

The `p0-reconstruction` worktree task board is stale relative to `feat/`:
T7 (in-session approval cards + receipt binding) is shipped and verified
working — saw the full gate→approve→sealed-receipt flow live. T10 (≥2 pilot
leads) remains the actual blocker — nothing in this audit changes that.

**T5 / R-15 disposition (diffed against `docs/roadmap/PRODUCT_RECONSTRUCTION.md`
+ `WHOLE_PRODUCT_REVIEW.md` in the p0-reconstruction worktree, post-decision
D3 scope = observe + trigger on real `/v1/kflow/dags` + `/v1/workflows/*`):**
the Automation view **substantially satisfies R-15** — trigger/schedule/budget
forms exist (cron/webhook/event + token budget), `Run workflow` executes
through the real agent runtime via `LiveExecutionDrawer`, run history is
recorded per session, and the KFlow DAG↔AST studio is the "Advanced" surface
the spec asked for. Residue: "templates first" UX and NL create were premised
on `/v1/workflows/catalog`, which does not exist (stale premise C5 in the CEO
review) — re-scope or drop; and run history does not persist across sessions.
T5 can be marked done with that residue noted.

**Product analytics / error tracking (§3.7 of the market audit follow-up):**
no PostHog/Sentry-class instrumentation exists in dev-app or web-next — and
for a local-first, accountless, zero-egress product that is correct by design,
not a gap to fill with cloud SaaS trackers. Keelway's honest equivalents
already exist: flight-tape telemetry, the SIEM/OTel export surface
(SiemAndObservabilityPanel), and the redacted diagnostic bundle in the Help
Center. The real residue is *opt-in* shareable telemetry for pilot feedback —
a deliberate product decision (D-tier), not default tracking.

## 6. What to change before more building

1. **Land `fix/new-task-draft-composer` + `fix/stress-test-remaining-findings`** —
   restores the core action and clears D2–D5.
2. ~~Density is the real frontend complaint: Home should become the "start work"
   surface (Paper 12.12 intent) with one dominant action, not a metrics wall.
   That is a design decision, not a bug — bring it to /design-review.~~
   **Done (PR #454).** Home now implements artboard 12.12 verbatim: START WORK
   hero ("New agent session" → draft composer, "Set up workspace & model →" →
   settings/models), in-flight session cards from live `/v1/agent/runs` with
   resume deep-links, a per-item ATTENTION REQUIRED queue (P-10 gates, failed
   sessions, drifted rules, gated agents), and a compact honest stat row —
   gates awaiting, record ledger (real `/v1/audit/merkle/proof` check →
   verified/unverified/empty), egress posture ("unmeasured" until measured),
   agents registered. Sidebar collapsed 12 flat views into the six 12.12
   destinations (Sessions/Projects/Workflows/Extensions/Settings groups).
   Verified live on the rebuilt bundle.
3. Then D1–D4 from the CEO review remain the real gates — especially T10/pilot
   leads. No amount of UI polish substitutes for the first pilot.

## 7. Not tested this pass

- Model-backed agent autonomy (runs are keyword-planned + operator-stepped by
  design; no live LLM was wired in the isolated stack)
- OIDC against a real IdP; SCIM round-trip
- Mobile companion, Files explorer, Record ledger deep-dive, Inbox
- Performance (T9/R-23) — unmeasured
