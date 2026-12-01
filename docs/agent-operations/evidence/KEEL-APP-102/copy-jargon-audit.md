# KEEL-APP-102 — Per-View Copy & Jargon Audit

Scope: user-facing strings across the 12 dev-app views plus shell chrome
(`components/screens/*`, `components/platform/*`, `components/shell/*`).
Classification buckets:

- **internal-id leak** — raw hash/digest/nonce/prompt-version/tool-id rendered
  where a product-vocabulary label belongs.
- **engineering jargon** — implementation vocabulary (GCM, nonce byte counts,
  snake_case tool ids) an operator should not have to parse.
- **product vocabulary** — named Keelway systems and domain terms that are the
  product's own language (P-10, air-gap, flight recorder, KFlow, BYOM,
  Seatbelt, Merkle, AgentSpec v1, keelway.agent/v1).
- **diagnostics-class** — engineer-facing surfaces exempt from product-copy
  rules.

Method: targeted scans for `digest|nonce|prompt:|promptVersion|sha256|seq|step_`
plus snake_case identifier rendering across all view files, then per-hit
classification against the surface it renders on.

## Findings & dispositions

| # | Surface | Location | String | Class | Disposition |
|---|---------|----------|--------|-------|-------------|
| 1 | Agents workspace — supervise dry-run | `AgentsWorkspaceView.tsx` step-2 detail | `Generated deterministic plan on <model> (prompt:p-14)` | internal-id leak | **Fixed** — parenthetical removed; prompt version remains visible on the agent profile and audit ledger |
| 2 | Agents workspace — scaffold status | `AgentsWorkspaceView.tsx` scaffoldOutcome line | `Registered in workspace registry — digest <hex12>` | internal-id leak | **Fixed** — digest segment removed; registration, test-harness, and target-dir signals retained |
| 3 | Agent profile — StatCard | `AgentProfilePanel.tsx` Prompt version | value `prompt:p-14` (label already "Prompt version") | internal-id leak (redundant prefix) | **Fixed** — value renders bare `promptVersion` |
| 4 | Agent profile — Registry StatCard | `AgentProfilePanel.tsx` delta | `digest <hex12>` | engineering jargon on detail surface | **Fixed (relabel)** — delta now `manifest sha256:<hex12>` so the provenance value is self-describing; profile is the designated full-data surface |
| 5 | Vault & webhooks — rotation feedback | `VaultAndWebhooksPanel.tsx` vaultFeedback | `Rotated <name> to v<n> with fresh 12-byte GCM nonce.` | engineering jargon | **Fixed** — suffix dropped; rotation version retained |
| 6 | Vault & webhooks — secret form hint | `VaultAndWebhooksPanel.tsx` | `12-byte random nonce · masked **** preview only` | engineering jargon | **Fixed** — now `Encrypted at rest · masked **** preview only` |
| 7 | P-10 approval card | `P10ApprovalCard.tsx` scope + header | `promptVersion`, `modelId@modelVersion` | product vocabulary (governance provenance) | **Retained** — the approval decision is explicitly bound to model/prompt version drift; hiding it would weaken the gate |
| 8 | Record audit ledger / entry inspector | `RecordAuditLedger.tsx`, `RecordEntryInspector.tsx` | `promptVersion`, `digest`, receipt hashes | product vocabulary (audit surface) | **Retained** — the ledger exists to expose provenance; muting it would defeat the surface |
| 9 | Agent card collapsed line | `AgentsWorkspaceView.tsx` builder-only line | `stage · prompt:p-14 · tool_id, …` | internal-id leak, already demoted | **Retained (demoted)** — APP-101 made this builder-mode-only, muted, truncated; satisfies "removed or demoted" |
| 10 | Agent profile — permission envelope | `AgentProfilePanel.tsx` tool chips | snake_case tool ids (`read_issues`, `exec_sandbox`) | engineering jargon on detail surface | **Retained** — profile panel is the designated inspect surface; tool ids are the contract being approved |
| 11 | Specialist provenance panels | `McpLockfileAndBenchPanel`, `ShadowCacheAndDistillationPanel`, `FormalSafetyAndEdgeMeshPanel`, `CycloneDxSbomPanel`, `AgentCoharnessAndCiGatePanel` | `sha256:<prefix>` digest cells | engineering jargon on specialist surfaces | **Retained** — SBOM/lockfile/formal-verification panels are engineer-facing by design; digests are the data |
| 12 | Platform data / stage strings | `platformData.ts` | stage labels with ordinals, tool names | product vocabulary | **Retained** — already human-readable with ordinals (APP-101 verified) |
| 13 | Diagnostics surface | `lib/diagnostics.ts`, `ViewErrorBoundary.tsx`, `useUnifiedPlatformState.tsx` diagnostics calls | internal failure payloads (`kbrain_conflict`, etc.) | diagnostics-class | **Exempt** — engineer-facing by contract |
| 14 | Automation & ops panels | `AutomationAndOpsViews.tsx` nonce usage | React key / drawer bookkeeping, not rendered copy | n/a | **No change** — nonce never reaches the DOM as copy |
| 15 | Files workspace | `FilesWorkspace.tsx` nonce usage | internal bookkeeping | n/a | **No change** |
| 16 | Entity ids in lists | `PmAndProductViews`, `NoCodeBuilderView`, `McpInspectorPanel`, `BidirectionalKflowStudioPanel`, `GoldenEvalScorecardPanel` | `ISS-n`, `wf.*`, `srv.id` (muted, only when ≠ name) | product vocabulary (domain keys) | **Retained** — issue keys and entity ids are domain identifiers, comparable to Linear's `LIN-123`; rendered muted/mono per convention |
| 17 | Supervise step labels | `AgentsWorkspaceView.tsx` dry-run steps | `1. Inspect AST/Context [PASSED]`, `Seatbelt root`, `SHA-256 Record receipt` | product vocabulary | **Retained** — step labels are human-readable; Seatbelt/SHA-256 are Keelway's named security mechanisms |

## Net change

Six copy edits, all demotions or self-describing relabels — no data removed from
the DOM contract beyond the two inline id fragments (scaffold digest, supervise
prompt parenthetical) whose canonical homes are the profile panel and audit
ledger.
