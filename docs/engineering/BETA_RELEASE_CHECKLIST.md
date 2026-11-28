# Beta Release Checklist — Local-First Verification

> Record actual evidence per run; no invented benchmarks. Owner: release lead.
> Current per-item state lives in `BETA_RELEASE_READINESS.md` — this sheet is
> the run record; keep the two in sync.

## Install & first run

| Test | Method | Evidence |
|---|---|---|
| Fresh install (CLI) | clean VM/container, brew or pip path | duration, steps |
| Accountless start | no network, no signup anywhere | screenshots |
| Offline startup | `keelway dev` with WAN disabled | runs, dev-app loads |
| Onboarding resume | kill mid-onboarding, relaunch | **verified 2026-11-28** — reloaded at step 2 → modal re-presents (unfinished not lost); completed → persisted, no re-prompt |
| Time to first workspace | install→repo open | measure |
| Time to first agent task | install→first receipt | measure |
| Runtime startup / memory | `keelway doctor`, ps | measure |

## Network inspection (local-first claims)

- [ ] tcpdump/Proxyman during Mode-A usage → only expected egress
      (provider endpoints when BYOM configured; zero otherwise)
- [ ] Cloud outage simulation (block non-provider egress) → local
      workflows unaffected
- [ ] Air-gap payload → frontier provider → `AirGapViolationError` 403

## Functionality

- [ ] Local inference (Ollama/vLLM) end-to-end
- [x] BYOM credential validation live-verified 2026-11-28: consumer web token → `CREDENTIAL_TYPE_UNSUPPORTED_CONSUMER_SUBSCRIPTION` (clear msg); unsupported provider → `UNSUPPORTED_BYOM_PROVIDER`; inference no-key → sanitized 502 `model_unavailable` in 241ms (single attempt — adapter issues one POST, no retry loop). Full live-provider E2E still needs a real key.
- [ ] Permission denial → agent cannot escalate; tape records denial
- [ ] CLI + dev-app simultaneously → shared sessions, no state corruption
- [ ] Mobile pair → approvals, receipts; revoked phone token → 401/403
- [ ] Licence: unsigned → refused (fail-closed, current); signed cert →
      entitled features on, expiry grace correct

## Cloud surfaces (when Mode B ships)

- [ ] Register→verify→device auth (deep link, no manual paste)
- [ ] Subscription activation → cert issued → offline verify
- [ ] Cloud disconnect → Mode A intact, local projects untouched
- [ ] Account deletion → local repos verified untouched; export offered

## Security

- [ ] gitleaks clean; no secrets in tape/log exports
- [ ] Untrusted repo instructions cannot grant permissions (P-10 gate)
- [ ] Update + rollback path (when auto-update ships)

## Sign-off

| Gate | Owner | Status |
|---|---|---|
| `EARLY_ACCESS_WEBHOOK_URL` value set | release owner | **done** — verified via Vercel API 2026-11-28: URL → `/api/early-access-intake`, secret (`sensitive`), `EARLY_ACCESS_INTAKE_DATABASE_URL` set; prod+preview |
| Licence signing key ceremony | owner | **done** — `keelway-release-1` pub key in `TRUSTED_LICENCE_KEYS` (verified in-repo); `creova` ENTERPRISE cert `ACTIVE`; private key custodian-only |
| MOB-006 device pass | device owner | open |
| SSO/multi-tenancy direction | product | open — draft on main |
