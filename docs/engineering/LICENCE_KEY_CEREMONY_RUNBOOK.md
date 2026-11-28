# Licence Signing-Key Ceremony Runbook

> Founder-controlled procedure for the production Ed25519 licence signing key.
> **The private key must never enter the repository, a PR, CI logs, a shared
> agent environment, or any doc.** Verified tooling: `cli.py entitlements
> keygen|issue|install|status`, `core/billing/{entitlements,licence_keys}.py`.

## 1. Threat model

| Threat | Control |
|---|---|
| Private key leak → anyone mints licences | Key generated on an isolated machine, mode 600, offline storage; only the public key enters the repo |
| Tampered licence installed | Ed25519 signature over canonical JSON payload — any field change breaks verification (`test_any_field_change_breaks_the_signature`) |
| Licence forged by a different key | `key_id` must exist in `TRUSTED_LICENCE_KEYS`; unknown id → `UNKNOWN_SIGNING_KEY` |
| Verifier tricked into signing | Verify path holds public keys only (`test_verifier_holds_no_signing_material`) |
| Expired licence reused | `expires_at` checked; `IN_GRACE_PERIOD` allows a bounded grace, then `EXPIRED` |
| Empty trust store misused | Fail closed — `NO_TRUSTED_KEY_REFUSAL` until a key is committed |
| Legacy HMAC forgery | Old HMAC-format licences refused (`test_old_hmac_style_licence_is_refused`) |
| Replay of billing webhooks | Idempotency + HMAC verify + source-default-secret refusal in `BillingWebhookHandler` |

Residual: a stolen private key is unrecoverable to detect — mitigated by
rotation + emergency replacement (§7). There is no revocation-list
infrastructure; revocation = key rotation, which invalidates all certs
signed by the retired key.

## 2. Isolated execution environment

- Air-gapped or minimally-networked machine, full-disk encrypted.
- Fresh checkout (or vendored copy) of the repo — same commands, no network.
- No shared agent sandboxes, no CI runners, no cloud shells.
- Screen/session logging OFF; terminal scrollback cleared afterward.

## 3. Key generation (custodian only)

```bash
# On the isolated machine, inside a private directory (NOT the repo):
python cli.py entitlements keygen --out ~/keelway-licence-keys/prod-1.pem --key-id sorvex-prod-1
```

`keygen` guarantees: new file only (`O_EXCL`, refuses overwrite), mode 600,
prints the public key line for `TRUSTED_LICENCE_KEYS`. Key id convention:
`sorvex-prod-<n>`; never reuse an id.

## 4. Private key storage & custodianship

- Primary: hardware-backed encrypted storage (1Password/Bitwarden secure
  note, or encrypted USB in a safe) held by the founder.
- Backup: one sealed offline copy; document its location, not its content.
- Access list: named custodians only. Never in cloud sync, never in the
  repo, never pasted into chat/agent sessions.

## 5. Public key distribution

1. Custodian copies the printed `"sorvex-prod-1": "<pub>"` line.
2. A normal PR adds it to `core/billing/licence_keys.py`
   `TRUSTED_LICENCE_KEYS` — public material only, safe to commit.
3. Release note states the key id; customers verify installed licences
   via `python cli.py entitlements status`.

## 6. Issuing a licence (custodian only, isolated machine)

```bash
python cli.py entitlements issue \
  --key ~/keelway-licence-keys/prod-1.pem --key-id sorvex-prod-1 \
  --org <org-id> --org-name "<Org>" --tier pro --seats 25 \
  --feature <feature> [--feature ...] --days 365 \
  --out <org-id>-licence.json
# Deliver the JSON to the customer out-of-band (signed email/keybase portal).
```

Customer installs: `python cli.py entitlements install --file <org-id>-licence.json`
→ verified offline against `TRUSTED_LICENCE_KEYS`, persisted to
`.keelway/entitlements.json`. Uninstall/reinstall unaffected.

## 7. Rotation, revocation, emergency replacement

- **Rotation**: schedule before the existing key's certificates expire;
  generate `sorvex-prod-<n+1>`, add it (keep the old id until its certs
  expire), re-issue. Overlap window = old cert max expiry.
- **Revocation**: no per-cert CRL. Revoke by removing the signing key id —
  all certs from that key then fail `UNKNOWN_SIGNING_KEY`. For per-org
  revocation without rotation, expiry is the mechanism (issue short
  durations to risky customers).
- **Emergency (key compromised)**: (1) generate replacement on the isolated
  machine, (2) emergency release swapping `TRUSTED_LICENCE_KEYS`, (3)
  re-issue affected licences under the new key, (4) record the incident.
- **Recovery (key lost)**: same as compromise minus the incident urgency —
  old certs keep working until expiry; generate a new key for new issues.

## 8. Security testing (already in suite)

`pytest tests/test_licence_signing.py tests/test_entitlements_and_sbom.py`
covers: round-trip sign/verify, tamper detection, cross-key refusal,
legacy-format refusal, no-signing-material-in-verifier, community fallback,
CLI keygen→issue→install E2E, grace period, seat limits, webhook
idempotency, SBOM verify. Pre-ceremony: run the suite on the release
commit; post-ceremony: install a real prod-signed licence on a clean
machine and verify `status` + a gated feature check.

## 9. Dev/test fixtures (non-production)

Do NOT add a test key to `TRUSTED_LICENCE_KEYS` — that silently disables
fail-closed for every real install. Tests and dev flows use the
`trusted_keys` override on `EntitlementManager` / `is_valid`, which is how
`test_licence_signing.py` already works.
