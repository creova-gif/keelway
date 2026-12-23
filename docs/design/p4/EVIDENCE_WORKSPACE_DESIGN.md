# P4 — Evidence Workspace · Hi-Fi Design Spec

> T0 deliverable · 2026-12-22 · The flagship destination (T3, first vertical slice). Grounded in `EVIDENCE_SCHEMA_API_MAP.md` — every pixel below is backed by a real field or an explicitly labeled absence.

## 1. Information model

Two record types, always labeled — never visually merged:

- **Evidence bundle** (`keelway-evidence/v0`) — independently verifiable, signed, pinned-signer.
- **Platform tape** (internal `/v1/audit/*` chain) — runtime audit record; verified structure ≠ independently verifiable bundle.

## 2. Layout — three columns (Maritime shell convention)

```
┌─ header: EVIDENCE · <n> records        posture chip ──────────────────────────┐
├──────────────┬──────────────────────────────────────────┬───────────────────┤
│ BUNDLES rail │  Evidence bundle · <bundle_id>            │ VERDICT LADDER    │
│ (list)       │  ┌──────────────────────────────────────┐ │ 1 schema     ✓/✗   │
│ ▸ KW-0241    │  │ verdict strip (see §4)               │ │ 2 chain      ✓/✗   │
│   verified   │  └──────────────────────────────────────┘ │ 3 merkle     ✓/✗   │
│   Codex      │  META: source·org·policy·created          │ 4 inclusion  ✓/✗   │
│ ▸ tape row   │  EVENTS  (TimelineView, mono)             │ 5 signature  ✓/✗   │
│   recorded   │  [event rows: time · tag · text]          │ 6 signer     ✓/✗   │
│              │  POLICY   allowed_tools/repos (DataTable) │                   │
│  + Import    │  HASHES   chain head · merkle root (mono) │ ACTIONS           │
│   bundle     │                                          │ Export evidence   │
└──────────────┴──────────────────────────────────────────┴───────────────────┘
```

- **Left rail** — record list (DataTable/list rows): `bundle_id | source.kind | verdict badge | org`. Tape rows render with a `platform tape` chip so they're distinguishable from bundles. "Import bundle" action at rail bottom (file → POST `/v1/evidence/verify`).
- **Center** — selected record: verdict strip → META fields → EVENTS timeline → POLICY → HASHES (all mono). A tape record shows the same skeleton with `verdict strip` replaced by `platform tape · merkle root <hash>` — different chrome, same grammar.
- **Right rail** — the verdict ladder: the six `verify_bundle` steps as numbered rows, each `VerdictBadge`. Below: actions — `Export evidence`, `Inspect events`, `Copy merkle root`.

## 3. Verdict ladder rules (founder #6 — non-negotiable)

1. Steps render as *distinct rows* — a failed step shows its finding string verbatim (`signer_key_mismatch: bundle signer is not the pinned key`), never paraphrased.
2. Steps are **ordered**; a later step can't look clean when an earlier failed — failed step = `--red-*`, steps after a failure = `not evaluated` (hollow).
3. `signature-valid` alone is never styled as "verified" — the aggregate verdict requires the full ladder.
4. Missing evidence renders hollow (`VerdictBadge missing`): an unsigned tape row, a bundle with `signature: ""`, or a record with no bundle = **recorded**, not **verified**.
5. `untrusted_org_id` finding → dedicated `signer trust: unknown org` row — distinct from `signer_key_mismatch`.

## 4. Verdict strip (center top)

- `PASSED` (accent+ok): full ladder green incl. signer pin.
- `FAILED` (danger): any finding — strip shows first finding.
- `RECORDED` (muted): unsigned/no bundle — never uses ok tones.
- `UNVERIFIED` (attn-ochre): bundle present, verify surface unreachable → `disconnected` state, not a verdict guess.
- `RESTRICTED` (attn-ochre): principal lacks `view_audit_logs`.

## 5. States (StateKit coverage — founder #5)

| State | Trigger | Rendering |
|---|---|---|
| loading | verify/list in flight | skeleton ladder rows + tape rows |
| empty | no records | honest empty: "No evidence yet — bundles appear after a governed run or import" + Import CTA |
| failed | `/v1/audit/*` or verify 5xx | `role="alert"` + retry; partial data stays visible |
| restricted | 403 on audit endpoints | required permission named |
| disconnected | verify serve unreachable | banner + last-known verdicts dimmed, never re-labeled |
| recovering | retry after disconnect | `--deliberate` transition; rows re-verify in place |

## 6. Interactions (all real contracts)

- Select record → ladder + events populate (bundle events are in-band; tape events via existing record endpoints).
- `Inspect events` → Drawer with CodeBlock of raw event JSON.
- `Export evidence` → downloads the bundle JSON (or calls `/v1/audit/export/bundle` for tape) — hidden for roles without `export_datasets`.
- `Copy merkle root` / `Copy bundle` — clipboard with confirmation.
- Tamper demo path (tests + docs): edit one event byte → chain step fails at ladder row 2 — this is the flagship's proof-of-honesty.

## 7. Acceptance tests (T3 gate)

- [ ] Genuine CLI-produced signed bundle verifies and renders full-green ladder
- [ ] Tampered bundle (1-byte event edit) fails at chain row with real finding text
- [ ] Re-signed-with-wrong-key bundle fails at signer row — not signature row
- [ ] Unsigned tape row renders `RECORDED`, never `PASSED`
- [ ] Verify-surface-down renders `disconnected`, preserves last verdicts
- [ ] Auditor role sees everything, engineer sees no Export, restricted shows permission name
- [ ] All six StateKit kinds exercised in `p4-evidence` tests + live screenshot
