# Beta Release Checklist — Local-First Verification

> Record actual evidence per run; no invented benchmarks. Owner: release lead.

## Install & first run

| Test | Method | Evidence |
|---|---|---|
| Fresh install (CLI) | clean VM/container, brew or pip path | duration, steps |
| Accountless start | no network, no signup anywhere | screenshots |
| Offline startup | `keelway dev` with WAN disabled | runs, dev-app loads |
| Onboarding resume | kill mid-onboarding, relaunch | resumes without loss |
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
- [ ] BYOM inference end-to-end; invalid key → clear error, no retry storm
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
| `EARLY_ACCESS_WEBHOOK_URL` value set | release owner | open |
| Licence signing key ceremony | owner | open — blocks paid tiers |
| MOB-006 device pass | device owner | open |
| SSO/multi-tenancy direction | product | open — draft on main |
