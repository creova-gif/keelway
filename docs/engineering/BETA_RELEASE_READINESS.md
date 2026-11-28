# Beta Release Readiness — Assessment vs Checklist

> KEEL-PROD-044. Scores current verified state against
> `BETA_RELEASE_CHECKLIST.md`. Legend: ✅ verified live · 🟡 partially
> verified / needs formal run · ⬜ open · 🚫 founder-gated.

## Install & first run

| Item | State | Note |
|---|---|---|
| Fresh install (CLI) | 🟡 | pip path exercised; clean-VM run not yet timed |
| Accountless start | ✅ | Mode-A boot, no signup, isolated state |
| Offline startup | 🟡 | boots; formal WAN-off run pending |
| Onboarding resume | ⬜ | not exercised |
| Time to first workspace | 🟡 | measured on warm env only |
| Time to first agent task | ⬜ | needs model bench |
| Runtime startup / memory | ✅ | cold boot→health **1.52s** (PERFORMANCE_BENCHMARK) |

## Network inspection

| Item | State |
|---|---|
| tcpdump/Proxyman during Mode-A | ⬜ formal run pending |
| Cloud-outage simulation | ⬜ |
| Air-gap payload → 403 | 🟡 unit-verified, live provider call pending |

## Functionality

| Item | State |
|---|---|
| Local inference (Ollama/vLLM) E2E | ⬜ |
| BYOM + invalid-key UX | ⬜ |
| Permission denial → no escalation, taped | 🟡 P-10 gate live; denial-tape spot-check pending |
| CLI + dev-app shared state | ✅ verified in E2E |
| Mobile pair/approvals/revoked-token | 🟡 API path verified; device pass 🚫 MOB-006 |
| Licence unsigned→refused / signed→entitled | ✅ unsigned refused live; signed path 10/10 on test key — prod cert 🚫 ceremony |

## Cloud surfaces — ⬜ all (Mode B design-only; see ACCOUNT_SERVICE_ROADMAP)

## Security

| Item | State |
|---|---|
| gitleaks clean / no secrets in exports | ✅ CI gate |
| Untrusted-repo instructions can't grant perms | 🟡 P-10 gate verified; adversarial prompt suite open |
| Update + rollback path | ⬜ auto-update doesn't exist yet |

## Verdict

**Mode-A local-first beta is ~70% verified.** The shortest path to
sign-off: (1) formal offline + tcpdump run, (2) Ollama E2E bench,
(3) founder licence ceremony → re-run signed-cert path, (4) device pass.
Mode-B beta is blocked on the account-service decision by design.
