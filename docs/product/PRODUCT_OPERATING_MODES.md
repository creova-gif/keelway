# Product Operating Modes

> The four modes — each labeled by what exists today. Selected at onboarding,
> switchable later; local state survives mode changes.

## Mode A — Local only  [VERIFIED]

- No Keelway account (none exists to require).
- Local project storage, local agent runtime, local inference where
  configured; BYOM frontier calls optional with the user's own keys.
- Local tools/config, no sync. Works fully offline minus provider calls.
- **This is the default and today it is the only mode.**

## Mode B — Connected local  [PARTIAL]

- Same local execution as Mode A, plus an optional Keelway account for:
  hosted inference credits, settings sync, subscription/seat management,
  licence issuance.
- Exists today only as offline-licence plumbing
  (`core/billing/entitlements.py`, fail-closed until keys are signed) —
  no account system yet.

## Mode C — Cloud execution  [MISSING]

- Authenticated account; remote execution on Keelway-hosted compute;
  remote workspaces; usage-based billing; data-processing disclosures.
- Requires the Mode-D-capable identity + control plane first. Not built —
  do not market it.

## Mode D — Enterprise  [PARTIAL]

- Organization-managed identity (SSO), centralized admin, RBAC, deployment
  policies, audit, self-hosted or managed infra, network/data restrictions.
- Exists today: self-host deploy (`deploy/`), tenant budgets + tenant audit
  chain (`core/cluster/postgres_adapter.py`), 5-role RBAC, air-gap classes.
- Missing: SSO/OIDC (direction draft `docs/product/SSO_MULTITENANCY_DIRECTION.md`),
  org admin plane, IdP sync.

## Mode → requirement matrix

| Requirement | A | B | C | D |
|---|---|---|---|---|
| Keelway account | never | optional | required | org-issued |
| Internet | none (except provider calls) | intermittent | yes | per policy |
| Keelway infra | none | control plane | compute plane | customer or Keelway managed |
| Local data stays local | always | local by default | disclosed egress | per policy |
| Billing | n/a | seat/usage | usage | contract/licence |

## Rules

1. Mode A must never silently upgrade: any mode-B feature prompts for auth
   at the point of use, with a clear reason ("hosted inference needs an
   account to meter credits").
2. Disconnecting an account returns the install to Mode A with all local
   projects intact (`docs/product/ONBOARDING_OFFBOARDING.md` §offboarding).
3. Offline license certs (Ed25519) mean Mode B features keep working during
   a cloud outage within grace — local workflows are never gated on
   Keelway uptime.
