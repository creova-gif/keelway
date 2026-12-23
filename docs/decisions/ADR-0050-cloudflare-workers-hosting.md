# ADR-0050 — Marketing Site Hosting: Vercel → Cloudflare Workers (OpenNext)

**Status:** Accepted
**Date:** 2026-12-22
**Deciders:** Devin (implementation), J. Mafie (sponsor)

## Context

The `web-next` marketing site (kora) ran on Vercel since KEEL-WEB-051. On
2026-12-22 the account's billing suspension began serving HTTP 402 for all
project requests — the public site was effectively down. The sponsor
directed a migration to Cloudflare Workers ("switch from vercel for now
due to billing"). Constraints: the app is a full Next.js 15.5.29 build
(32 routes, App Router, two fail-closed API endpoints backed by Neon
Postgres), so a static export is not an option; a real runtime is
required. `netlify` and `cloudflare` MCP/CLI surfaces were both
available; Cloudflare was chosen.

## Decision

Deploy `web-next` to a Cloudflare Worker named `kora` via
`@opennextjs/cloudflare@1.21.0` (pinned: ≥7-day release-age rule; latest
1.21.2 also requires next≥15.5.31, repo is on 15.5.29).

- `open-next.config.ts`: `defineCloudflareConfig()` defaults.
- `wrangler.jsonc`: `nodejs_compat` + `fetch_redirect_error` compat
  flags, ASSETS binding on `.open-next/assets`, non-secret vars
  (`EARLY_ACCESS_ALLOWED_ORIGINS`, `EARLY_ACCESS_WEBHOOK_URL`).
- Scripts: `cf-build` / `cf-preview` / `cf-deploy`.
- Secrets via `wrangler secret put`:
  `EARLY_ACCESS_INTAKE_DATABASE_URL` (Neon `keelway-intake`,
  `neondb_owner` role) and a freshly generated
  `EARLY_ACCESS_WEBHOOK_SECRET`. The old secret could not be ported —
  Vercel `sensitive` vars are write-only — and did not need to be: it is
  a shared secret between two routes inside one deployment, so rotation
  is free.
- `FLAGS_SECRET` was intentionally not ported: no code reads it (dead
  Vercel-side env).

### Same-origin dispatch adaptation

`POST /api/early-access` was designed to forward a signed payload to the
private intake over public HTTPS. Two Cloudflare-specific behaviors were
found by live probing:

1. `redirect: "error"` throws `TypeError` in workerd unless the
   `fetch_redirect_error` compatibility flag is enabled (enabled).
2. A Worker cannot subrequest its own `workers.dev` hostname — the
   subrequest is rejected at the edge (observed: HTTP 404, no worker
   invocation logged), and self service-bindings are disallowed.

`early-access/route.ts` now dispatches to the intake route's `POST`
handler in-process when `new URL(EARLY_ACCESS_WEBHOOK_URL).origin` equals
the request origin; external webhook URLs still traverse real HTTPS with
the identical signed body and HMAC verification. The contract —
exclusive private receiver, signature-verified, fail-closed — is
unchanged; only the transport for the self-hosted default differs.

## Consequences

- Public URL is now `https://kora.creativeinnovationspace.workers.dev`.
  `kora-sable.vercel.app` returns 402 (billing) with no redirect path;
  restoring a redirect requires paying Vercel or adding a custom domain
  on Cloudflare (`keelway.dev` already in `DEFAULT_ALLOWED_ORIGINS`).
- `DEFAULT_ALLOWED_ORIGINS` still lists both Vercel hostnames — harmless;
  the workers.dev origin is supplied via `EARLY_ACCESS_ALLOWED_ORIGINS`.
- CI deploy (GitHub Action → `wrangler deploy`) is a deliberate
  follow-up; manual `npm run cf-deploy` is the current path.
- Vercel project `kora` (prj_LLPIlcvnuPLnoN5iG24Q1njtcsPz) can be
  paused/deleted once the migration is confirmed durable.
