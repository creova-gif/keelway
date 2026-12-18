# WHOLE-PRODUCT CEO REVIEW — Keelway (desktop + web app + goals)

> **Review mode**: HOLD SCOPE (user-selected, D2) — preserve scope; trace failures, edge cases, error paths, readiness.
> **Subject**: Whole product — runtime, CLI, dev-app, desktop shell, mobile, web app, installers, goals — under YC-rejection trigger.
> **Branch**: `feat/product-reconstruction` | **Working plan**: this file | **Date**: 2025-12-14

## Review facts (Step 0 evidence)

### Pre-review system audit
- 12 commits vs `main`, 342 files (+12,288/−10,047), 0 stashes, 0 TODOs in touched code.
- Verification state: 1612 pytest pass / 9 skip, 349/349 vitest, smoke 19/19 fresh DB, tsc clean.
- Design doc: `docs/designs/keelway-dual-mode-sovereign-ide.md` (APPROVED, office-hours 2026-11-04).
- Plan under review (widened): `docs/roadmap/PRODUCT_RECONSTRUCTION.md` (R-15..R-23 open) + product goals docs + all product surfaces.
- Brain: cold (no digests, no learnings, no binding decisions).

### Surface inventory (verified)

| Surface | Status | Evidence |
|---|---|---|
| Runtime (`core/`) | VERIFIED — FastAPI+SQLite WAL, model gateway, sandbox, Merkle recorder, KFlow, KSpaces, KHub, KBrain, governance, healing, debugger | 1612 tests pass |
| CLI + Homebrew | VERIFIED | `cli.py`, `Formula/keelway.rb` v1.1.0 |
| Dev app | VERIFIED — local web UI, honest post-reconstruction | `core/dev_app_dist`, smoke 19/19 |
| Desktop | **PARTIAL — feasibility build only** | `desktop/README.md:5` unsigned, no bundled Python, macOS-arm64 only |
| Mobile | VERIFIED — companion approvals app | `mobile/` Expo, pairs to local server |
| Web (marketing) | VERIFIED — honest claims | `web-next/` on Vercel; downloads page disclaims unsigned installers |
| Installers | **FINDING — 3 divergent scripts** | `bin/install.sh:37` →`~/.keelway/app`; `scripts/install.sh`; `web-next/public/install.sh:14` →`~/.keelway/runtime` |
| Self-host/cluster | VERIFIED files exist | `deploy/` helm/k8s/terraform |
| Cloud | MISSING (by design) | `docs/product/PRODUCT_ECOSYSTEM.md:49` |
| Marketplace rail | PARTIAL — modeled, no commerce | `subscription.py` 85/15 |
| Demand | **FINDING — zero external users** | design doc `keelway-dual-mode-sovereign-ide.md:13` admits it; Assignment (`:70`) unfulfilled |

### 0A. Premise Challenge (product level)

- **Real problem**: eng leads running concurrent coding agents lack auditable coordination — worktree chaos, no receipts for agent mutations, cloud tools disallowed in regulated shops.
- **Do-nothing cost**: a deeply engineered platform with zero external users — the YC rejection signal. The reconstruction fixed honesty; the remaining risk is demand and distribution, not correctness.
- **Solves pain directly?** The *product* targets the pain; the *remaining plan* (P2/P3 UX polish) is mostly not what blocks pilots.

### 0B/0E REALITY rows

```
REALITY: premise-table finding "desktop downloadable app" false — desktop/README.md:5 "feasibility build... Not a shipped product"; cloud MISSING per docs/product/PRODUCT_ECOSYSTEM.md:49; unverified=2
REALITY: premise-table finding "1-command install" divergent — THREE installers: bin/install.sh:37 (->~/.keelway/app), scripts/install.sh:2 (repo-local), web-next/public/install.sh:14 (->~/.keelway/runtime)
REALITY: premise-table finding demand claims unverified — docs/designs/keelway-dual-mode-sovereign-ide.md:70 Assignment has no completion evidence; zero external users
REALITY: already-done finding R-01..R-14 landed (commits 11d38a9d..a26610a2) but checkboxes stale [ ] in docs/roadmap/PRODUCT_RECONSTRUCTION.md
REALITY: surface-check finding /v1/workflows/catalog missing -> R-15 needs re-scope; /v1/kflow/dags confirmed core/api/routes.py:4291; /v1/platform/pm/issues confirmed core/api/platform_routes.py:416
REALITY: binding-decisions pass none recorded — checked docs/roadmap/PRODUCT_RECONSTRUCTION.md:1 (no Binding decisions section; gstack-decision-search empty)
REALITY: numbers finding "745 tests" docs/designs/keelway-dual-mode-sovereign-ide.md:13 stale -> [measured: 1612 pytest per docs/agent-operations/tasks/KEEL-WEB-069.md:103]; "1 command" install -> [measured: 3 installers bin/install.sh:1, scripts/install.sh:1, web-next/public/install.sh:1]
REALITY: deferred-asks pass no linked issue — docs/roadmap/PRODUCT_RECONSTRUCTION.md:1 header has no issue link
REALITY: pr-count pass default 1 PR/wave — no .gstack/ship-policy.json; wave structure in docs/roadmap/PRODUCT_RECONSTRUCTION.md:1
```

`PLAN_REALITY: phase=ceo rows=7/7 missing=none unverified=2 verdict=complete`

### 0C. Dream State Mapping (product level)

```
  CURRENT STATE                          THIS PLAN (held)                     12-MONTH IDEAL
  Deep platform, honest console,  --&gt;    P2/P3 polish + gaps this          --&gt;   Piloted sovereign platform:
  3 installers, unsigned desktop,          review surfaces (installer         2+ teams delegating weekly;
  zero external users                    convergence, desktop signing,      signed desktop; deterministic
                                         demand evidence)                   DAG+receipts as the moat
```

### 0E. Mode

`Mode: HOLD SCOPE; approved decisions: mode-change D2: HOLD SCOPE (whole-product review posture).` Applied: preserve the platform + roadmap direction; trace failures/readiness; no expansion menu; each proposed deferral decided individually.

## Decision Ledger

| ID | Owner | Contract & evidence | Current | Proposed | Status | Exact approval & scope |
|---|---|---|---|---|---|---|
| D2 | user | Review posture after subject widened | SELECTIVE EXPANSION (superseded) | HOLD SCOPE | **approved** | ask_user answer D2: HOLD SCOPE; whole-product rigor |
| R-15 | 0G | Workflows UX; premise stale — `/v1/workflows/catalog` missing; real: `/v1/kflow/dags` core/api/routes.py:4291 | In backlog P2 | Defer / Keep+re-scope | **decided** | D3: Keep, re-scoped onto real `/v1/kflow/dags` + existing `/v1/workflows/*` routes |
| R-16 | 0G | Extensions UX (KHub marketplace) | In backlog P2 | Defer / Keep | **decided** | D4: Defer to TODOS.md |
| R-17 | 0G | Parallel sessions — the design-doc wedge | In backlog P2 | Keep (recommended) | **decided** | D5: Keep in scope |
| R-18 | 0G | PM+Product merge; API verified platform_routes.py:416 | In backlog P2 | Defer / Keep | **decided** | D6: Defer to TODOS.md |
| R-19 | 0G | Approvals UX — bind receipts to real tape seq | In backlog P2 | Keep (recommended) | **decided** | D7: Keep in scope |
| R-20 | 0G | Admin surface (OIDC/SCIM, quorum, SLO) | In backlog P3 | Defer / Keep | **decided** | D8: Keep in scope (user overrode defer rec) |
| R-21 | 0G | Experience tiers | In backlog P3 | Defer / Keep | **decided** | D9: Defer to TODOS.md |
| R-22 | 0G | Accessibility pass | In backlog P3 | Defer / Keep | **decided** | D10: Defer to TODOS.md |
| R-23 | 0G | Performance (virtualized lists, bundle split) | In backlog P3 | Defer / Keep | **decided** | D11: Keep in scope (user overrode defer rec) |
| W-1 | 0G finding | Three divergent installers violate stated "1-command install" (design doc :57); conflicting INSTALL_DIRs | 3 scripts ship | Converge to one canonical installer / defer | **decided** | D12: Add convergence fix — canonical `web-next/public/install.sh`, others become wrappers/removed; one layout for doctor/tests |
| W-2 | 0G finding | "Desktop downloadable app" is the stated product; reality = unsigned feasibility build, no bundled runtime | Feasibility only | Add signing+bundling path to plan / defer | **decided** | D13: Defer signing — pilots install via converged curl installer + local web UI; DESKTOP_DISTRIBUTION.md 4-phase rollout resumes after demand evidence |
| W-3 | 0G finding | Demand validation: design-doc Assignment (:70) unfulfilled; zero users; YC blocker | No outreach evidence | Add pilot-outreach gate item / defer | **decided** | D14: Add pilot-outreach gate — complete 5-lead interview cycle + verify install-on-clean-machine; tracked deliverable gating remaining build |

**Scope after 0D**: Kept = R-15 (re-scoped), R-17, R-19, R-20, R-23 + W-1 (installer convergence) + W-3 (pilot-outreach gate). Deferred to TODOS.md = R-16, R-18, R-21, R-22 + W-2 (desktop signing). Zero unresolved decisions.

## 0I. Temporal Interrogation — accepted scope

Implementation sequence for the held + approved wave. W-3 runs in parallel as a process track.

```
  HOUR 1-4 (foundations):  W-1 installer convergence — canonicalize web-next/public/install.sh
                           (-> ~/.keelway/runtime); bin/install.sh + scripts/install.sh become
                           thin wrappers or get deleted; doctor learns ONE layout. Smallest item,
                           unblocks W-3's clean-machine verification.
  HOUR 4-16 (core wedge):  R-15 Workflows UX re-scoped — observe + trigger on real
                           /v1/kflow/dags + /v1/workflows/* routes (not authoring).
                           R-19 Approvals UX — cards in-session, receipts bound to real tape seq.
  HOUR 16-40 (the wedge):  R-17 Parallel sessions — worktree lifecycle: create / compare /
                           pause / cancel / cleanup. Biggest risk item; lands after UX shells exist.
  HOUR 40+ (kept P3):      R-20 Admin surface — needs a scope floor (which sub-surfaces this wave).
                           R-23 Performance — measure first (p95 probe) before virtualizing.
  PARALLEL (process):      W-3 pilot-outreach gate — 5-lead interview cycle (start: Rigel @Rootly)
                           + install-on-clean-machine verification using W-1's output.
```

**Ambiguities surfaced** (non-blocking; resolved as recommendations in Sections/tasks unless flagged):
- W-1: wrapper-vs-delete for the two legacy scripts — recommend wrappers→deprecate; check README/CI references first.
- R-15: observe+trigger vs authoring — scope fork worth a decision row (asked in Section 4).
- R-20: which admin sub-surfaces land this wave — scope floor worth a decision row (asked in Section 4).
- R-17: worktree strategy (same-repo `git worktree` vs clone-per-session) — recommend same-repo worktrees under `~/.keelway/worktrees/`; session-state persistence across runtime restart must be specified.
- R-19: approve-while-streaming + double-approve idempotency — specify in design.
- R-23: measure-first ordering — recommendation, not a fork.

**Feasibility blockers**: none. All accepted items have verified API anchors (`/v1/kflow/dags` routes.py:4291, `/v1/platform/pm/issues` platform_routes.py:416, tape/approval machinery in core/).

**Effort (human-team / CC+gstack)**: W-1 ~1-2d / ~2h (research+bugfix ratio); W-3 ~1-2w process / ~2h assist; R-15 M ~2-3d / ~3h (feature); R-19 S-M ~1-2d / ~2h; R-17 L ~1-2w / ~1-2d; R-20 L ~1-2w / ~1-2d; R-23 M ~2-4d / ~4h.

## Section 1: Architecture Review

**Current scope** (published): HOLD SCOPE. Kept: R-15 (rescoped, D3), R-17 (D5), R-19 (D7), R-20 (D8), R-23 (D11). Added: W-1 installer convergence (D12), W-3 pilot-outreach gate (D14). Deferred: R-16 (D4), R-18 (D6), R-21 (D9), R-22 (D10), W-2 (D13). Pending: none.

### System architecture — full product

```
                        +==================================+
                        |  web-next marketing (Vercel)      |
                        |  + /install.sh — UNSIGNED curl    |  <- supply-chain surface
                        |    script, installs to            |
                        |    ~/.keelway/runtime             |
                        +=================+================+
                                          | curl | bash  (W-1: ONE canonical)
                                          v
   +====================================================================+
   | HOST: ~/.keelway/runtime                                           |
   |   cli.py — keelway dev/doctor/chat  +  uvicorn FastAPI @127.0.0.1   |
   |   +----------------------------------------------------------------+
   |   | core/ runtime: model gateway | KFlow DAG | KSpaces | KBrain    ||
   |   |                KHub registry | governance/quorum  | healing    ||
   |   |                sandbox (Seatbelt) | Merkle tape + receipts     ||
   |   +----------------------------------------------------------------+
   |        |                       |                          |
   |        v serves                v REST /v1/*               v REST
   |   +---------+        +------------------+        +-----------------+
   |   | dev-app |        | /v1/worktrees    |        | /v1/agent/*      |
   |   | (React  |        | + orchestration/ |        | approve, quorum- |
   |   | dist,   |        | worktree.py      |        | approve, rules   |
   |   | 6 dest) |        | WorktreeSession  |        | tape seq         |
   |   +---------+        +------------------+        +-----------------+
   |        ^                                                   |
   |        |            +------------------+                   |
   |        |            | desktop/ Tauri   |  <- W-2 deferred  |
   |        +----------- | (feasibility,    |    curl+web UI is |
   |        embedded     |  unsigned)       |    the pilot path |
   |                     +------------------+                   |
   +===========================================================+|
                          ^                                    |
             LAN pairing  |                                    v
        +-----------------+---------+              approvals -> receipt
        | mobile/ (Expo)            |              bound to tape seq
        | companion approvals only  |              (R-19 UX binds these)
        +---------------------------+

   ALL flows ----> append-only hash-chained tape + Prometheus + SIEM
                        (the moat: deterministic DAG + receipts)
```

### Findings

- **F1.1 OK — real anchors**: R-17 is not net-new backend. `POST/GET /v1/worktrees` (routes.py:4590), `WorkspaceFilesystem.create_worktree(task_id, base_ref)` (workspace_fs.py:409), `WorktreeSession` (orchestration/worktree.py:56). R-19 anchors: `/v1/agent/approve/{task_id}`, `/v1/agent/quorum-approve/{task_id}` (routes.py:2342/2407). The kept items are UX + lifecycle-completeness work.
- **F1.2 WARNING — session durability unverified**: single uvicorn process + SQLite WAL is correct for single-user pilot; whether `WorktreeSession` state survives a runtime restart is unverified → verification owner: R-17 implementation task.
- **F1.3 WARNING — unsigned curl|bash on public URL**: `web-next/public/install.sh` has no checksum/signature verification (grep clean). Converging on it (W-1) makes the *unverified* script canonical. Mitigation candidate: checksum-pinned manifest + signature — see Section 3 decision row.
- **F1.4 OK — bind posture**: default host 127.0.0.1; `0.0.0.0` only via explicit `keelway mobile` pairing path (cli.py:1798).
- **F1.5 SPOF map**: SQLite single-writer (fine for pilot; team scale → documented non-goal), single runtime process (R-17 must define resume), KStack signed-manifest integrity verified post-sweep.
- **Rollback posture**: curl install → `--uninstall`/`--purge` exists in the canonical script; worktree sessions → `git worktree remove` cleanup path must be part of R-17.

**Decision gate**: no new choice in this section — F1.3 carries to Section 3; F1.2 to tasks.

## Section 2: Error & Rescue Map

Accepted-scope capabilities, their failure mechanisms, and rescue posture. Owner column = who verifies unknown rescue behavior before implementation.

```
  CAPABILITY / CODEPATH        | WHAT CAN GO WRONG                  | EXCEPTION CLASS
  -----------------------------|------------------------------------|--------------------------
  install.sh (canonical)       | no python3.11 / no git / no curl    | missing-prereq (exit 1)
                               | partial install (clone ok, venv ko) | SetupError
                               | --purge while runtime running       | RuntimeBusy
                               | INSTALL_DIR collision (legacy paths)| LayoutConflict
  -----------------------------|------------------------------------|--------------------------
  /v1/worktrees create         | dirty repo / missing base_ref       | GitError / ValueError
                               | disk full, quota                    | OSError
                               | task_id collision (dup session)     | ConflictError
  -----------------------------|------------------------------------|--------------------------
  WorktreeSession lifecycle    | runtime restart mid-run             | SessionLost / orphan wt
                               | cancel mid-agent-command            | KillTimeout
                               | cleanup w/ uncommitted agent edits  | DirtyWorktree
  -----------------------------|------------------------------------|--------------------------
  /v1/agent/approve (R-19)     | double-approve click                | idempotency — verify
                               | approve while SSE stream closing    | race — verify
                               | quorum timeout / deny               | QuorumTimeout / Denied
  -----------------------------|------------------------------------|--------------------------
  /v1/kflow/dags (R-15)        | empty DAG list                      | nil — empty state
                               | cyclic DAG render                   | infinite loop — verify
                               | fetch fail mid-poll                 | HTTPError -> toast
  -----------------------------|------------------------------------|--------------------------
  LLM/agent calls (existing)   | malformed/empty/hallucinated JSON   | structured-output healing
                               | refusal / budget exhaustion         | already handled in core/
  -----------------------------|------------------------------------|--------------------------

  EXCEPTION CLASS           | RESCUED? | RESCUE ACTION                        | USER SEES
  --------------------------|----------|--------------------------------------|------------------------
  missing-prereq            | partial  | script prints prereq + exits         | clear msg — VERIFY
  SetupError (partial inst) | partial  | --uninstall exists; resume path?     | re-run hint — GAP
  LayoutConflict            | unknown  | W-1 must define migrate/abort        | unknown — GAP
  GitError / ConflictError  | partial  | API returns 4xx; audit logged        | toast — OK
  SessionLost / orphan      | unknown  | resume semantics UNVERIFIED          | unknown — GAP
  KillTimeout               | unknown  | cancel escalation path               | unknown — GAP
  idempotency (approve)     | verify   | server dedupe by task_id+seq?        | verify — GAP
  QuorumTimeout / Denied    | Y        | deny message + SIEM event (verified) | explicit deny — OK
  cyclic DAG                | unknown  | render guard needed                  | UI hang — GAP
  --------------------------|----------|--------------------------------------|------------------------
```

**GAPs (require owner verification before implementation):**
1. `LayoutConflict` — W-1 must define behavior when `~/.keelway/app` (legacy) already exists: migrate, abort, or coexist. Owner: W-1 task.
2. `SessionLost`/orphan worktrees on runtime restart + `KillTimeout` cancel escalation — R-17 must specify resume/cleanup invariant. Owner: R-17 design.
3. Approve idempotency + approve-while-stream-closing race — R-19 must bind to real `task_id` + tape seq dedupe. Owner: R-19 design; verify `routes.py:2342` handler behavior.
4. Cyclic DAG render guard — product-facts claims cyclic KFlow support; the UI needs a cycle-safe layout. Owner: R-15 design.

No catch-all handlers observed in the mapped paths; existing deny/quorum failures already surface via SIEM + toast (verified during terminology sweep).

## Section 3: Security & Threat Model

| Threat | Likelihood | Impact | Plan mitigates? |
|---|---|---|---|
| **Supply chain**: unsigned `install.sh` served over HTTPS from Vercel; curl\|bash executes arbitrary payload if repo/CDN compromised | Med | High | **Partial** — W-1 converges scripts but adds no integrity check. Decision row W-4 below. |
| Agent command exec inside worktrees escapes sandbox | Low | High | Yes — Seatbelt/bubblewrap sandbox + P-10 gates are invariants (AGENTS.md §6.3); verify worktree exec path is sandboxed (task). |
| Approval spoofing / replay | Low | High | Yes — Tier-3 crypto nonce + quorum; R-19 must bind approval→receipt→tape seq (already machinery). |
| LAN exposure via `keelway mobile --host 0.0.0.0` | Med | Med | Partial — pairing ceremony is trust boundary; verify pairing token scope/expiry (task). |
| IDOR on `/v1/*` routes | Low | Med | OK — `Depends(require(Permission.*))` + `current_principal` observed on worktree/approval routes. |
| Secrets in tape/audit | Low | High | Invariant §6.2 — redaction verified in reconstruction sweep. |
| Prompt injection via KHub skills rendering in UI | Med | Med | SKILL.md prose renders verbatim (Marketplace); content sanitized? — verify owner: R-16 (deferred) / note. |
| `install.sh --purge` data destruction | Med | Med | Exists in canonical script; must require explicit confirm + refuse while runtime running (W-1 spec). |
| Legacy install-dir confusion (`~/.keelway/app` vs `runtime`) leaking old binaries | Med | Med | W-1 LayoutConflict gap (Section 2) covers. |

**New choice — W-4 installer integrity**: the canonical public installer is unsigned. Under HOLD's "necessary safeguards to meet stated criteria," a checksum/signature story is arguably required for a curl\|bash distribution — but it is also adjacent to the approved convergence scope. Asking via 0D.

## Section 4: Data Flow & Interaction Edge Cases

D15 resolved: W-4 checksum+manifest pin added to W-1 scope.

### New data flows (accepted scope)

```
R-17 session:  POST /v1/worktrees -> git worktree add -> agent exec (sandboxed)
               -> SSE events -> approve gate -> receipt -> tape -> compare/merge -> cleanup
   shadow:     task_id nil -> 422 | empty -> 422 (verify) | git fail -> 4xx+audit |
               dup task_id -> conflict? (verify) | restart -> orphan? (verify) | cancel -> kill escalation
R-19 approve:  POST /v1/agent/approve/{task_id} -> quorum check -> nonce -> receipt -> tape seq
   shadow:     double-POST -> idempotent? (verify) | stream-closing race -> ? (verify) |
               deny path -> explicit Denied + SIEM (verified)
R-15 observe:  GET /v1/kflow/dags -> list -> dag detail -> run state poll
   shadow:     empty -> empty state | cyclic -> render guard (GAP) | poll fail -> toast+retry
W-1 install:   curl script -> prereq check -> fetch manifest -> verify SHA-256 (W-4) -> extract
               -> venv -> keelway doctor
   shadow:     legacy ~/.keelway/app present -> LayoutConflict policy (GAP) | purge while
               running -> refuse (spec) | partial install -> resume/abort path (GAP)
```

### Async ordering — approval gate

Invariant: an approval must mint exactly one receipt bound to one tape seq.
Racing ops: `POST /v1/agent/approve/{id}` (click A) vs `POST /v1/agent/quorum-approve/{id}` (click B), vs SSE stream close.
- Order 1 (A→B): second POST sees already-approved state → must 409 or no-op, not double-receipt. **Verify handler dedupe.**
- Order 2 (stream closes mid-approve): approval POST lands while runtime tears down SSE — receipt still writes? tape fsync ordering? **Verify.**
- Regression proof: integration test issuing both approve calls concurrently + asserting exactly one receipt row. **Task for R-19.**

### Interaction edge cases

| INTERACTION | EDGE CASE | HANDLED? | HOW |
|---|---|---|---|
| Approve button | Double-click / stale submit | VERIFY | server-side dedupe by task_id+seq (test) |
| Session pause/cancel | Cancel mid-agent-command | VERIFY | kill escalation; orphan proc sweep on restart |
| Worktree cleanup | Uncommitted agent edits on delete | VERIFY | refuse w/ diff summary vs force flag |
| Workflows view | Cyclic DAG render | GAP | cycle-safe layout algorithm required (R-15) |
| Workflows view | Empty DAG list | OK pattern exists | reuse empty-state convention |
| install.sh | Re-run over existing install | GAP | idempotent install / upgrade path spec (W-1) |
| install.sh | --purge while `keelway dev` running | GAP | refuse-if-running check (W-1 spec) |
| Dev app nav | Back button / stale `?view=` | OK | 6-dest IA, stable ids (documented) |
| Inbox approvals | Zero vs large queue | OK pattern | virtualize under R-23 if measured hot |

**Two scope forks surfaced for 0D** (recorded as pending rows before asking):
- R-15 sub-scope: observe+trigger vs authoring DAGs in the Workflows view.
- R-20 scope floor: which admin sub-surfaces land this wave (OIDC/SCIM/quorum/SLO all, or a floor).

### Decisions applied (Sections 3–4)
- D15: W-1 scope += release manifest + SHA-256 verification before extraction; Homebrew remains the already-verified channel.
- D16: R-15 = observe + trigger only. No DAG authoring this wave; cycle-safe render guard required.
- D17: R-20 = bounded floor — identity/quorum status (read-mostly), real SLO telemetry, deployment topology. SCIM/OIDC write paths deferred to TODOS.md.

## Section 5: Code Quality Review

- **Duplicated behavior (being fixed)**: three installers were the worst duplication in the repo — W-1 retires two. `scripts/install.sh` vs `bin/install.sh` vs `web-next/public/install.sh` shared prereq-check + venv logic with divergent layout. Post-convergence: one impl, two wrappers.
- **Naming**: retained `p10_*`/`flight_tape_*`/`provenance_4d` wire identifiers are contract names, not display copy — documented boundary post-sweep; new code must not reintroduce codenames in display surfaces (smoke harness enforces).
- **Over-engineering watch**: platform breadth (~16 phases) is a strategy fact, not a code smell — flagged at premise level; per-item implementation must follow existing idioms (dev-app platform views, `core/api` route+Depends pattern, Pydantic v2).
- **Fragility watch**: `generateLocalBlueprint` honesty fixes landed; new local-first generators must default `met:false`/unscored (pattern now established — reuse it).
- No new methods reviewed (plan is roadmap-level); cyclomatic/complexity flags apply at implementation time via /review on each PR.

**Decision gate**: no new choice.

## Section 6: Test Review

New behaviors and their required coverage:

| NEW BEHAVIOR | TEST TYPE | HAPPY | FAILURE | EDGE |
|---|---|---|---|---|
| Canonical installer + manifest verify (W-1+W-4) | integration (shell) | install dry-run green | checksum mismatch → abort before extract | re-run idempotent; legacy dir present → LayoutConflict policy |
| LayoutConflict policy | unit | fresh install | legacy `~/.keelway/app` → defined abort/migrate | both dirs present |
| Worktree create/cancel/cleanup (R-17) | integration | create→exec→cleanup | git fail → 4xx+audit | dup task_id → conflict; restart → orphan sweep |
| Approve idempotency (R-19) | integration (concurrent) | one approve → one receipt | concurrent double-POST → exactly one receipt | stream-closing race |
| Quorum deny (existing) | — | — | deny → Denied+SIEM (verified existing) | — |
| Cyclic DAG render (R-15) | unit (layout) | acyclic renders | cyclic input → no hang, marked cycle | self-loop |
| R-20 SLO/identity panels | smoke + unit | real metrics render | missing metrics → honest empty | — |
| Install-on-clean-machine (W-3) | manual verification | fresh macOS/Linux box installs | — | — |

- `no_claim` notes: shell-install tests prove script logic, not host diversity (clean-machine check is W-3's job); approve-race test proves dedupe, not quorum crypto (already covered).
- 2am test: concurrent approve dedupe + install checksum-abort. Hostile-QA test: cyclic self-loop DAG. Chaos test: kill runtime mid-worktree-run → orphan sweep on restart.
- Flakiness: worktree tests must not depend on timing — use barrier/release points, not sleeps.
- Pyramid check: unit for dedupe/layout/cycle-guard, integration for worktree+approve, smoke additions for new views, manual for clean-machine — sane shape.

**Decision gate**: no new choice — coverage requirements recorded; each per-item PR adds its tests.

## Section 7: Performance Review

- R-23 mandate: **measure before optimizing** — p95 probe on approval queue, DAG list, worktree list, tape replay before virtualization/bundle-split work lands.
- Probable hot paths: tape replay read (hash-chain verify is O(n) per load — verify pagination), SSE fan-out per session (fine at pilot scale), dev-app single bundle size (unmeasured → measure under R-23).
- N+1: `/v1/platform/pm/issues` and DAG list — verify batched fetch at implementation.
- Memory: worktree sessions hold git state — cap concurrent sessions (recommend explicit limit, R-17 spec).
- No measured problem exists today → R-23 work is evidence-gated, matching the deferred-but-measured rule.

**Decision gate**: no new choice.

## Section 8: Observability & Debuggability

- The tape+audit chain IS the observability product — R-19 binding approval→receipt→seq strengthens the demo loop.
- **GAP**: no orphan-worktree metric — R-17 should emit `keelway_worktree_orphans` gauge + `keelway doctor` check (recommendation, folds into R-17 spec).
- **GAP**: install funnel is dark (local-first, no phone-home — honest and correct; `keelway doctor` output is the support artifact; document doctor capture in pilot runbook — W-3).
- Prometheus + SIEM exist; new surfaces must emit metrics in existing registry (naming: `keelway_*` unhyphenated — invariant).
- Runbooks: pilot runbook = install → doctor → first session → first approval→receipt — owned by W-3.

**Decision gate**: no new choice.

## Section 9: Deployment & Rollout

- Deploy surface = installer scripts + release manifest + Homebrew formula + Vercel site (dev-app ships inside runtime dist).
- Order: converge installers + manifest (W-1/W-4) → verify --dry-run + doctor → publish manifest → then pilot outreach verification (W-3 uses the converged path).
- Rollback: git revert of script changes; manifest is additive (old installs unaffected); Homebrew formula untouched.
- Deploy-time risk: a manifest/sha mismatch must **hard-fail** (never silent-install older bytes).
- Post-deploy smoke: `--dry-run` clean env + `keelway doctor` + first-run boot on fresh port (smoke harness already covers the app layer).

**Decision gate**: no new choice.

## Section 10: Long-Term Trajectory Review

- Reversibility: R-17 git-worktree approach = 5/5 (git-native, removable); W-1 convergence = 4/5 (legacy dirs may persist on user machines — documented LayoutConflict policy); R-20 bounded floor = 5/5 (additive reads).
- Debt retiring: three-installer debt (W-1); stale-checkbox debt (task: refresh roadmap checkboxes).
- Debt watch: W-2 deferred → "desktop app" marketing claim stays aspirational; downloads page already honest ("publish once signed") — keep it that way.
- Knowledge concentration: AGENTS.md strong; add canonical install layout to `docs/engineering/` when W-1 lands (task).
- 1-year question: one installer + one layout + worktree sessions = obvious to a new engineer; the moat (DAG+receipts) is the durable asset.
- Path dependency: R-17 on git worktrees aligns with the design-doc wedge — no conflict with deferred desktop (Tauri wraps the same runtime later).

**Decision gate**: no new choice.

## Section 11: Design & UX Review (UI scope present)

- IA post-reconstruction: 6-destination shell. R-15 Workflows view needs a home — recommend placement under the existing destination structure per R-11/R-13 conventions (implementation task; designer picks exact slot).
- Interaction-state map (new views must cover all five states):

```
  FEATURE            | LOADING | EMPTY | ERROR | SUCCESS | PARTIAL
  -------------------|---------|-------|-------|---------|--------
  Workflows (R-15)   | skel    | "no DAGs" | toast+retry | dag graph | degraded detail
  Sessions (R-17)    | skel    | "no sessions" | spawn fail | live grid | partial stream
  Approvals (R-19)   | pending | queue empty | deny explain | receipt card | quorum pending
  Admin floor (R-20) | skel    | honest empty | metrics absent note | SLO panels | partial registry
```

- The approval→receipt moment is the demo's emotional peak — receipt must be visible in-session, not buried (R-19 spec).
- Journey: install → doctor → first session → first approval→receipt → tape replay = the pilot arc (W-3).
- AI-slop risk: low — KDS tokens + honest data already enforced; new views reuse platform-view conventions.
- Recommend `/plan-design-review` on the R-15/R-17 view designs before implementation (installed).

## Outside Voice — Independent Plan Challenge (provider: codex, gpt-6.1-sol)

`OUTSIDE_STATUS: completed` — VERDICT: FINDINGS (6× High). Each verified against cited source before integration.

### Verified findings + ledger rows

| ID | Finding (verified) | Evidence | Disposition |
|---|---|---|---|
| OV-1 | R-15 trigger would seal fabricated execution: `run_kflow_dag` defaults `git_head_sha="c5eb183d2f9a0"`; `execute_dag(node_executor=None)` fabricates `"Executed {tool} by {role}"` results into a proof packet | routes.py:4363-4365, engine.py:128-132 | **D18**: observe-only this wave (trigger dropped; no-executor run path flagged as hazard) |
| OV-2 | R-17's "isolation" is cosmetic today: `AutonomousAgentLoop(workspace_fs=_workspace_fs)` binds GLOBAL fs (routes.py:1820); `WorktreeSession.run_command` = unrestricted `create_subprocess_shell` + inherited env (worktree.py:24-42) bypassing the sandbox invariant; `EphemeralWorktreeManager` **silently copies the whole repo** when `git worktree add` fails (worktree.py:73-84) — fake worktree, no branch | worktree.py:24-42, 73-84; routes.py:1820 | **D19**: applied — R-17 scope expanded: per-task WorkspaceFilesystem binding + sandboxed exec + silent-copy → hard error |
| OV-3 | `approve_pending(approved: bool)` binds no expected action identity/tape seq — stale approve can authorize a different pending action | agent_loop.py:521-526 | **D20**: applied — `approve_pending` gains expected action-identity binding (folded into R-19 contract) |
| OV-4 | `quorum-approve` accepts `principal_id`+`role` from payload — one authorized caller can submit two invented identities; quorum checks distinct strings only | routes.py:2413-2415, quorum.py:139-148 | **D21**: applied — quorum-approve derives principal_id from authenticated principal, role validated against entitlements |
| OV-5 | W-3 is a parallel track, not a gate — no blocking checkpoint or failure disposition; design doc criterion = 2/5 pilots on real repos w/ repeat usage | WHOLE_PRODUCT_REVIEW 0I; design doc :53-54 | **D22**: applied — W-3 becomes blocking checkpoint before R-20/R-23 proceed |
| OV-6 | W-4 checksum-manifest is bootstrap-weak: compromised installer can skip verify or substitute manifest+artifact; repo already publishes signed `SHA256SUMS.txt` | release-artifacts.yml:58 | **applied as mechanism refinement under D15's approved scope** — canonical installer verifies against the signed release chain; trust bootstrap spec'd in task |

### Decision ledger additions (Outside Voice)

- **D18 (OV-1)**: R-15 narrowed again — **observe-only this wave**. `/v1/kflow/dag/{id}/run` with no executor fabricates results + proof packet; trigger UX withheld until a real executor contract exists. The no-executor path itself flagged as a hazard to fix in implementation.
- **D19 (OV-2)**: R-17 scope expanded to its own contract — per-task `WorkspaceFilesystem` bound to the real git worktree (not global `_workspace_fs`), commands routed through Seatbelt/bubblewrap sandbox, silent-copy fallback becomes a hard error.
- **D20 (OV-3)**: `approve_pending` gains expected-action binding — API/UI submit action identity at prompt time; stale-approval mismatch rejects explicitly. Folded into R-19 contract.
- **D21 (OV-4)**: `quorum-approve` derives `principal_id` from the authenticated principal and validates `role` against entitlements — two-human quorum bound to two real principals. Standalone fix.
- **D22 (OV-5)**: W-3 is now a **blocking checkpoint** — ≥2 committed pilot leads (or an outreach verdict) before R-20/R-23 proceed; failure → re-scope decision, not silent continuation.
- **OV-6**: applied as mechanism refinement under D15 — canonical installer verifies against the signed `SHA256SUMS.txt` release chain rather than an ad-hoc manifest; trust bootstrap + dependency integrity spec'd in the task.

---

## Approval readiness

Ledger check — every remedy row carries an actual explicit answer; no pending rows:

- D3 keep-rescope → D16 observe-only → D18 observe-only (trigger dropped) — R-15 final: **observe-only** on real `/v1/kflow/dags` + `/v1/workflows/*` routes
- D4 defer R-16 · D5 keep R-17 → D19 expanded to session→worktree→sandbox binding + silent-copy hard-fail · D6 defer R-18
- D7 keep R-19 → D20 `approve_pending` expected-action binding folded in · D8 keep R-20 → D17 bounded floor → D21 quorum authenticated-principal binding (standalone fix)
- D9 defer R-21 · D10 defer R-22 · D11 keep R-23 · D12 add W-1 → D15/W-4 folded in via signed-`SHA256SUMS.txt` mechanism (OV-6) · D13 defer W-2 · D14 add W-3 → D22 blocking checkpoint

Checked rows: D3–D22 + OV-1..OV-6. No draft lacks approval. Declined/deferred work is excluded from accepted scope and recorded under NOT in scope.

Approval readiness: PASS

## NOT in scope (decided, with actual answers)

**Deferred to TODOS.md (user-approved postponement):**
- R-16 Extensions UX (D4) — KHub marketplace render surface; not pilot-blocking; prompt-injection-in-render verification carried to TODOS.
- R-18 PM+Product merge (D6) — `/v1/platform/pm/issues` verified real; UX merge not needed for pilots.
- R-21 Experience tiers (D9) — tier-gating UX ahead of demand.
- R-22 Accessibility pass (D10) — valuable, not pilot-blocking this wave.
- W-2 Desktop signing/bundling (D13) — pilots install via converged curl installer + local web UI; DESKTOP_DISTRIBUTION.md rollout resumes after demand evidence.
- R-20 SCIM/OIDC write paths (D17) — outside the bounded admin floor this wave.
- R-15 DAG authoring/trigger (D16, D18) — authoring out by scope; trigger withheld until a real executor contract exists (OV-1).

**Rejected/skipped:** none — no expansion candidates proposed under HOLD SCOPE.

## What already exists

- R-17 backend largely exists: `POST/GET /v1/worktrees` (routes.py:4590), `WorkspaceFilesystem.create_worktree` (workspace_fs.py:409), `WorktreeSession`+`EphemeralWorktreeManager` (worktree.py:56) — reused, but exec path is unsandboxed and global-fs-bound (OV-2 → D19).
- R-19 machinery exists: `/v1/agent/approve` + `/v1/agent/quorum-approve` (routes.py:2342/2407), `TwoHumanQuorumService`, Tier-3 nonce — reused; both need binding fixes (D20/D21).
- R-15 routes exist: `/v1/kflow/dags` (routes.py:4291), `/v1/workflows/{engineering-brief,research-summary,sandbox-test}` — reused; run route fabricates without executor (OV-1 → T-guard task).
- PM persistence verified: `/v1/platform/pm/issues` (platform_routes.py:416).
- Signed release chain exists: `SHA256SUMS.txt` publishing in release-artifacts.yml:58 — reused for W-4 integrity (OV-6).

## Dream state delta

Held plan leaves: one canonical installer, real worktree isolation, approval→receipt binding, observe-only workflows view, a blocking demand checkpoint. Still absent vs 12-month ideal: signed desktop distribution, external users, trigger-executed DAGs, hosted/cloud option — all require demand evidence first (W-3).

## Failure Modes Registry (tally)

From Section 2's map: 9 capability rows; unknown/unrescued classes — `SetupError` resume (GAP), `LayoutConflict` (GAP), `SessionLost`/orphan + `KillTimeout` (GAP), approve idempotency (GAP), cyclic DAG render (GAP). Deny/quorum + missing-prereq paths verified OK.
**CRITICAL GAPS (RESCUED=N or silent):** 0 — every gap is marked unknown-with-owner, none confirmed silent-after-ship; all carry named verification owners (W-1, R-15, R-17, R-19 tasks).

## Stale Diagram Audit

- Section 1 architecture diagram: produced this review — current.
- Section 4 data-flow diagrams: produced this review — current.
- Section 11 interaction-state map: produced this review — current.
- Pre-existing ASCII diagrams in touched files: PRODUCT_RECONSTRUCTION.md has none; AGENTS.md Stage A–F flow still accurate.
**Stale diagrams found: 0**

## Unresolved Decisions

None — every AskUserQuestion answered (D2–D22); zero unanswered prompts, zero pending ledger rows.

## Implementation Tasks

Synthesized from this review's findings. Each task derives from a specific
finding above. Run with Claude Code or Codex; checkbox as you ship.

- [ ] **T1 (P1, human: ~1-2d / CC: ~2h)** — Installers — **Converge on canonical `web-next/public/install.sh` + signed-chain verify**
  - Surfaced by: REALITY row (3 divergent installers, conflicting `~/.keelway/app` vs `runtime`); Sec.3 W-4; OV-6 signed `SHA256SUMS.txt` reuse (D12, D15, OV-6)
  - Files: `web-next/public/install.sh`, `bin/install.sh`, `scripts/install.sh`, `.github/workflows/release-artifacts.yml`
  - Verify: clean-env install dry-run; checksum mismatch → hard abort before extract; legacy `~/.keelway/app` present → defined LayoutConflict policy; `--purge` refused while runtime running
- [ ] **T2 (P1, human: ~1-2w / CC: ~1-2d)** — R-17 Parallel sessions — **Bind agent loops to per-task worktree + sandbox**
  - Surfaced by: OV-2 (global `_workspace_fs` binding routes.py:1820; unrestricted shell worktree.py:24-42; silent repo-copy fallback worktree.py:73-84) — D19
  - Files: `core/orchestration/worktree.py`, `core/api/routes.py`, `core/storage/workspace_fs.py`
  - Verify: two simultaneous agents cannot mutate each other's checkout (integration test); `run_command` executes under Seatbelt/bubblewrap; git-fail → hard error not copy; restart → orphan sweep; resume semantics specified
- [ ] **T3 (P1, human: ~4h / CC: ~15min)** — Quorum — **Derive `principal_id` from authenticated principal**
  - Surfaced by: OV-4 (payload-supplied `principal_id`/`role` at routes.py:2413-2415; distinct-strings check quorum.py:139-148) — D21
  - Files: `core/api/routes.py`, `keelway/approvals/quorum.py`
  - Verify: one caller submitting two invented identities → rejected; role validated against caller entitlements; existing quorum tests updated
- [ ] **T4 (P1, human: ~4h / CC: ~15min)** — Approvals — **`approve_pending` expected-action binding**
  - Surfaced by: OV-3 (boolean-only approve_pending, agent_loop.py:521-526; stale approve can authorize wrong action) — D20
  - Files: `core/orchestration/agent_loop.py`, `core/api/routes.py`, dev-app approval UI
  - Verify: stale-approval mismatch → explicit reject; concurrent double-POST → exactly one receipt bound to one tape seq (integration test)
- [ ] **T5 (P1, human: ~2-3d / CC: ~3h)** — R-15 Workflows view — **Observe-only on real KFlow routes**
  - Surfaced by: REALITY (`/v1/workflows/catalog` missing; real `/v1/kflow/dags` routes.py:4291) + D3/D16/D18; cyclic-DAG GAP (Sec.2)
  - Files: `dev-app/src/components/platform/` (new Workflows view), `sdk`/`platform_client` bindings
  - Verify: renders real DAG list/detail; cyclic input → no hang (unit); empty/error/success states per Sec.11 map
- [ ] **T6 (P1, human: ~4h / CC: ~15min)** — KFlow run route — **No-executor path must not seal fabricated proof**
  - Surfaced by: OV-1 (`run_kflow_dag` hardcoded SHA default; `execute_dag(node_executor=None)` fabricates `"Executed {tool}"` results — routes.py:4363-4365, engine.py:128-132) — D18
  - Files: `core/api/routes.py`, `core/orchestration/engine.py`
  - Verify: executorless run → explicit error or `simulated:true` flagged packet, never fabricated-ok status
- [ ] **T7 (P1, human: ~1-2d / CC: ~2h)** — R-19 Approvals UX — **In-session approval cards + receipt binding**
  - Surfaced by: D7/D20 — approval→receipt→tape-seq is the sovereignty demo peak (Sec.11)
  - Files: dev-app session view components
  - Verify: receipt visible in-session bound to real tape seq; deny path explicit; stream-closing race handled
- [ ] **T8 (P2, human: ~1-2w / CC: ~1-2d)** — R-20 Admin floor — **Bounded read-mostly surface**
  - Surfaced by: D8/D17 — identity/quorum status, real SLO telemetry, deployment topology only
  - Files: dev-app admin views, `core/api` read routes
  - Verify: real metrics render; absent metrics → honest empty state; no SCIM/OIDC write paths this wave
- [ ] **T9 (P2, human: ~2-4d / CC: ~4h)** — R-23 Performance — **Measure first**
  - Surfaced by: D11 + Sec.7 — p95 probe on approval queue, DAG list, worktree list, tape replay before virtualization
  - Files: dev-app, `core/api` list endpoints
  - Verify: measured baselines recorded; optimize only where hot
- [ ] **T10 (P1, human: ~1-2w / CC: ~2h assist)** — W-3 Pilot checkpoint — **BLOCKING: ≥2 committed pilot leads before R-20/R-23**
  - Surfaced by: D14/D22 — design doc :53 requires 2/5 real-repo pilots + repeat usage; 5-lead interview cycle (start Rigel @Rootly) + clean-machine install verification
  - Files: pilot runbook (docs/), W-1 installer output
  - Verify: fresh macOS/Linux box installs via canonical installer + `keelway doctor` green; interview log + commitment status recorded; checkpoint failure → re-scope decision
- [ ] **T11 (P3, human: ~15min / CC: ~2min)** — Roadmap doc — **Refresh stale checkboxes**
  - Surfaced by: REALITY already-done row (R-01..R-14 landed but all `[ ]`)
  - Files: `docs/roadmap/PRODUCT_RECONSTRUCTION.md`
  - Verify: checkbox state matches landed reality + accepted wave scope annotated
