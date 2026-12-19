# PRODUCT RECONSTRUCTION — Prioritized Implementation Backlog

Ordered per the P0→P3 directive. Each item links its defect(s)/audit finding; the rule is **bind real data + delete fixtures + rebuild the primary path** before any new feature work.

## P0 — Truth & primary workflow (block everything else)

- [ ] **R-01 · Kill the fixture layer** — remove `INITIAL_TASKS`/`INITIAL_PROPOSALS` (appStateHelpers.ts:92-132), workspace fallbacks (platformRuntimeApi.ts:38-40), PM/PRD/package/deployment constants (platformData.ts). Bind all to real APIs; demo data only behind an explicit `KEELWAY_DEMO_MODE` flag. → D-001,002,003,005,007
- [ ] **R-02 · Delete the client-side simulated run** — platformRuntimeApi.ts:309-322 must surface "backend unreachable + retry", never mint receipts/events. → D-004 *(highest-severity single change)*
- [ ] **R-03 · Real telemetry or nothing** — remove hardcoded `dailyUsed`/TTFT/availability literals; wire Operations to the cost ledger/metrics; "Active Tier" ← entitlements. → D-006,008
- [ ] **R-04 · Run execution UX** — plan steps auto-advance; executed tools tick plan items; explicit "waiting for you" state; cancel/retry visible. → D-013
- [ ] **R-05 · Loading/error contract** — no surface may sit in indefinite running/loading: timeouts, retry, offline banner, backend-connectivity indicator. Fix Bosun silent stall first. → D-014 (+ §14 directive)
- [ ] **R-06 · Status unification** — one run-state enum across workspace/queue/session/tape. → D-015
- [ ] **R-07 · Sovereignty consistency** — single egress/truth source (offline vs "egress open"); network counter real or claim removed; compliance score from runtime checks not self-ticks; OIDC badge from provider count. → D-009,010,011,018
- [ ] **R-08 · Regression tests** — fresh-DB e2e: zero tasks/approvals/workspaces-fakes; offline dispatch errors; no fabricated text (`feat/unified-dev-app`, `/workspace/keelway`, `42,000`) anywhere in DOM. → D-001..006

## P1 — Workspace, nav, design system

- [ ] **R-09 · 6-destination nav** per INFORMATION_ARCHITECTURE.md; old `?view=` redirect map; single rail.
- [ ] **R-10 · Home rebuilt as start-work surface**: New session · Open repo · Clone · Connect GitHub · Resume · Pending approvals · Recent projects. Infra metrics → status chip → Trust & Security details.
- [ ] **R-11 · Unified session workspace** — sidebar sessions + conversation + right contextual panel (Files/Diff/Terminal/Tests/Activity); collapsible, resizable, ⌘K, preferences persisted. IDE+Chat merge.
- [ ] **R-12 · Design tokens per DESIGN.md** — calm-utility palette (#09090B family + brand accent), type scale, spacing; light+dark; density rules; kill decorative chrome (Bosun ASCII, gradient noise).
- [ ] **R-13 · Terminology pass** — customer-facing names per IA glossary; progressive disclosure for digests/policies.
- [ ] **R-14 · Onboarding v2** — existing 4 steps + repo connect/clone + GitHub + first-task handoff into Sessions; fix CTA trio + workspace prefill + `[object Object]` + jargon. → D-017,019,020,021,022

## P2 — Workflows, extensions, parallel, governance-UX

- [ ] **R-15 · Workflows UX** — templates first (the `/v1/workflows/catalog` from WS-L exists), NL create, trigger/schedule/budget forms, run history; KFlow AST studio → "Advanced".
- [ ] **R-16 · Extensions UX** — install/configure/permission-review/version flows; digests into "Verification" tab; drop fake publisher tiers (D-012).
- [ ] **R-17 · Parallel sessions** — real isolated worktree sessions, compare outputs, pause/cancel where supported.
- [ ] **R-18 · PM+Product merge into Projects** — real issue/PRD persistence (API exists? verify — else store via platform APIs); empty states, no KEEL-101.
- [ ] **R-19 · Approvals UX** — approval cards inline in session + queue; receipts link to real tape seq (already exists — bind, don't fabricate).

## P3 — Enterprise, polish, perf

- [ ] **R-20 · Admin surface** — real OIDC/SCIM provisioning, quorum, deployments, real SLO telemetry, co-harness under Settings→Admin.
- [ ] **R-21 · Experience tiers** — beginner/pro/enterprise density + feature reveal (never weakening governance).
- [ ] **R-22 · Accessibility pass** — axe scan, focus order, decorative ASCII hidden, contrast per tokens. → D-021 partial
- [ ] **R-23 · Performance** — view mount budgets, virtualized lists (agents/marketplace), bundle split per view.

## Test strategy (ties to R-08)
- Playwright e2e on the isolated stack (the `verify-keelway` harness already boots real Chrome+server+DBs — extend it).
- Contract tests asserting UI-visible entities exist in API responses (no fixture-only rows).
- Journey tests A–F from CUSTOMER_JOURNEYS.md; each ends with a tape-verified receipt.

## Explicit non-goals (this phase)
- No new agent types, model providers, or Sorvex-infra integrations.
- No marketing-site changes.
- No weakening of P-10/air-gap/sandbox invariants — enforcement identical at every tier.

## Wave 2 Scope — CEO Review Amendments (HOLD SCOPE, 2025-12-14)

Full review record: `docs/roadmap/WHOLE_PRODUCT_REVIEW.md`. Tasks: `.gstack/tmp/tasks-ceo-review-rows.jsonl` (registered via `gstack-tasks add --phase ceo-review`).

**Accepted scope:**
- **R-15 Workflows view** — observe-only on real `/v1/kflow/dags` + `/v1/workflows/*` routes (D3/D16/D18). No authoring; no trigger (run path fabricates execution without a real executor — OV-1 → T6 guard).
- **R-17 Parallel sessions** — per-task `WorkspaceFilesystem` bound to real git worktree, sandboxed exec, silent-copy → hard error, orphan sweep + resume semantics (D5/D19).
- **R-19 Approvals UX** — in-session approval cards, receipt bound to real tape seq, `approve_pending` expected-action binding (D7/D20).
- **R-20 Admin floor** — bounded read-mostly surface: identity/quorum status, real SLO telemetry, topology (D8/D17). SCIM/OIDC writes deferred.
- **R-23 Performance** — measure-first p95 probe before optimization (D11).
- **W-1 Installer convergence** — canonical `web-next/public/install.sh` → `~/.keelway/runtime`; verify against signed `SHA256SUMS.txt` release chain (D12/D15/OV-6).
- **W-3 Pilot checkpoint** — BLOCKING: ≥2/5 committed pilot leads + clean-machine install before R-20/R-23 proceed (D14/D22).
- **Quorum fix (standalone)** — `quorum-approve` derives `principal_id` from authenticated principal, role validated vs entitlements (D21).

**Deferred to TODOS.md:** R-16 extensions UX · R-18 PM+Product merge · R-21 experience tiers · R-22 accessibility · W-2 desktop signing/bundling.

**Verification baseline:** 1612 pytest / 349 vitest / smoke 19-19 / tsc clean.

## Wave 2 — Eng Review Scope Record (`/plan-eng-review`, 2025-12-14)

Target: wave-2 locked scope above (8 items + 2 standalone security fixes). Report file: this document.

**Scope record:** feature answers: no cuts proposed (CEO HOLD_SCOPE lock stands; W-3 already sequences R-20/R-23 behind the pilot checkpoint); structure: **A) Original arrangement** (D23 — vertical slices per item; authz fixes stay independently reviewable/revertable); accepted scope: all 8 wave-2 items + executor-fabrication guard + quorum principal binding; pending remedies: scope-challenge findings (C).

**Complexity:** ~18-20 files, 3+ new components [estimated]. Key reuse evidence: `WorkspaceFilesystem(root_dir)` accepts a per-worktree root (`core/storage/workspace_fs.py:42`); `Sandbox` w/ Seatbelt+Bubblewrap + `verify()` exists (`core/agents/sandbox.py:394`); `set_workspace_fs` mutates a global (`routes.py:1226`) — per-task binding must thread instances, not race on the global.

## Decision ledger

### D23: File/class arrangement for wave-2 scope
Finding: complexity gate tripped (~20 files, 3+ new components)
Plan baseline: wave-2 items as separate vertical slices per roadmap item
Runtime evidence: reuse primitives exist (WorkspaceFilesystem per-root, Sandbox backends, set_workspace_fs global)
Question D23: structure selector — Original vs Smaller arrangement (same approved feature list)
State: approved
Actual answer: A) Original arrangement — separate vertical slices; security fixes independently reviewable/revertable
Accepted scope: each wave-2 item lands as its own slice; no bundling of authz fixes into one diff

### D24: PR count for wave-2
Finding: SC-1 — default 1 PR/wave mixes 3 security-defect fixes with 5 feature items
Plan baseline: single wave-2 PR (ship-policy default)
Runtime evidence: fixes are standalone, no UI dependency (engine.py:128-132, agent_loop.py:521-526, routes.py:2413-2415)
Question D24: one PR vs security-fixes PR first vs decide at ship
State: approved
Actual answer: B) Security PR first — executor guard + approve binding + quorum principal as PR-1; features follow in PR-2+ (per item or grouped at ship)
Accepted scope: wave-2 splits into ≥2 PRs; security fixes land first

### D25: Canonical worktree mechanism
Finding: S1-F1 — two worktree impls with contradictory failure semantics (workspace_fs.py:409 hard-fail vs worktree.py:73-84 silent copy)
Plan baseline: R-17 binds agents to "real git worktree" — mechanism unspecified
Runtime evidence: WorkspaceFilesystem hard-fails + namespaces .keelway/worktrees/ + removal guards; EphemeralWorktreeManager file-copies + unsandboxed shell, used by self_healing.py:46
Question D25: consolidate on WorkspaceFS vs patch ephemeral in place vs make ephemeral canonical
State: approved
Actual answer: A) Consolidate on WorkspaceFilesystem — migrate self-healing call sites, delete EphemeralWorktreeManager + WorktreeSession; run_command needs via Sandbox
Accepted scope: one worktree mechanism; self_healing migrates; ephemeral manager deleted

### D26: Executor-guard semantics for run_kflow_dag
Finding: S1-F4 — run route fabricates results + seals fake proof packet when node_executor=None; hardcoded SHA default (engine.py:128-132, routes.py:4363-4365)
Plan baseline: R-15 observe-only avoids the route, but route stays exploitable
Runtime evidence: execute_dag fabricates "Executed {tool} by {role}" dicts; packet sealing follows node completion
Question D26: hard-fail vs explicit simulated verdict vs keep fabrication behind dev flag
State: approved
Actual answer: A) Hard-fail — 400/501 when no real executor; no proof packet for unexecuted work
Accepted scope: run route refuses without executor; git_head_sha param required (no default); existing simulated-run callers get explicit error

### D27: Installer trust bootstrap + CLI-now intent
Finding: S1-F3 — cosign keyless release chain exists; installer needs a verification level (release-artifacts.yml:63-73)
Plan baseline: W-1 verifies against signed SHA256SUMS.txt — mechanism undecided
Runtime evidence: cosign sign-blob --bundle published per release; verifying needs cosign binary on host
Question D27: require cosign / checksum+opportunistic cosign / checksums only
State: approved
Actual answer: B) SHA256 verify mandatory; cosign verify-blob when binary present with printed assurance level; --require-signature flag for fail-closed path
Accepted scope: canonical install.sh implements tiered verification + honest attestation output
Addendum (owner): pilots should start using the CLI to test NOW — answered below; pre-W-1 install path must be documented for pilot outreach (W-3)

### D28: Two-human quorum vs caller-chosen token names
Finding: OV-F1 — Principal.actor = ApiTokenRecord.name (caller-chosen, auth.py:164); models.py has no human-identity concept — one person with 2 tokens satisfies "two distinct principals" alone
Plan baseline: quorum endpoint derives principal from auth (CEO-review fix D-quorum)
Runtime evidence: token names are free-form strings set at token creation; no enrollment/registry of humans
Question D28: human-identity table (token→human at enrollment, quorum needs 2 distinct humans) vs unique-token floor (documented limitation) vs defer to OIDC/SCIM
State: approved
Actual answer: A) Human-identity table — quorum requires 2 distinct enrolled human identities; token→human mapping recorded at token enrollment
Accepted scope: auth gains a human registry; quorum-approve resolves token→human; single human with N tokens cannot satisfy quorum

## Outside Voice — eng review phase (2025-12-14)

**Routing record (honest):** `gstack-claude-code` failed twice — "OAuth session expired and could not be refreshed" (fix: `claude auth login`). Per section rules, provider failure with reviews enabled routes to Native fallback → **unavailable** ("never substitute another external provider"). A codex-cli run (`gpt-6.1-sol`, sanctioned `gstack-outside-voice` runner) was executed and is recorded as **cross-model evidence only** — it does not count as outside coverage. Both attempts logged via `gstack-review-log` (outside_status: unavailable + codex findings record).

**Findings (all verified against source before integration):**

| ID | Severity | Claim (verified anchor) | Disposition |
|----|----------|------------------------|-------------|
| OV-E1 | High | `Principal.actor` = caller-chosen token name (auth.py:164, models.py:115) — one person, 2 tokens = quorum | **D28** — human-identity table |
| OV-E2 | High | "Allow always" rule created *before* `approve_pending` validates (routes.py:2370-2381) | Folds into R-19: validate+claim pending action before any side effect |
| OV-E3 | High | Approval consumed in-memory only; crash mid-execution loses outcome (agent_loop.py:529) | Folds into R-19: persist consumption before execution; interrupted = unknown outcome needing reconciliation |
| OV-E4 | High | Resume binds current `_workspace_fs`, not original worktree (agent_sessions.py:72, routes.py:1968) | Folds into R-17: persist `{repo_root, worktree_path, worktree_sha}` per session; orphan sweep keeps non-terminal-session worktrees |
| OV-E5 | High | self_healing `execute_test` unrestricted shell pre-worktree; verified patches write into original checkout (self_healing.py:176,276) | **Widens D25**: `execute_test` via verified runner; patches stay in worktree until accepted |
| OV-E6 | High | Manual dispatch signs ref-X artifacts under tag-Y (release-artifacts.yml:26,83) | Folds into W-1: bind checkout/tag/artifact to one resolved commit |
| OV-E7 | High | Wheel ships without rebuilt dev-app assets (release-artifacts.yml:33, ci.yml:148) | Folds into W-1: `npm --prefix dev-app run build` in release workflow |
| OV-E8 | Medium | `Sandbox.verify()` probes `.git` as dir; linked worktrees use `.git` file (sandbox.py:503) | Folds into R-17: real linked-worktree probe on both backends |
| OV-E9 | High | `submit_quorum_approval` binds `active_quorum_id` — delayed approval signs replacement request (agent_loop.py:486-500) | Folds into quorum fix: bind to expected request/action identity |
| OV-E10 | High | KFlowEngine registry memory-only; `_checkpoint` writes `.flow.json` but nothing reloads (engine.py:24-28) | Folds into R-15: restore checkpoints at startup, or label list explicitly process-local |

**Disagreements:** none — every claim verified; no finding rejected.

## Worktree parallelization strategy

| Step | Modules touched | Depends on |
|------|----------------|------------|
| 1. Security fixes | `core/orchestration/agent_loop.py`, `core/api/routes.py`, `core/security/quorum.py`, `core/api/auth.py`, `core/kflow/engine.py` | — |
| 2. Worktree/session binding (R-17) | `core/storage/workspace_fs.py`, `core/agents/sandbox.py`, `core/orchestration/`, `core/api/routes.py` | Step 1 (shared routes.py) |
| 3. Self-healing migration (D25) | `core/orchestration/self_healing.py`, `core/orchestration/worktree.py` (delete) | Step 2 |
| 4. Installer + release chain (W-1) | `scripts/install.sh`, `bin/install.sh`, `web-next/public/install.sh`, `.github/workflows/` | — |
| 5. UI slices (R-15, R-19, R-20) | `dev-app/src/` | Steps 1,2 (endpoints) |
| 6. Perf probe (R-23) | `scripts/`, `tests/` | Step 2 (sandbox exec to measure) |

**Parallel lanes:** Lane A: 1 → 2 → 3 (shared orchestration/api). Lane B: 4 (independent: scripts+workflows). Lane C: 5 after 1+2 (needs real endpoints). Step 6 last.
**Execution order:** Launch A + B. Merge both. Then C. Then 6.
**Conflict flags:** `core/api/routes.py` touched by steps 1, 2, 5 — sequence within lanes; new route groups go in sibling modules (platform_routes.py convention) to reduce conflicts.

## Implementation Tasks

Synthesized from this review's findings. Each task derives from a specific
finding above. Run with Claude Code or Codex; checkbox as you ship.

- [ ] **T1 (P1, human: ~3h / CC: ~20min)** — kflow/engine — Hard-fail `run_kflow_dag` when `node_executor` absent; require `git_head_sha`
  - Surfaced by: Section 1 F4 + OV-E10 — fabrication path seals fake proof packets (engine.py:128-132, routes.py:4363)
  - Files: `core/api/routes.py`, `core/kflow/engine.py`, `tests/test_phase11.py`, `tests/test_kstack*.py`, `tests/test_phase8*.py`
  - Verify: `pytest tests/test_phase11.py tests/test_kstack.py tests/test_phase8.py` — simulated callers migrated to stub `node_executor`; 501 without executor
- [ ] **T2 (P1, human: ~4h / CC: ~25min)** — agent_loop — Bind `approve_pending` to expected action id + tape seq; persist consumption before execution; record outcome
  - Surfaced by: Section 2 (consume-before-execute) + OV-E2/E3 — stale approval authorizes wrong action; side effects precede validation (agent_loop.py:521-529, routes.py:2370-2381)
  - Files: `core/orchestration/agent_loop.py`, `core/api/routes.py`, `core/orchestration/agent_sessions.py`
  - Verify: `pytest tests/` — wrong-action rejection test; approval-outcome audit event; no_pending path
- [ ] **T3 (P1, human: ~3h / CC: ~20min)** — auth/quorum — Human-identity table; quorum resolves token→human; bind approval to expected quorum request identity
  - Surfaced by: D28 + OV-E9 — caller-chosen names and `active_quorum_id` binding defeat 2-human rule (auth.py:164, agent_loop.py:486-500, quorum.py:139)
  - Files: `core/api/auth.py`, `core/security/quorum.py`, `core/api/routes.py`, `core/orchestration/agent_loop.py`, `core/models.py`
  - Verify: `pytest tests/test_quorum.py` — forged principal rejected; same-human 2-token quorum rejected; stale-request approval rejected
- [ ] **T4 (P1, human: ~6h / CC: ~40min)** — workspace/sandbox — Per-session `{worktree, WorkspaceFilesystem, Sandbox}` binding; persist worktree refs; linked-worktree sandbox probe; orphan sweep on startup
  - Surfaced by: D23/D25 + SC-3 + OV-E4/E8 — global `_workspace_fs` race; resume binds wrong root; `.git`-file probe (routes.py:1226,1820; agent_sessions.py:72; sandbox.py:503)
  - Files: `core/storage/workspace_fs.py`, `core/agents/sandbox.py`, `core/orchestration/agent_sessions.py`, `core/api/routes.py` (+ new sibling route module)
  - Verify: `pytest tests/test_worktree.py` + new linked-worktree sandbox test on both backends; 2 concurrent sessions no cross-talk
- [ ] **T5 (P2, human: ~2h / CC: ~15min)** — self_healing — Migrate to `WorkspaceFilesystem`; delete `EphemeralWorktreeManager`/`WorktreeSession`; `execute_test` via verified runner; patches stay in worktree until accepted
  - Surfaced by: D25 + OV-E5 — silent copytree fallback + unrestricted pre-worktree shell (worktree.py:56-84, self_healing.py:46,176,276)
  - Files: `core/orchestration/self_healing.py`, `core/orchestration/worktree.py`
  - Verify: `pytest tests/` — git-add failure is hard error (no silent copy); execute_test runs sandboxed
- [ ] **T6 (P2, human: ~3h / CC: ~20min)** — installer/release — Converge 3 installers on canonical `install.sh` with checksum+cosign tiered verify; bind release artifacts to one commit; build dev-app assets in release
  - Surfaced by: D27 + OV-E6/E7 — dispatch tag/ref mismatch; wheel lacks rebuilt assets (release-artifacts.yml:26,33,83)
  - Files: `scripts/install.sh`, `bin/install.sh`, `web-next/public/install.sh`, `.github/workflows/release-artifacts.yml`, `.github/workflows/ci.yml`
  - Verify: manual — checksum mismatch aborts; `--require-signature` fail-closed; wheel contains fresh dev-app dist
- [ ] **T7 (P2, human: ~2h / CC: ~15min)** — kflow/engine — Restore `.flow.json` checkpoints at engine init so R-15 list survives restart
  - Surfaced by: OV-E10 — memory-only registry (engine.py:24-28)
  - Files: `core/kflow/engine.py`
  - Verify: `pytest` — restart preserves DAG list; non-terminal runs marked interrupted
- [ ] **T8 (P3, human: ~4h / CC: ~30min)** — dev-app — R-15 observe-only Workflows view on real `/v1/kflow/dags` + detail; no trigger affordance
  - Surfaced by: CEO D18 + Section 3 diagram
  - Files: `dev-app/src/`, `core/api/routes.py` (list cap if needed)
  - Verify: `cd dev-app && npx vitest run` — renders real DAG list; no execute button in DOM
- [ ] **T9 (P3, human: ~3h / CC: ~20min)** — dev-app — R-19 approval cards bound to tape seq + expected action; receipt shows action+outcome
  - Surfaced by: Section 3 diagram + T2 dependency
  - Files: `dev-app/src/components/platform/`
  - Verify: `npx vitest run` — card displays expected action identity; receipt bound to real tape seq
- [ ] **T10 (P3, human: ~1h / CC: ~10min)** — perf — R-23 p95 probe incl. one sandboxed exec + worktree lifecycle; report baseline
  - Surfaced by: Section 4 — sandbox per-exec latency unmeasured
  - Files: `scripts/`, `tests/`
  - Verify: probe output with p95 numbers [measured]

**NOT in scope:** R-16, R-18, R-21, R-22, W-2 desktop signing, SCIM/OIDC writes (TODOS.md, 6 deferrals).
**What already exists:** `WorkspaceFilesystem.create_worktree` + removal guards (workspace_fs.py:409-470); `Sandbox` Seatbelt/Bubblewrap + `verify()` (sandbox.py:394-503); cosign keyless release signing (release-artifacts.yml:63-73); quorum signing service (quorum.py); `/v1/worktrees` routes; `/v1/kflow/dags` + `/v1/workflows/*` read paths.
**Dream state delta:** real per-agent isolation + auditable approvals + verifiable install — the three load-bearing claims the platform makes — become literally true.
**Failure-mode registry:** 4 new paths, all with named handling (hard error on worktree add, per-session binding, fail-closed sandbox policy, fail-closed install verify). 0 critical gaps.
**Unresolved decisions:** none — D23–D28 all answered.

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy (whole-product, YC rejection) | 1 | CLEAR | mode: HOLD_SCOPE, 0 critical gaps |
| Outside Review | `gstack-claude-code` (default-on) → codex-cli supplementary | Independent 2nd opinion | 3 | unavailable + supplementary evidence | claude-code OAuth expired; codex-cli `gpt-6.1-sol`: 10 findings verified, all resolved |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 1 | ISSUES OPEN | 36 issues, 0 critical gaps — all mapped to T1–T10 |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | — | not run |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | — | not run |

- **OUTSIDE COVERAGE:** claude-code — plan-review phase — **unavailable** (OAuth session expired, 2 attempts; fix: `claude auth login`). No sanctioned outside coverage for this run.
- **CROSS-MODEL:** Native Sections 0–4 vs codex-cli `gpt-6.1-sol` supplementary run (completed, issues_found): overlap on approval-binding defects (native consume-before-execute ↔ OV-E2/E3), quorum identity (native premise ↔ OV-E1/E9 → D28), worktree binding (SC-3/D25 ↔ OV-E4). Codex uniquely caught: allow-always ordering (E2), session-resume root binding (E4), self-healing pre-worktree shell (E5), release tag/ref decoupling (E6), stale dev-app assets in wheel (E7), `.git`-file sandbox probe (E8), memory-only KFlow registry (E10). All verified against source.
- **VERDICT:** CEO CLEARED; ENG ISSUES OPEN — 36 findings mapped to tasks T1–T10 (4 P1 security-first per D24), 0 unresolved decisions. Implementation may start on the P1 security slice.

NO UNRESOLVED DECISIONS
