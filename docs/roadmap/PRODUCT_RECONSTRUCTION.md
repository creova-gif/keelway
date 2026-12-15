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
