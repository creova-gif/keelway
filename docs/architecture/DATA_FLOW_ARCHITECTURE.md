# Data-Flow Architecture

> Where data lives and when it moves. Detail table in
> `docs/security/DATA_OWNERSHIP.md`; this doc is the flow view.

## Local data plane [VERIFIED]

```
repo files ──┐
config ──────┤              ┌──▶ Merkle flight tape (append-only, hash-chained)
prompts ─────┼──▶ runtime ──┼──▶ SQLite WAL store (sessions, memory, tokens*)
agent output─┤   (local)    ├──▶ receipts (signed)
tool output ─┤              └──▶ dev-app / CLI / mobile (via /v1/*)
*tokens stored as SHA-256 hashes only
```

## Egress points (complete list)

| # | Flow | Trigger | Recipient | Guard |
|---|---|---|---|---|
| 1 | prompts+context → inference | frontier/BYOM call | user's chosen provider | air-gap classes refuse (403); endpoint visible in UI |
| 2 | prompts+context → agent CLI | third-party agent hook (ENG-042→051) | user's vendor account | explicit opt-in per session |
| 3 | email → intake | early-access form | private webhook | fail-closed 503, origin allowlist |
| 4 | (future) sync/remote exec/billing | Mode B/C features | Keelway cloud | account + disclosure |
| 5 | telemetry | opt-in only | configured endpoint | `telemetry.py`; off by default policy |

Everything else stays local. No background beaconing exists in the runtime.

## Sovereignty classes

- `private` / `air_gap` payloads route only to `open_weight` local providers;
  attempted cloud egress raises `AirGapViolationError` (HTTP 403) — fail-closed.
- Tenant-scoped deployments add `keelway_tenant_budgets` + tenant audit
  chain (`core/cluster/postgres_adapter.py`).

## Honesty rule

Marketing may say "runs fully offline" about Community **software**;
any statement implying *inference* is private must reference which provider
the user configured. Local execution ≠ local inference — the model config
surface always shows execution location (see
`docs/product/LOCAL_FIRST_STRATEGY.md` §1).
