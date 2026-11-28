# Feature Entitlements & Monetization

> Feature → edition → delivery → account matrix. Existing model:
> `core/platform/subscription.py` (5 tiers) + `core/billing/entitlements.py`
> (Ed25519 offline certs). **Do not add artificial limits that break
> local-first.**

## 1. Editions (existing tier model)

| Edition | Price | What it adds | Delivery |
|---|---|---|---|
| Community | Free (Apache-2.0) | Full local core — runtime, CLI, dev-app, local+BYOM inference, air-gap, audit | git/brew |
| BYOM | $15/seat/mo | seat management, team quota caps | offline cert |
| Pro | $29/seat/mo | frontier routing + P-10 gates + audit exports | offline cert |
| Enterprise Sovereign | contract | self-host/VPC deploy, tenant budgets, SSO (future), support | cert + deploy |
| Marketplace | 85/15 creator split | verified third-party packs | future commerce rail |

0% token markup on every paid tier — BYOM calls settle with the user's own
provider, Keelway never resells tokens.

## 2. Per-capability entitlement check

| Paid capability | Customer value | Keelway cost | Needs account? | Needs licence? | Offline behavior |
|---|---|---|---|---|---|
| Seat management (BYOM) | team caps, attribution | low | optional | cert | full — offline check |
| Pro gates/exports | governance for frontier use | low | optional | cert | full |
| Hosted inference credits | no GPU needed | GPU $$$ | yes (metering) | usage ledger | refuses gracefully |
| Remote execution | cloud compute | compute $$$ | yes | usage ledger | n/a — local fallback = Mode A |
| Sync | cross-device | storage+egress | yes | included in seat | queues locally |
| Enterprise self-host | sovereignty | support | org | cert | full |
| Marketplace packs | ecosystem | review+host | creator only | n/a | local packs unaffected |

## 3. Anti-patterns (rejected)

- ❌ Cloud login to use local agents — violates local-first principle 8.
- ❌ Token resale markup — conflicts with BYOM honesty (0% is the brand).
- ❌ Hard online licence checks — a cloud outage must never freeze local
  work; grace periods already specified in `entitlements.py`.
- ❌ Paywalling core safety features (P-10 gates on local, air-gap) — those
  are the platform's integrity story, not upsell.

## 4. What actually generates recurring revenue

1. **Seats** (BYOM/Pro) — the team-governance value, offline-licensed.
2. **Enterprise contracts** — self-host/VPC + support.
3. **Hosted inference & remote compute** (Mode B/C, future) — usage-based,
  the one place a cloud account is mandatory because metering is impossible
  otherwise.
4. **Marketplace share** — 15% on verified third-party packs.

## 5. Activation path — the empty-key problem

`core/billing/licence_keys.py` ships `TRUSTED_LICENCE_KEYS = {}` → every
licence check refuses (fail-closed, correct). To sell anything:

1. Run `keelway entitlements keygen` on an isolated signing machine
   (owner action — the private key never enters the repo).
2. Commit the printed public key into `TRUSTED_LICENCE_KEYS`.
3. Issue certs server-side at purchase; the runtime verifies offline.

Until step 1–2 happen, every paid tier is UNSALEABLE — do not publish
checkout CTAs. This is the single gating item for paid beta.
