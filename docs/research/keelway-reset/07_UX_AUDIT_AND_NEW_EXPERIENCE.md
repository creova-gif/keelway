# 07 — UX Audit & New Experience
Status: PARTIAL — surface audit done (see 08); new-experience design blocked on wedge decision
Date: 2026-12-20

## Audit summary (from 01 + verified state)
- dev-app: 10+ views, typecheck green, test-gated fixtures (honest — can't fake prod state). 4 web surfaces total = fragmentation, not coverage.
- Public surface kora-sable.vercel.app = **HTTP 402, down** — first-run experience today is clone + install.sh.
- CLI works but was never installed on this machine — the "real" UX is undocumented.
- No UX/usability benchmarks exist (prompt requires evidence, not claims).

## Candidate experience contract (if wedge G)
Primary experience is **CLI output + CI check + evidence file**, not a dashboard:
- `verify` output: one line per decision class + bundle path + signature status.
- CI: PR check shows evidence summary + gate verdict; failure names the missing attestation.
- Viewer (optional, later): static-rendered evidence bundle — no app server required.

## Usability checks to run (post-decision)
- Time-to-first-verified-run on a fresh clone (target <10 min).
- PR author can explain a gate failure without reading docs.
- Security reviewer accepts bundle format without follow-up questions (interview test).
