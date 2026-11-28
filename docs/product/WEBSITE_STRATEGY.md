# Website Strategy

> Audit of `web-next/` against local-first positioning. Verdict: the site is
> already ~80% aligned; this doc records what is verified vs what must not
> be claimed yet.

## 1. Verified current state

- `/signup` correctly splits **Community — self-hosted** (Apache-2.0,
  "runs fully offline; your tapes never leave the machine", install command
  first) from **Keelway Cloud — private preview** (magic-link waitlist).
- `/api/early-access` → private webhook only, fail-closed 503, origin
  allowlist, no PII to public surfaces (WEB-057 verified live).
- `/pricing` publishes the 5-tier model honestly (Community free, BYOM $15,
  Pro $29, Enterprise VPC, marketplace 85/15, 0% token markup).

## 2. CTA policy

- **Primary**: "Install Keelway" / "Download Keelway" — install command
  today; desktop download only after `docs/engineering/DESKTOP_DISTRIBUTION.md`
  ships a verified binary.
- **Secondary**: Docs, Product demo, Developer tools, Sign in (grey until
  accounts exist), Enterprise inquiry.
- **Forbidden until real**: "Sign up" as the primary path (there is no
  account), desktop download buttons for unbuilt platforms, any Mode-C
  claim.

## 3. Claim hygiene (hard rules)

- "Offline/private" claims only for air-gapped routing paths — BYOM egress
  is disclosed wherever provider choice is presented.
- "Runs fully offline" stays accurate for Community: it means *the software*
  runs offline; inference still depends on which provider is configured —
  keep the phrasing precise.
- No feature page may advertise functionality that is [MISSING] or
  [PROPOSED] in `docs/audits/LOCAL_FIRST_PRODUCT_AUDIT.md` without a
  "planned / private preview" label.

## 4. Page map

| Page | Status |
|---|---|
| Home (install-first hero) | [VERIFIED] |
| /signup (community vs cloud split) | [VERIFIED] |
| /pricing | [VERIFIED] |
| Install/CLI docs page | [PARTIAL] — docs exist, dedicated install page optional |
| Desktop download page | [BLOCKED] — no desktop binary |
| Account portal | [MISSING] — needs Mode B |
| Release notes | [PROPOSED] — CHANGELOG exists in repo |
