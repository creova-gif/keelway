# Account Service Roadmap — Mode B Design (Sprint 04, design-now)

> KEEL-PROD-044. Design-only deliverable — **nothing here is built or
> marketable**. Canonical anchors: `IDENTITY_ARCHITECTURE.md` Domain 3
> (PROPOSED), `ACCOUNT_REQUIREMENTS.md`, `SSO_MULTITENANCY_DIRECTION.md`,
> `POST_AUDIT_EXECUTION_PLAN.md` §Sprint 04.

## Trigger condition

No Keelway account exists until a **paid connected service** justifies
it. Recommendation carried forward: **hosted inference** — cleanest
metering story (per-token ledger already exists), highest demand signal,
zero new infra vs remote execution's fleet cost.

Decision inputs for the founder gate: demand evidence (early-access
signup intent), unit economics at BYOK-vs-hosted delta, support load.

## Proposed service boundaries (Mode B, minimal)

| Surface | Scope | Notes |
|---|---|---|
| Account | work email + magic-link only (no passwords) | matches `web-next` sign-in page reality |
| Device auth | deep link `keelway://` → local runtime binds to account; never manual token paste | desktop/mobile already have deep-link needs |
| Entitlement bridge | cloud issues signed licence cert → local `entitlements install` (or auto-delivered) → offline verify | reuses the verified Ed25519 path; zero new crypto |
| Metering | server-side token ledger for hosted inference only | reuse `cost` ledger semantics |
| Billing rail | Stripe (subscription + metered); modeled in `core/billing/subscription.py` | keep PCI scope at SAQ A via hosted checkout |

## Non-goals for v1

SSO/OIDC (deferred), org/team seats (multi-tenancy is Mode D), sync of
repo data (privacy posture: nothing leaves the machine), remote
execution, marketplace.

## Hard invariants carried from Mode A

1. Local mode remains fully functional with the service down or the
   account deleted (checklist: "Cloud disconnect → Mode A intact").
2. Licence certs remain verifiable offline — cloud outage ≠ feature loss.
3. Account stores only: email, key fingerprints, billing pointer, cert
   issue log. **No repo content, no prompts, no tape data.**
4. Deletion path offers export and proves local repos untouched.

## Build order (post-decision)

1. Account service (email+magic-link, device bind) — smallest deployable.
2. Entitlement bridge (cert issue → install flow) — wires the verified path.
3. Hosted inference gateway + metering + Stripe SAQ-A checkout.
4. Beta checklist §Cloud surfaces run → sign-off.

## Open questions for founder

- Entity/pricing for hosted inference vs BYOK premium markup?
- Do we meter per-token pass-through or flat seat + fair-use?
- Support/SLA exposure during private preview?
