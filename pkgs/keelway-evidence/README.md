# keelway-evidence

Cryptographic evidence layer for AI agents — a signed, exportable record of what
your agents ran, were allowed to run, and verified. A CLI and CI gate, not a
platform.

## Install

```bash
pip install keelway-evidence
pip install keelway-evidence[serve]   # hosted verify endpoint
```

## Usage

```bash
# Generate an org signing keypair (keep the private key out of the repo)
keelway-verify keygen --out org.pem --pub-out org.pub

# Record an agent transcript into a signed evidence bundle
keelway-verify record --from codex rollout.jsonl --key org.pem -o evidence.json
keelway-verify record --from claude session.jsonl --key org.pem -o evidence.json

# Verify a bundle, pinned to your org's public key (CI gate)
keelway-verify check evidence.json --key org.pub
keelway-verify check evidence.json --key org.pub --github   # GH annotations + summary

# Human-readable run record
keelway-verify inspect evidence.json

# Run a command inside verified sandbox confinement; the confinement proof,
# command, and result are signed into the bundle
keelway-verify wrap --key org.pem -o run.json -- <command>

# Supply-chain tool pinning
keelway-verify lock pin --tool <name> --version <v> --digest sha256:<digest>
keelway-verify lock verify
```

## Hosted verify endpoint

```bash
keelway-evidence-serve --keys-dir ./org-keys --port 8080
# POST /v1/evidence/verify  — bundle JSON → verdict, findings, merkle root
# GET  /healthz             — {status, pinned_orgs}
```

Org keys are pinned server-side from `--keys-dir` (`<org_id>.pub`); a bundle
verifies only if its `policy.org_id` resolves to a pinned key and the signature
validates under it.

## GitHub Action

```yaml
- uses: creova-gif/keelway@<ref>
  with:
    bundle: evidence.json
    key: org.pub
```

## What it proves

- **Integrity**: events form a hash chain committed to a merkle root; any edit,
  truncation, reorder, or insert fails `check`.
- **Authenticity**: bundles are ed25519-signed; `check --key` pins the expected
  signer out-of-band so a forged bundle cannot pass.
- **Confinement** (`wrap`): escape probes must all fail before execution;
  unverifiable confinement yields a signed `execution_refused`, not a run.
- **Content safety**: stored previews are DLP-scrubbed; raw content is kept only
  as hashes.
