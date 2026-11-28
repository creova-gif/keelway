# End-to-End Test Results — KEEL-PROD-044 Sprint 01

> verify-keelway isolated instance, 2026-11-28, port 61646.
> Evidence dir `/tmp/keelway-evidence-prod044` (screenshot + JSON bodies).

## A. Accountless installation [VERIFIED]

Isolated launch → `/health` 200 → auth'd `/v1/platform/workspaces` →
`/app` hydrated (`Unified workspace bar` mounted) → Home view rendered
(`home-view.png`). No account, no signup prompt anywhere.

## E. Licence activation [VERIFIED-fail-closed]

- `entitlements status` → `COMMUNITY`, `NO_TRUSTED_KEY`, features:
  guided_builder, local_agent_loop, mcp_plugins, multi_workspace_registry.
- `entitlements install /tmp/fake-licence.json` →
  `Licence refused: no trusted licence signing key is configured` — fail
  closed exactly as designed.
- Unit suite: `pytest tests/test_licence_signing.py
  tests/test_entitlements_and_sbom.py` → **13 passed**.

## F. Mobile pairing (server side) [VERIFIED]

- `POST /v1/auth/pairing-codes` → `keelway_pair_…` code, 10-min expiry.
- `POST /v1/auth/pair` → phone-role token, 30-day expiry.
- Scope: `whoami` → role `phone`, perms `["approve_agent_steps"]` only;
  `/v1/agent/runs`, `/v1/audit/merkle/root` → 200;
  `/v1/platform/overview`, `/v1/auth/tokens` → **403**; unauth → **401**.
- Device UX pass: BLOCKED (needs physical iPhone — KEEL-MOB-006).

## I. Website & waitlist [VERIFIED-static]

- CTA = "Install Keelway" + `InstallCommand`; no Download claims.
- Sign-in: disabled SSO/GitHub now labeled "Planned for…"; magic-link is
  waitlist intake labeled "Request access" — no fake-login implication.
- `/api/early-access`: origin allowlist, 5/10min IP rate-limit, 4KB cap,
  strict field validation, HTTPS-only webhook with private-IP SSRF
  rejection, optional HMAC `X-Keelway-Signature-256`, fail-closed 503,
  5s timeout, no redirects. Live POST test pending webhook config
  [FOUNDER].

## Stranded-branch resolution [VERIFIED]

`fix/KEEL-REL-071-main-green` inspected: task doc byte-identical to main,
test recalibrations superseded by `web-next` versions, worktree clean.
Deleted — no unique work lost.

## Not yet executed (queued)

- B (BYOK credential E2E), C (desktop — doesn't exist), D (parallel
  worktrees), G (failure recovery), H (full offboarding), J (connected
  services — nothing to test), timing benchmarks.
