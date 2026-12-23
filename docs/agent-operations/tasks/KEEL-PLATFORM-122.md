# KEEL-PLATFORM-122 — Marketing site migration: Vercel → Cloudflare Workers

## Status: COMPLETED (deploy live; CI + Vercel teardown pending)

### TASK HANDOFF RECORD
- **TASK ID**: KEEL-PLATFORM-122
- **TASK TITLE**: Migrate kora marketing site (`web-next`) to Cloudflare Workers
- **CURRENT STATUS**: COMPLETED
- **LAST AGENT**: Devin
- **DATE**: 2026-12-22
- **BRANCH**: `feature/deploy-cloudflare-workers`
- **HEAD COMMIT**: staged (see branch diff)

#### OBJECTIVE & ACCEPTANCE CRITERIA
- [x] `web-next` builds for Cloudflare via `@opennextjs/cloudflare` (`npm run cf-build` → `.open-next/worker.js`)
- [x] Worker deployed and serving all 32 routes at `https://kora.creativeinnovationspace.workers.dev`
- [x] `/api/health` 200; static pages, dynamic routes (`feed.xml`, `llms.txt`), legacy `.html` 308 redirects verified live
- [x] Secrets ported: `EARLY_ACCESS_INTAKE_DATABASE_URL` (Neon `keelway-intake`), fresh `EARLY_ACCESS_WEBHOOK_SECRET`
- [x] End-to-end early-access flow verified: `POST /api/early-access` (allowed origin) → 200 `{"ok":true,"referenceId":"KW-28BA5DA3"}` → row confirmed in `early_access_submissions`
- [x] Fail-closed behavior preserved: foreign origin → 403, unsigned intake → 401, missing config → 503
- [ ] GitHub Actions deploy workflow (manual `cf-deploy` only for now)
- [ ] Vercel project pause/teardown + optional custom-domain cutover (`keelway.dev`)

#### WORK COMPLETED & FILES MODIFIED
- `web-next/wrangler.jsonc`: worker config — `nodejs_compat` + `fetch_redirect_error` flags, ASSETS binding, non-secret vars
- `web-next/open-next.config.ts`: `defineCloudflareConfig()`
- `web-next/package.json` / `package-lock.json`: `@opennextjs/cloudflare@1.21.0`, `wrangler@4.175.0` devDeps + `cf-*` scripts
- `web-next/.gitignore`: `.open-next/`, `.wrangler/`, `.dev.vars`
- `web-next/src/app/api/early-access/route.ts`: same-origin webhook dispatch — invokes intake `POST` in-process when `EARLY_ACCESS_WEBHOOK_URL` origin == request origin (Workers cannot subrequest their own `workers.dev` hostname; edge returns 404 with no invocation). HMAC contract unchanged.
- `docs/decisions/ADR-0050-cloudflare-workers-hosting.md`: decision record
- `AGENTS.md`: deployment URL updated

#### TESTS EXECUTED & EVIDENCE
- `npm run typecheck`: clean
- `npm run cf-build`: green (32 routes, `Applying code patches: 4.990s`)
- `wrangler dev` local probe: `/`, `/api/health`, `/pricing`, `/product`, `/feed.xml` 200; `/docs.html` → 308
- Live probes post-deploy: `/` 200 (0.66s), `/api/health` 200 JSON, `/pricing` 200
- `wrangler tail` evidence: diagnosed `TypeError` (unsupported `redirect:"error"` → fixed via `fetch_redirect_error` flag) then edge 404 (self-hostname subrequest → fixed via in-process dispatch)
- E2E: `POST /api/early-access` → 200 `KW-28BA5DA3`; Neon `SELECT` confirms row (plus `KW-DEADBEEF`, `KW-TEST0001` diagnostic rows — safe to delete)

#### KNOWN RISKS & BLOCKERS
- `kora-sable.vercel.app` returns 402 (billing-suspended) — no redirect possible without paying Vercel or cutting a custom domain to the worker
- 3 synthetic test rows (`cf-migration-test@example.com`) remain in `early_access_submissions` — delete when convenient
- Wrangler OAuth token missing `billing:write` scope (only needed for paid-plan features)
- First `cf-build` stalled ~10min on an iCloud-evicted `tsconfig.json`/`package.json` in the parent `mysterious-brahmagupta/` dir; `package.json` renamed to `package.json.evicted` — parent-dir dataless files can still hang builds on cold machines

#### NEXT RECOMMENDED ACTION
1. Open PR for this branch → merge per Conventional Commit flow.
2. Add `.github/workflows` deploy job (`wrangler deploy` on `web-next/**` changes, `CLOUDFLARE_API_TOKEN` secret).
3. Decide custom domain (`keelway.dev` CNAME to worker) vs staying on workers.dev.
4. Pause/delete Vercel project `kora`; delete the 3 test rows in `early_access_submissions`.
