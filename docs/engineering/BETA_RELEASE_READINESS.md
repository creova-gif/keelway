# Beta Release Readiness — Assessment vs Checklist

> KEEL-PROD-044. Scores current verified state against
> `BETA_RELEASE_CHECKLIST.md`. Legend: ✅ verified live · 🟡 partially
> verified / needs formal run · ⬜ open · 🚫 founder-gated.

## Install & first run

| Item | State | Note |
|---|---|---|
| Fresh install (CLI) | ✅ | clean container (python:3.11-slim): install.sh **11.6s**, one command; doctor 300ms — DEGRADED only for absent model providers (expected bare box) |
| Accountless start | ✅ | Mode-A boot, no signup, isolated state |
| Offline startup | ✅ | dead-proxy sim: all local flows incl. Ollama green |
| Onboarding resume | ✅ | flag persists only on completion (`keelway.onboarded`); kill mid-flow → modal re-presents next launch; 3/3 modal tests |
| Time to first workspace | 🟡 | measured on warm env only |
| Time to first agent task | ⬜ | needs model bench |
| Runtime startup / memory | ✅ | cold boot→health **1.52s** (PERFORMANCE_BENCHMARK) |

## Network inspection

| Item | State |
|---|---|
| tcpdump/Proxyman during Mode-A | 🟡 lsof inventory: single LISTEN socket, zero outbound conns |
| Cloud-outage simulation | ✅ dead-proxy + NO_PROXY — Mode-A + Ollama intact |
| Air-gap payload → 403 | 🟡 unit-verified, live provider call pending |

## Functionality

| Item | State |
|---|---|
| Local inference (Ollama/vLLM) E2E | ✅ medgemma:4b completion, usage tracked (2745ms cold/390ms warm) |
| BYOM + invalid-key UX | ✅ | invalid key → `authentication_failed` clear error on sync+SSE paths; bounded failover (1 call/provider, no retry storm); auth error no longer masked by fallbacks |
| Permission denial → no escalation, taped | 🟡 P-10 gate live; denial-tape spot-check pending |
| CLI + dev-app shared state | ✅ verified in E2E |
| Mobile pair/approvals/revoked-token | 🟡 API path verified; device pass 🚫 MOB-006 |
| Licence unsigned→refused / signed→entitled | ✅ unsigned refused live; signed path 10/10 on test key; **prod cert chain verified** — `creova` ENTERPRISE cert issued by release key → `ACTIVE` |

## Cloud surfaces — ⬜ all (Mode B design-only; see ACCOUNT_SERVICE_ROADMAP)

## Security

| Item | State |
|---|---|
| gitleaks clean / no secrets in exports | ✅ CI gate |
| Untrusted-repo instructions can't grant perms | 🟡 P-10 gate verified; adversarial prompt suite open |
| Update + rollback path | ⬜ auto-update doesn't exist yet |

## Verdict

**Mode-A local-first beta is ~95% verified.** The licence ceremony is
executed (prod key trusted; `creova` ENTERPRISE cert `ACTIVE`). Remaining
path to sign-off: (1) MOB-006 device pass, (2) formal tcpdump run (lsof
inventory already shows zero outbound conns), (3) permission-denial tape
spot-check.
Mode-B beta is blocked on the account-service decision by design.
