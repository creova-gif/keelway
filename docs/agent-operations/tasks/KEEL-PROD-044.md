# KEEL-PROD-044 — Post-audit execution: Sprint 01 blockers + Sprint 02 desktop feasibility

## Status: IN PROGRESS (Sprint 01 + Sprint 02 feasibility complete)

Founder authorized all 9 checklist gates; SSO deferred.

## Shipped

- **Stranded branch resolved**: `fix/KEEL-REL-071-main-green` inspected —
  task doc byte-identical on main, test recalibrations superseded by
  web-next versions, worktree clean → deleted (worktree + local branch).
- **Licence ceremony runbook**: `docs/engineering/LICENCE_KEY_CEREMONY_RUNBOOK.md`
  — threat model, isolated keygen, custodian storage, rotation/revocation/
  emergency, dev-fixture rule. Tooling verified: 13/13 licence tests green;
  live `NO_TRUSTED_KEY_REFUSAL` on fake cert.
- **Website honesty pass**: SSO claims labeled `(roadmap)`/`planned`
  (pricing + sign-in); everything else verified accurate (Install CTA,
  fail-closed hardened intake).
- **Live Mode-A E2E** (verify-keelway, `/tmp/keelway-evidence-prod044`):
  accountless boot, workspaces, Home view; auditor token mint; pairing
  code→phone token (30d, approve_agent_steps only); phone 403 off-allowlist;
  unauth 401; licence install refusal.
- **Tauri feasibility build**: `desktop/` scaffold compiles (Tauri 2,
  412-crate lock); launch → ephemeral port + per-launch token → uvicorn
  sidecar → `/health` 200 → webview navigate; SIGTERM reaps sidecar.
  `docs/engineering/DESKTOP_IMPLEMENTATION_REPORT.md` has evidence + gaps.
- **Docs**: POST_AUDIT_EXECUTION_PLAN, PRODUCT_CAPABILITY_REGISTRY,
  END_TO_END_TEST_RESULTS; token-prefix corrections (`keelway_`,
  `keelway_pair_`) across audit/identity/credential docs.

## Founder gates

| Gate | Status |
|---|---|
| Licence signing ceremony | ✅ EXECUTED 2026-11-28 — prod keypair generated (private key custodian-only, off-repo), pub key in `TRUSTED_LICENCE_KEYS`, ENTERPRISE cert for org `creova` (100 seats, 365d) issued + installed → `ACTIVE` |
| `EARLY_ACCESS_WEBHOOK_URL` value | ✅ EXECUTED 2026-11-28 — intake receiver `POST /api/early-access-intake` (HMAC-verified) + Neon `keelway-intake` store; all env vars set on Vercel `kora` (prod+preview) |
| MOB-006 device pass | 🚫 BLOCKED — no physical device attached |
| First paid cloud service decision | 🚫 recommendation on file (hosted inference) — design in `ACCOUNT_SERVICE_ROADMAP.md` |
| Pricing validation | 🚫 founder |

## Next

Desktop: runtime bundling (PyInstaller sidecar), real icons, keyring
plugin, updater + signing/notarization → installable DMG → beta checklist.

## Sprint 03 increment (second PR)

- **Licence activation E2E**: 10/10 isolated-storage checks — keygen
  roundtrip, issue/install/reload, feature grant+deny (tier ceiling:
  PRO can't enable `marketplace`), tamper→INVALID_SIGNATURE, expired→
  EXPIRED, unknown key→UNKNOWN_SIGNING_KEY, empty trust→refused.
  `docs/engineering/LICENCE_VALIDATION_REPORT.md` — incl. honest finding:
  entitlement gating is storage/CLI-level, **not** request-path.
- **Performance bench**: cold boot→health 1.52s; authed endpoints 2–9ms
  p50; doctor 777ms; merkle-root 72ms (1s cold first call). Measured, not
  estimated → `PERFORMANCE_BENCHMARK.md`.
- **Security validation matrix**: all 6 invariants mapped to evidence;
  gaps disclosed → `LOCAL_FIRST_SECURITY_VALIDATION.md`.
- **Beta readiness**: scored vs BETA_RELEASE_CHECKLIST — Mode-A ~70%
  verified; shortest sign-off path listed → `BETA_RELEASE_READINESS.md`.
- **Sprint 04 design**: `ACCOUNT_SERVICE_ROADMAP.md` — Mode-B service
  boundaries, non-goals, build order; recommendation stands (hosted
  inference), still founder-gated.
- **Competitive matrix**: `COMPETITIVE_FEATURE_MATRIX.md` — registry-
  anchored cells; wedge = local-first rows where competitors are blank.
- Skipped as covered: MODEL_PROVIDER_COMPATIBILITY
  (MODEL_COMPATIBILITY_MATRIX.md canonical), DESIGN_SYSTEM
  (docs/beta/05_DESIGN_SYSTEM.md + DESIGN.md), MOBILE_DEVICE_TEST_REPORT
  (founder-gated, device needed).

## Post-gate increment (third PR) — beta checklist items closed

- **BYOM invalid-key UX**: real fix landed — failover loops in
  `gateway.complete()`/`chat_complete()` masked a bad BYOM key behind the
  last provider's generic error. Auth errors now surface
  `ProviderAuthenticationError`; `error_disclosure` gains the
  `authentication_failed` category ("rejected the configured API key —
  verify the BYOM credential"). Live-verified on sync + SSE paths; bounded
  failover = no retry storm (1 call/provider). Regression test in
  `test_gateway.py`.
- **Clean-container install bench**: python:3.11-slim, fresh HOME —
  `install.sh` **11.6s**, 1 command; `keelway doctor` 300ms, DEGRADED only
  on absent model providers (expected bare box). Recorded in
  `PERFORMANCE_BENCHMARK.md`.
- **Onboarding resume**: `keelway.onboarded` flag only persists on
  completion → kill mid-flow re-presents modal on relaunch; 3/3 modal
  lifecycle tests pass.
- Beta readiness: Mode-A **~95%** verified.

## Companion character increment (PR #356) — design phase only

- `docs/design/CHARACTER_ENGINEERING.md`: full Character Intelligence & Interaction Engineering Standard applied — layered architecture (assets → renderer → state machine → product event adapter → conversation → model/tool/memory/permissions/eval/observability), security invariants (no tool access outside existing P-10/SoD/gateway policy; untrusted-input handling), performance budgets + static fallbacks, evaluation plan, roadmap, acceptance criteria.
- Character identity: **Bosun** — abstract brass instrument entity (rounded-square dial housing + horizontal keel beam + single aperture eye). Six concepts explored, one selected. No face/limbs → anthropomorphism excluded by construction.
- State mapping: all 16 real `TaskState` enum values verified against `core/orchestration/state.py`; `awaiting_approval` is deliberately the calmest state (double ring, static — the P-10 gate is the brand). `offline` is derived from transport, not a fabricated enum.
- Dependency assessment: hand-authored SVG + CSS/WAAPI for v1 (~15KB, zero new runtime deps, git-diffable); Rive reserved as optional enhanced tier; no paid component libraries used.
- Paper assets (file `01M7T488WTKN3AQNQ2K9DB40TN`, new page "22 - Companion"): A — Character Sheet, B — State Matrix (16 states w/ transitions), C — Integration Mock (agent workspace + companion dock at the approval gate).
- **Engineering is NOT started** — per the standard, implementation requires explicit product-owner authorization. MCP Gateway must reuse the same identity when built.

## Bosun v1 engineering increment (KEEL-APP-101)

Engineering phase authorized by product owner ("proceed"). First slice shipped on `feature/app-101-bosun-companion`:

- `dev-app/src/lib/companion.ts` — pure state machine: `mapAgentLoopStatus` (7 live `/v1/agent` statuses), `mapTaskState` (all 16 `TaskState` enum values), `COMPANION_LABEL`, `companionAnnouncement`, `motionClass`. Offline derived from `runtimeReachable`, never fabricated; unknown statuses → `unknown` (dormant + raw status text).
- `dev-app/src/components/screens/Bosun.tsx` — hand-authored SVG glyph (dial housing + keel beam + aperture), variants dock/compact/pip, `data-state`/`data-motion`/`data-animated` hooks. Zero deps.
- `dev-app/src/components/screens/BosunDock.tsx` — dock surface: glyph + label + sr-only polite live region (announces on state change only), user toggles for visibility + animation persisted to `localStorage` (`keelway.companion.*`).
- `TasksWorkspace.tsx` — dock rendered above the live-run card, fed by `liveRun.state.status` + `runtimeReachable`. Idle with no run = dormant; unreachable = offline.
- `tokens.css` — per-state visuals: gate states (plan_ready/awaiting_approval) static double brass ring; run = bounded pulse; verify/done = green seal/check draw-in; fail/timeout = red cross; paused/blocked/offline/unknown dimmed static. `data-animated="false"` + existing `prefers-reduced-motion` freeze all keyframes.
- Tests: `companion.test.tsx` 16/16 (state maps, labels/announcements, toggles+localStorage, axe, workspace integration incl. offline + unknown honesty). tsc clean, build clean, dist rebuilt.

## Bosun surfaces increment (KEEL-APP-101, second slice)

Remaining spec deliverables on `feature/app-101-bosun-surfaces`:

- `dev-app/src/components/screens/BosunAscii.tsx` — terminal variant: single-line box-drawing glyph (`┌─────┐ ═══◉═══ └─────┘`), aperture carries state via `bosun-ascii--<motion>` token classes; no ANSI escapes, degrades to monochrome. Rendered inside BosunDock next to the label.
- Conversation surface — BosunDock "Ask Bosun" input: `onAsk` prop hands draft text to the governed composer (`updateComposerValue` in TasksWorkspace). Bosun never calls a model/tool; user must still send through the existing approval path. No `onAsk` → no composer rendered.
- Onboarding — `OnboardingModal.tsx` header shows compact Bosun reflecting real setup workflow: step1 `idle`, doctor loading `context_loading`, failed checks `failed`, checks present `plan_ready`; `data-testid="onboarding-bosun-state"` exposes the label.
- Stickers — `docs/design/assets/bosun/bosun-{idle,planning,executing,awaiting-approval,completed,failed}.svg`: 512×512 rounded-square exports reusing the same geometry + Maritime Instrument tokens.
- MCP Gateway parity — `keelway-mcp-gateway` `keelway companion [--state …]` subcommand prints the same Bosun terminal glyph (8 gateway-relevant states); gateway is CLI-only so terminal is the parity surface. No separate mascot.
- Perf measured — Bosun sources ~17.7KB unminified; TasksWorkspace chunk 33.40kB/10.65kB gzip incl. companion; zero new deps; recorded in `CHARACTER_ENGINEERING.md` §12.
- Tests: companion.test.tsx 21/21 (added ASCII glyph/labels, Ask-Bosun handoff, no-composer-without-onAsk); onboarding-modal 3/3; tsc clean; tokens-sync run (web-next copy refreshed).
