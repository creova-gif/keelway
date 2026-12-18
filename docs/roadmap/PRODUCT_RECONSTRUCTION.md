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

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy (whole-product, YC rejection) | 1 | CLEAR | HOLD_SCOPE: 5 kept + 3 added + 2 fixes; 6 deferred; 0 critical gaps |
| Outside Review | codex CLI (`gpt-6.1-sol`), default-on | Independent 2nd opinion | 1 | completed | 6 findings; 6 resolved; 0 unresolved |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 0 | — | not run |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | — | not run |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | — | not run |

- **OUTSIDE COVERAGE:** codex (`gpt-6.1-sol`), plan-review phase, completed — 6 High findings, all verified against cited source and resolved via D18–D22 (5 applied, 1 mechanism refinement).
- **CROSS-MODEL:** Native Sections 1–11 and Codex converge on the same load-bearing weaknesses — worktree isolation reality (native F1.2/F2 GAPs ↔ OV-2), approval binding (native async-ordering GAPs ↔ OV-3/OV-4), installer integrity (native F1.3/W-4 ↔ OV-6). Codex uniquely caught the fabricated `execute_dag` proof packets (OV-1) and the non-gating W-3 schedule (OV-5).
- **VERDICT:** CEO CLEARED — wave-2 scope locked (observe-only workflows, real worktree binding, approval/quorum identity fixes, canonical installer + signed-chain verify, blocking pilot checkpoint). Eng review required before implementation.

NO UNRESOLVED DECISIONS
