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

### D2 — IA confusion: "IDE" nav renders "Tasks"

Sidebar "IDE" lands on a view titled **Tasks**. The Tasks section under IDE is
designed (NO_CODE_TASKS_V2 §2), but the label mismatch reads as a bug to a
first-time user. Decide: rename nav to "Workspace", or title the pane to match
"IDE".

### D3 — Two parallel task concepts

`POST /v1/tasks` (durable tasks store, returns 201) is invisible to the UI,
which lists `/v1/agent/runs` exclusively. A durable task created via API
silently never appears anywhere. Either surface durable tasks in the queue or
document/deprecate `/v1/tasks` — as-is it is an API footgun.

### D4 — Seeded fixtures on fresh install

Fresh isolated install ships: issue KEEL-101 "In Progress" on Sprint 14,
PRD-101 "IN DELIVERY", and a pending P-10 approval "waiting 34d". On a product
whose stated policy is zero-demo-data, seeded sprint/PRD/approval state blurs
the trust line the product sells on. Recommend gating seeds behind a
`--demo` flag.

### D5 — Minor: onboarding workspace prefill

Step 3 prefills `/workspace/keelway`, which does not exist in the runtime.
Harmless (bind succeeds anyway) but reads careless on first run.

## 4. Correction to CEO_HOLD_SCOPE_REVIEW_2026-12-18

The review claimed "SSO/SCIM deferred" — **wrong**. OIDC+PKCE exchange, SCIM
v2 user provisioning, 2-of-2 P-10 quorum, and SIEM export are real backend
implementations (JWKS verification, SSRF-guarded discovery). The honest gap is
an IdP-validated deployment and SOC 2 posture, not the features. Amended in
place.

## 5. Plan reconciliation (T-board)

The `p0-reconstruction` worktree task board is stale relative to `feat/`:
T7 (in-session approval cards + receipt binding) is shipped and verified
working — saw the full gate→approve→sealed-receipt flow live. T5's "Workflows
view" partially exists as the Automation KFlow studio; whether it satisfies
R-15's observe-only intent needs a diff against the R-15 spec, not a rebuild.
T10 (≥2 pilot leads) remains the actual blocker — nothing in this audit changes
that.

## 6. What to change before more building

1. **Land `fix/new-task-draft-composer`** — restores the core action.
2. **Resolve D3** (task-store duality) — small API decision, large confusion
   surface.
3. **D4 demo-gate** — cheap, protects the product's central honesty claim.
4. Density is the real frontend complaint: Home should become the "start work"
   surface (Paper 12.12 intent) with one dominant action, not a metrics wall.
   That is a design decision, not a bug — bring it to /design-review.
5. Then D1–D4 from the CEO review remain the real gates — especially T10/pilot
   leads. No amount of UI polish substitutes for the first pilot.

## 7. Not tested this pass

- Model-backed agent autonomy (runs are keyword-planned + operator-stepped by
  design; no live LLM was wired in the isolated stack)
- OIDC against a real IdP; SCIM round-trip
- Mobile companion, Files explorer, Record ledger deep-dive, Inbox
- Performance (T9/R-23) — unmeasured
