# Post-Audit Execution Plan (KEEL-PROD-044)

> Dependency-aware backlog from the founder's post-audit directive. Baseline:
> `origin/main` @ `2151533`. Founder checklist: all 9 authorized; SSO deferred.
> Labels: **[FOUNDER]** requires the founder/custodian · **[DEVICE]** physical
> hardware needed · rest are agent-executable.

## Resolved this sprint (Sprint 01 partial)

- **Stranded branch `fix/KEEL-REL-071-main-green`**: INSPECTED → fully
  superseded. Task doc byte-identical on main; parity-test recalibrations
  re-done against `web-next/`; worktree clean. Deleted worktree + local
  branch (was never pushed). Nothing lost.
- **Licence toolchain verified**: `entitlements keygen|issue|install|status`
  complete; Ed25519 cert sign/verify; `.keelway/entitlements.json`
  persistence; `trusted_keys` dev override. 13/13 tests pass. Live E2E:
  fake licence → `NO_TRUSTED_KEY_REFUSAL` (fail closed confirmed).
- **`docs/engineering/LICENCE_KEY_CEREMONY_RUNBOOK.md`** — threat model,
  isolated-env keygen, custodian storage, public-key PR distribution,
  issue/install flows, rotation/revocation/emergency, security-test map.
- **Website claims**: SSO on pricing + sign-in now labeled `(roadmap)` /
  `planned`; disabled SSO/GitHub buttons retitled `Planned for…`. Everything
  else verified honest (Install CTA, fail-closed intake, private-preview
  framing).
- **Live Mode-A verification** (isolated instance, evidence in
  `/tmp/keelway-evidence-prod044`): accountless boot → workspaces → Home
  view hydrated; named-token mint (auditor); pairing-code → redeem →
  phone token (30d expiry, `approve_agent_steps` only); phone token 403 on
  non-allowlist, 200 on whoami/runs/merkle; unauthenticated → 401.

## Remaining Sprint 01

| Item | Status | Owner |
|---|---|---|
| `EARLY_ACCESS_WEBHOOK_URL` value | Route fully hardened (origin allowlist, rate-limit, SSRF guard, HMAC, fail-closed 503); needs the private endpoint value set in Vercel env | **[FOUNDER]** |
| Licence signing ceremony | Runbook ready; custodian runs keygen off-repo, PRs the public key | **[FOUNDER]** |
| MOB-006 device pass | Runbook on main (`KEEL-MOB-006.md`); needs physical iPhone | **[DEVICE]** |
| Local-first workflow bench (install→first task timing) | Partially done this sprint; full bench = follow-up | agent |

## Sprint 02 — Desktop beta (approved, time-boxed)

Tauri feasibility build wrapping `core/dev_app_dist` + Python runtime
sidecar. Scope: `desktop/` scaffold, sidecar lifecycle (spawn/health/
shutdown), localhost-only binding, launch-token handoff to webview,
keychain integration via Tauri plugin, crash recovery, packaging arm64
macOS first. NOT a second frontend. Success = installable DMG passing the
checklist in DESKTOP_DISTRIBUTION.md §3.

## Sprint 03 — Local commercial product

Licence activation E2E on a prod-signed cert (post-ceremony), entitlement
UI state, model-provider UX pass, install/update/uninstall validation.

## Sprint 04 — Connected foundation (design-now, build-later)

Individual account architecture (IDENTITY_ARCHITECTURE §5), first paid
connected service decision — recommendation: **hosted inference** (cleanest
metering story, highest demand signal vs remote execution's infra cost).
No account exists until a service justifies it.

## Sprint 05 — Enterprise/expansion

SSO (deferred per founder), remote execution, sync, desktop platform #2/3,
marketplace rail.

## Founder gates ledger

| Gate | State |
|---|---|
| Licence signing ceremony | runbook ready — awaiting custodian |
| `EARLY_ACCESS_WEBHOOK_URL` | route ready — awaiting value |
| MOB-006 device pass | runbook ready — awaiting device |
| First paid cloud service | recommended: hosted inference — awaiting decision |
| Pricing validation with developers | open |
| Desktop build go/no-go for beta | feasibility approved; ship-gate after DMG verification |
| `fix/KEEL-REL-071-main-green` | **RESOLVED — deleted, superseded** |
| SSO | deferred per founder |
