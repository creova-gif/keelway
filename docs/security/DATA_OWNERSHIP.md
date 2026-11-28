# Data Ownership Inventory

> Every data category: where it's collected, stored, processed, sent,
> retained, encrypted, exported, deleted. Flow view:
> `docs/architecture/DATA_FLOW_ARCHITECTURE.md`.

| Data | Collected | Stored | Processed | External recipients | Retention | Encrypted | Export | Deletion |
|---|---|---|---|---|---|---|---|---|
| Source code | local | user FS | local runtime | none (provider sends = per-capability, user-chosen) | user's | user's FS | inherent | user |
| Repo metadata | local | SQLite + tape | local | none | tape = append-only | at-rest per FS | tape export | tape is append-only; purge = delete store |
| User prompts | local | tape | local + configured inference | configured provider only | tape | — | tape export | with store |
| Agent outputs | local | tape/SQLite | local | same as prompts | tape | — | tape export | with store |
| Execution logs | local | tape/SQLite | local | none | tape | hash-chained | yes | with store |
| Model requests | local | tape (redacted) | provider endpoint | chosen provider | tape | — | tape export | with store |
| Embeddings / local memory | local | SQLite | local | none | user's | — | `memory` export | `memory` ops |
| Provider credentials | user | OS secure store (target) / config | local adapters | vendor only | user's | OS vault | n/a | user deletes |
| Integration creds | user | same | local | vendor only | user's | — | n/a | user |
| Analytics/telemetry | opt-in | local buffer | local | configured endpoint only | short | TLS | n/a | opt-out wipes queue |
| Account info (future) | cloud | Keelway DB | cloud | billing processor | account life | TLS+at-rest | export bundle | account delete |
| Billing records (future) | cloud | processor | processor | processor | legal | processor | yes | per law |

## Consent & disclosure

- Telemetry is opt-in and its destination is visible in config.
- Any Mode B/C collection ships with a data-processing disclosure naming
  recipient, purpose, and retention.
- "Complete privacy" is never claimed: BYOM means the user's provider
  processes prompts under the user's own vendor terms.
