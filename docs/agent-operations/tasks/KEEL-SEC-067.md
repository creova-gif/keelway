# KEEL-SEC-067 — Verify-harness auth-gate integrity

## Status: COMPLETED

A live beta-checklist verification run surfaced a real defect in the
verification harness itself, fixed here.

### Finding
`control-keelway doctor` reported `authGateOwnedByUs: false` — unauthenticated
`GET /v1/platform/overview` returned **200** instead of 401 on a fresh isolated
instance. Root cause: a stray local `.env` in the repo root carried
`AUTH_REQUIRED=false`; `core/config.py` `load_dotenv()` reads it at import,
silently disabling the API auth gate on every local launch and corrupting any
verification run in this checkout. Not a product vulnerability — the code
default is `auth_required: True`; the override was developer-local. But it
means any local `.env` can silently corrupt verification evidence.

### Fix
- `control-keelway.mjs` `buildIsolatedEnv` pins `AUTH_REQUIRED: "true"` (real
  env vars beat `.env` values) — verification runs are now deterministic
  regardless of developer-local dotfiles.
- Operator's local `.env` flipped to `AUTH_REQUIRED=true` (dev signing key
  untouched). Post-fix live check: unauthenticated → 401, `kw_verify_*`
  token → 200, doctor 6/6.

### Related parallel work
PR #331 (KEEL-PROD-044 lane) independently closed the same checklist items
this run was verifying — onboarding-resume and BYOM invalid-key UX — and
shipped the substantive product fix (BYOM auth errors surfaced as
`authentication_failed` rather than masked by fallbacks; bounded failover,
no retry storm). This PR carries only the non-overlapping harness
determinism fix.
