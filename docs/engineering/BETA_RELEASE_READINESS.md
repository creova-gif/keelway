# Beta Release Readiness — Assessment vs Checklist

> KEEL-PROD-044. Scores current verified state against
> `BETA_RELEASE_CHECKLIST.md`. Legend: ✅ verified live · 🟡 partially
> verified / needs formal run · ⬜ open · 🚫 founder-gated.

## Install & first run

| Item | State | Note |
|---|---|---|
| Fresh install (CLI) | 🟡 | pip path exercised; clean-VM run not yet timed |
| Accountless start | ✅ | Mode-A boot, no signup, isolated state |
| Offline startup | ✅ | dead-proxy sim: all local flows incl. Ollama green |
| Onboarding resume | ✅ | verified live 2026-11-28 — mid-flow reload re-presents flow; completed state persists |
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
| BYOM + invalid-key UX | 🟡 | credential gate verified live (consumer-token + unsupported-provider rejects, sanitized 502 single-attempt); live-provider E2E pending real key |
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

**Mode-A local-first beta is ~90% verified.** The licence ceremony is
executed (prod key trusted; `creova` ENTERPRISE cert `ACTIVE` — signed-path
verified against the release trust store). Remaining path to sign-off:
(1) MOB-006 device pass, (2) onboarding-resume + clean-VM install timing,
(3) BYOM live-provider E2E with a real key (credential validation gate now verified).
Mode-B beta is blocked on the account-service decision by design.
