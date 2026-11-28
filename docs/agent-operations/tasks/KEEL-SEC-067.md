# KEEL-SEC-067 — Verify-harness auth-gate integrity + beta checklist live pass

## Status: COMPLETED

Live beta-checklist verification run surfaced a real defect, fixed here.

### Finding
`control-keelway doctor` reported `authGateOwnedByUs: false` — unauthenticated
`GET /v1/platform/overview` returned **200** instead of 401 on a fresh isolated
instance. Root cause: a stray local `.env` in the repo root carried
`AUTH_REQUIRED=false`; `core/config.py` `load_dotenv()` reads it at import,
silently disabling the API auth gate on every local launch and corrupting any
verification run in this checkout.

### Fixes
- `control-keelway.mjs` `buildIsolatedEnv` now pins `AUTH_REQUIRED: "true"`
  (real env vars beat `.env` values) — verification runs are deterministic
  regardless of developer-local dotfiles.
- Local `.env` flipped to `AUTH_REQUIRED=true` (dev signing key untouched).
  After the fix: unauthenticated → 401, `kw_verify_*` token → 200, doctor 6/6.

### Checklist items verified live this run
- **Onboarding resume** ✅ — reloaded at step 2 → modal re-presents (unfinished
  flow not lost); completed → `keelway.onboarded` persists, no re-prompt.
- **BYOM invalid-key UX** 🟡→verified-gate — consumer web token →
  `CREDENTIAL_TYPE_UNSUPPORTED_CONSUMER_SUBSCRIPTION`; unsupported provider →
  `UNSUPPORTED_BYOM_PROVIDER`; inference no-key → sanitized 502
  `model_unavailable` in 241ms (single POST, no retry loop — no retry storm).
  Live-provider E2E still needs a real key.

Evidence: `/tmp/keelway-evidence-beta2/` (ARIA snapshots, API JSON readbacks).
Docs updated: `BETA_RELEASE_CHECKLIST.md`, `BETA_RELEASE_READINESS.md`.
