# Release Notes — Frontend Engineering, UX Remediation & Production Readiness Program V2.0

> Program V2.0 deliverable · 2026-12-14 · Scope: `dev-app/` frontend remediation against the
> approved Paper V2 design (25 artboards) + zero-demo production readiness. PR stack:
> #380 → #384 → #385 → #386 → #390 → #394 → #396.

## Shipped

### P0 — correctness, security, honesty

- **KEEL-APP-103** (PR #384): Tasks workspace bound to real `/v1/agent/runs` + `/v1/agent/status` — live AND persisted sessions hydrate; all fabricated fixtures (`INITIAL_TASKS`, plan/log/diff seeds, seq 1283) test-env only; composer sends real `model_id`; persisted runs get badge + Resume (`/v1/agent/resume`).
- **KEEL-APP-104** (PR #385): No-code builder uses real `compile_nocode_blueprint` response — fabricated PRD/issues/"REQ-901 preview" removed from prod; honest "no live preview — P-10 gated" state.
- **KEEL-APP-105** (PR #386): Platform-wide zero-demo — `INITIAL_*` seeds no longer merge over live hydration; mutations call real APIs with optimistic-revert; simulation controls (DAG retry, P-10 rollback, predicted receipt) prod-hidden; quota/SLO cards honest.
- **KEEL-SEC-068** (PR #390): Token-in-URL eliminated — `?token=` captured once, stripped from URL, exchanged for HttpOnly session cookie; 13 fetch clients cleaned; WS waits for exchange.

### P1 — Paper V2 design conformance

- **KEEL-APP-106** (PR #394): Paper 25.2 task queue — "Tasks · Level 1 queue" header, ⌘F search, status/agent facets with counts, dense table, URL-synced filters, bulk cancel, queue↔detail navigation with `?task=` deep links; 25.3 header essentials (back link, status pill, honest Retry).
- **KEEL-APP-107** (PR #396): Paper 25.3 workspace body — Timeline/Conversation/Review/Logs tabs, ⌘\ inspector (Task/Dependencies/Artifacts/History), ⌘J exec panel, P-10 gate card on Timeline, composer pinned.

### Audit deliverables (`docs/audits/frontend-v2/`)

CURRENT_STATE_AUDIT · UX_AUDIT · NO_DEMO_VERIFICATION · FRONTEND_ARCHITECTURE · COMPONENT_INVENTORY · ROUTE_INVENTORY · FUNCTIONALITY_TRACEABILITY_MATRIX · AGENT_LIFECYCLE · DESIGN_SYSTEM_IMPLEMENTATION · COMPETITIVE_ENGINEERING_RESEARCH · ACCESSIBILITY_REPORT · SECURITY_REVIEW · PERFORMANCE_BENCHMARKS · TEST_EVIDENCE · DESKTOP_PACKAGING · BETA_RELEASE_CHECKLIST · RELEASE_NOTES (this doc).

## Verified

- `tsc --noEmit` clean · vitest **202/202** · `npm run build` clean (dist regenerated)
- Backend: auth 32/32, agent 15/15, no-code blueprint contract green
- Live drill on isolated stack: session exchange, zero token leakage (68 calls), cookie revoke→401, real agent run, restart→resume, honest empty states

## Known limitations (disclosed)

- Desktop app is Tauri **feasibility** only — not bundled/signable yet.
- No axe-core/VoiceOver a11y audit; no Playwright E2E; no Lighthouse run.
- Inspector Dependencies + priority/attempt fields lack backend sources (labeled "not tracked").
- Session share/handoff endpoints exist; UI not built.
- WS falls back to `?token=` if session exchange fails (documented medium).
- ~22 Paper artboards remain (incl. §13 onboarding) — see UX_AUDIT.
- Two pre-existing test flakes under parallel load (pass in isolation).

## Upgrade notes

- `GET /v1/agent/runs` now returns `updated_at` — additive, backward-compatible.
- New endpoints: `POST/DELETE /v1/auth/session` — additive.
- URL grammar extended: `status`/`agent`/`q` params on `view=ide&section=tasks` — additive.
- Breaking: none for API consumers; frontend route params are additive.
