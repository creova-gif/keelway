# KEEL-APP-110 — Playwright E2E suite for dev-app (pre-beta queue #2)

## Objective

Close the "core workflows pass real E2E" beta-checklist gap: a real-browser
end-to-end suite for the Unified Dev App (`/app`) against a live isolated
Keelway stack — not jsdom, not mocks.

## Acceptance criteria

- [x] E2E harness launches an isolated uvicorn + `core/dev_app_dist` stack
      (temp HOME/workspace/SQLite, fail-closed auth, loopback-only) —
      self-contained in `dev-app/e2e/serve-stack.mjs`, replicating the
      verify-keelway isolation recipe without depending on `.agents/`.
- [x] Happy-path spec drives the real UI: launch `?token=` → session
      exchange strips token → task queue → New task → composer Plan run →
      `write_file` step → P-10 "Allow once" → file lands in workspace →
      receipts via `/v1/agent/status`.
- [x] Auth regression spec asserts `?token=` never appears in `/v1/*`
      request URLs (SEC-068 invariant).
- [x] Zero new runtime dependencies; `@playwright/test` is devDependency only.
- [x] `npm run test:e2e` works from a clean checkout (needs Python venv with
      uvicorn+fastapi and `npx playwright install chromium` once).

## Implementation

| File | Change |
|---|---|
| `dev-app/e2e/serve-stack.mjs` | Stack launcher: finds Python (KEELWAY_PYTHON → repo/sibling venvs → python3), asserts port free, mkdtemp state, writes `.stack-state.json`, spawns uvicorn with isolated env, parks as Playwright `webServer` |
| `dev-app/playwright.config.ts` | `webServer` → serve-stack, `/health` readiness, serial workers (single shared workspace) |
| `dev-app/e2e/helpers.ts` | `readStackState`, `apiJson` with Bearer auth |
| `dev-app/e2e/task-happy-path.spec.ts` | Full UI happy path (see above) |
| `dev-app/e2e/auth-session.spec.ts` | Token-strip + zero `token=` in API URLs + whoami via session |
| `dev-app/package.json` | `test:e2e` script; `@playwright/test@^1.65.1` devDep (matches web-next) |
| `dev-app/.gitignore` | playwright-report/, test-results/, e2e/.stack-state.json |

## Findings during bring-up

- **Onboarding modal hides the app tree**: fresh HOME → Radix `Dialog`
  onboarding opens and applies `aria-hidden` to the app root, so
  `getByRole` cannot see workspace controls. Specs dismiss via
  "Skip — workspace stays local" (which also marks `keelway.onboarded`).
- **Session-exchange race**: tokenless `page.goto` immediately after launch
  can fire API calls before the session cookie lands → specs await the
  `POST /v1/auth/session` response first.
- Uvicorn warns "No supported WebSocket library" — WS endpoints degrade
  gracefully; REST coverage unaffected (noted, not a blocker).

## Verification

- `npx playwright test` — **2/2 passed** (~7s test time, ~20s incl. stack boot)
- `npm run typecheck` — clean (e2e/ excluded from app tsconfig; Playwright
  transpiles specs itself)
- vitest suite untouched (207/207 on parent branch)

## Known limits / next

- Single happy path + auth spec; queue filters, Review/Logs tabs, resume
  flow, and multi-view navigation are natural follow-on specs.
- CI wiring (install chromium + python venv in GitHub Actions) not yet added
  — flagged in BETA_RELEASE_CHECKLIST.
- Requires `core/dev_app_dist` to be built (`npm run build` in dev-app)
  before `test:e2e`.
