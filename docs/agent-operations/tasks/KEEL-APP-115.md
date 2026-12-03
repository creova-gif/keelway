# KEEL-APP-115 — Marketplace honest-state fixes + Account · optional pairing rail (artboard 25.24, traceability backlog #9c)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `feature/keel-app-115-marketplace-account`
- **Design source**: Paper artboard **25.24 — Marketplace, account & remote access** (page 25, `p-O-0`), `IMPLEMENTATION_TRACEABILITY.md` §2 row "25.24 Marketplace" + §3 item 9

## Objective

Align the marketplace surface with artboard 25.24 and epistemic-honesty rules: remove fabricated claims, let publishers set a real price, and add the missing **Account · optional / Local-first by default** rail backed by the real `/v1/auth/*` pairing API.

## What changed

| File | Change |
|---|---|
| `dev-app/src/lib/api.ts` | **New section** — `AuthTokenRecord`, `PhonePairingCode`, `fetchAuthTokens()` (`GET /v1/auth/tokens`), `createPhonePairingCode()` (`POST /v1/auth/pairing-codes`), `revokeAuthToken()` (`DELETE /v1/auth/tokens/{id}` — raw same-origin fetch since the endpoint answers 204). All decode-validated, all fail to `null`/`false` honestly when the runtime is unreachable or the session lacks `MANAGE_KEYS`. |
| `dev-app/src/components/platform/AccountPairingPanel.tsx` | **New** (~190 lines). Right-rail panel per 25.24: "Account · optional" + local-first copy, pairing-ceremony explainer (single-use code, hash-only storage, scoped `phone` role), **Start pairing** → mints + displays the code once with expiry, **Paired devices** list filtered to `role === "phone"` (name, paired/last-seen/expiry, status chip paired/expired/revoked, Revoke on live devices only), unreachable-runtime and empty states, footnote that remote egress requires posture approval. |
| `dev-app/src/components/platform/MarketplaceAndDocsViews.tsx` | Catalog + account rail now share an `xl:grid-cols-[1fr_300px]` layout (rail is `sticky`); **honest-state fixes**: installed card no longer claims "Receipt … SPDX License · 85/15 Creator Settlement Verified" → now `Installed · manifest sha256:… · scoped writes editable via Configure`; publish form gains a real **Price (USD/month, 0 = free)** input flowing into `priceLabel`/`price_usd` instead of hardcoded `$14 / mo`. |
| `dev-app/src/__tests__/marketplace-account.test.tsx` | **New** — 7 tests: panel copy/empty state, phone-role filtering + status chips + revoke DELETE, pairing-code mint/display, unreachable honesty, no fabricated receipt/license claims, price → label flow, rail mounted in marketplace view, axe. |
| `core/dev_app_dist/` | Rebuilt via `npm run build`. |

## Design decisions

- **Real pairing API, not a mock**: `/v1/auth/pairing-codes`, `/v1/auth/tokens`, and `DELETE /v1/auth/tokens/{id}` all exist in `core/api/auth_routes.py` (phone pairing shipped under KEEL-MOB-*). The panel surfaces exactly what the backend offers — no fabricated device fingerprints, revocation keys, or posture-approval receipts from the artboard's illustrative copy.
- **`phone`-role filter**: `/v1/auth/tokens` returns all token roles; only `role === "phone"` entries are devices. Engineer/owner tokens never appear in the paired-devices list.
- **Status derivation**: `revoked_at` → revoked, `expires_at` in past → expired, else paired. Revoke button only on live paired devices.
- **Grant chips skipped deliberately**: the artboard shows permission chips (READ_RECEIPTS, NO_EGRESS…) but `MarketplacePackageItem` carries no grant model — the publish payload's `permissions` block is per-package config, not a listing field. Rendering chips would fabricate data.
- **Price honesty**: `price_usd: 0` → "Free" label; enterprise pricing_model unchanged.

## Verification

- `npx tsc --noEmit`: clean
- `npx vitest run src/__tests__/marketplace-account.test.tsx`: 7/7 pass (incl. axe WCAG 2.2 AA)
- `npx vitest run` (full suite): **268/268 pass** (40 files)
- `npm run build`: success; dist rebuilt

## Known risks / notes

- `POST /v1/auth/pairing-codes` requires `Permission.MANAGE_KEYS` — sessions without it get an honest error message, not a fake code.
- Device "fingerprint approval" and "revocation key" ceremony steps from the artboard have no backend equivalent; the panel describes the real ceremony (code → phone-role token → revocable) instead.
