# GTM weekly demand ledger

Status: LIVE — updated weekly per Doc 18 flywheel. This file is the accelerator
demand exhibit: every row is a measurable signal, zeros included.

Schema: `date · channel · repos-with-action · gate-runs · inspect-downloads ·
interviews-booked · WTP-probes · notes`

## Week 0 — baseline (2026-12-22)

| date | channel | repos-with-action | gate-runs | inspect-downloads | interviews-booked | WTP-probes | notes |
|---|---|---|---|---|---|---|---|
| 2026-12-22 | all | 1 (self, PR #459) | CI runs on own PRs | 0 | 0 | 0 | Wedge surface shipped: profile README, keelway README, action.yml dogfooding, launch copy (doc 18 appendix). PyPI pending. |

## Shipped surface (baseline state — verify before updating)

- Profile: github.com/creova-gif — wedge README live, 6 atlas plates
- Wedge README: keelway repo `feat/keelway-verify` — SHA-pinned install + `uses:` gate snippet
- Package: `keelway-evidence` v0.1.0 — PyPI-ready metadata (publish pending)
- Gate: `gate` check green on PR #459 (dogfood proof)
- Copy: doc 18 appendix A (Marketplace, integration PR, Show HN, replies, Dev.to, receipts)

## How to log

- `repos-with-action`: count of external repos whose workflow runs `keelway-verify` (GH code search for `uses: creova-gif/keelway` or workflow files naming `keelway-verify`)
- `gate-runs`: actions-tab runs of the gate in adopting repos; self-runs count separately
- `inspect-downloads`: GitHub release/artifact downloads if bundles are published; else bundle links shared in PRs
- `interviews-booked`: Doc 05 kit sessions completed
- `WTP-probes`: explicit willingness-to-pay asks answered (yes/no/number)

Kill-gate reminders (doc 18): Marketplace <10 adopting repos in 30d → kill;
integration PRs all rejected → kill; Show HN <20 pts AND no install bump → kill.
