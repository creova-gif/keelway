# P4 — Action → Endpoint Contract Map

> T2 companion deliverable · 2026-12-22 · Required by the P4 engineering prompt ("Follow each UI action to backing API/auth/contract; classify broken, mock, duplicate, incomplete, working"). Verified against `core/api/routes.py` @ `feat/p4-console-t0-t1` and `dev-app/src/lib/*`.
>
> Classifications: **working** = real server contract, authz enforced, persists; **partial** = real endpoint but a UI path bypasses it or the contract is weaker than the UI implies; **local** = client-side only, must be labeled or re-wired; **absent** = no backing contract.

## 1. Cross-cutting findings (read first)

### F-1 · Three distinct "evidence" artifacts — never conflate
| Artifact | Endpoint | Crypto level | Console verdict it can support |
|---|---|---|---|
| `keelway-evidence/v0` signed bundle | `pkgs/keelway-evidence/serve.py` → `POST /v1/evidence/verify` | ed25519 signature + chain + merkle + inclusion + **signer pinning** | Full ladder incl. `signature-valid` + `signer-trusted` |
| Runtime audit chain bundle | `POST /v1/audit/export/bundle` → `{total_events, genesis_hash, tip_hash, merkle_root, chain_valid}` | hash chain + merkle root; **unsigned** | `integrity-verified` at best; signature/signer rows = `missing` |
| EvidenceRoom capsule | `GET /v1/evidence/summary` · `POST /v1/evidence/generate` · `POST /v1/evidence/verify` | sealed sha256 of metrics package, self-issued | `integrity` only — it is a benchmark/airgap/SBOM summary, not execution evidence |

### F-2 · Route-name collision: `/v1/evidence/verify`
Two different endpoints share this path:
- **Runtime** (`core/api/routes.py:3527`): accepts `{package}` (EvidenceRoom capsule) → `{is_valid, status, details}`.
- **keelway-evidence serve** (`pkgs/keelway-evidence`): accepts `{bundle}` (v0 schema) → `{ok, findings[], schema_version, org_id, bundle_id, merkle_root, event_count}`.

The console MUST NOT call the runtime path expecting bundle verification. **T3 resolution (implemented)**: a new thin adapter route `POST /v1/console/evidence/verify` (+ `GET /v1/console/evidence/status`) in `core/api/console_evidence_routes.py` calls `keelway_evidence.verify_bundle` verbatim with org keys pinned from `KEELWAY_EVIDENCE_KEYS_DIR` — no JS verification, no second engine, no CORS dependence on the standalone serve. The runtime `/v1/evidence/verify` capsule endpoint stays untouched and is never surfaced in the console. The name-collision class of bug is documented here; an ADR is still warranted if the standalone serve is ever co-hosted on the runtime origin.

### F-3 · Approvals: actionable path is real, queue path is local
- `POST /v1/agent/approve/{task_id}` — real authz (`require(Permission.APPROVE_AGENT_STEPS)`), fail-closed on missing boolean `approved`, audit-recorded via `record_audit`, PHONE role barred from `remember` (standing rules), `quorum-approve` gated by `APPROVE_TIER3`. Called from `TasksWorkspace` via `approveAgentStep` (`lib/agentLoopApi.ts:199`).
- **404 on non-live tasks** — approval only resolves for `_active_agent_loops`; imported/persisted items are structurally read-only (matches founder decision #3 by construction).
- **T6 (done)**: `TasksWorkspace.handleProposalDecision` posts live decisions through `approveAgentStep` with `{approved, remember?, arguments?, reason?}`. Reviewer edits (edit-then-approve) now reach the runtime: `approve_pending` re-runs manifest + policy deny gates on the overridden args and *restores the pending* on refusal (`arguments_rejected`); quorum-gated calls refuse edits. Deny `reason` records verbatim on `approval_denied`. Server refusals throw → card `submitError`, gate stays pending — no fabricated receipt. `recordSeq` is optional; live receipts render "recorded — see tape" instead of a guessed seq. Non-live (imported/persisted) proposals stay local display artifacts — never decision records (unchanged by design).

## 2. Overview destination
| UI action | Backing endpoint | Authz | Class |
|---|---|---|---|
| Attention items / gates / fleet cards | `GET /v1/agent/runs`, `GET /v1/platform/overview`, `GET /v1/airgap/audit` | `current_principal` | working (fallbacks labeled `example` via `platformHydration`) |
| New task → composer | `POST /v1/agent/run` | `EXECUTE_AGENT` | working — draft first, task only exists on submit (12.13) |
| Pending-approval count chip | `GET /v1/approval-rules` + live run states | `current_principal` | working |
| Posture chip (T2) | `GET /v1/airgap/audit` → `EgressTelemetryState.mode` | `current_principal` | working — `unmeasured`/`unknown_probe_failed` ⇒ chip hidden |

## 3. Runs destination
| UI action | Backing endpoint | Authz | Class |
|---|---|---|---|
| Session rail rows | `GET /v1/agent/runs` (live ∪ persisted, COL-002) | `current_principal` | working |
| Tape / stream | `GET /v1/flight/tape/{task_id}`, `GET /v1/events/stream` (SSE) | `current_principal` | working |
| Approve / deny gate | `POST /v1/agent/approve/{task_id}` | `APPROVE_AGENT_STEPS` | working — server-enforced |
| Quorum approve | `POST /v1/agent/quorum-approve/{task_id}` | `APPROVE_TIER3` | working |
| Cancel run | `POST /v1/agent/cancel/{task_id}` | `EXECUTE_AGENT` | working |
| Resume persisted run | `POST /v1/agent/resume/{task_id}` | `EXECUTE_AGENT` | working |
| Files rail | `GET /v1/files/tree`, `GET /v1/files/content`, `POST /v1/files/save` | `current_principal` | working |
| Diff review | `GET /v1/git/diff`, `GET /v1/studio/diff` | `current_principal` | working |
| Terminal | `POST /v1/terminal/exec` | `EXECUTE_AGENT` | working (sandboxed per §6 invariants) |
| Git commit / PR proposal | `POST /v1/git/commit`, `POST /v1/git/proposal`, `POST /v1/git/pr/proposal` | `EXECUTE_AGENT` | working |

## 4. Approvals destination
| UI action | Backing endpoint | Authz | Class |
|---|---|---|---|
| Pending queue | live run states via `GET /v1/agent/runs` + `GET /v1/agent/status/{id}` | `current_principal` | working |
| Decide live gate | `POST /v1/agent/approve/{task_id}` | `APPROVE_AGENT_STEPS` | working — live decisions post `{approved, remember?, arguments?, reason?}`; reviewer-edited args re-check fail-closed server-side (T6) |
| Standing rules list/create/delete/reconfirm | `GET/POST/DELETE /v1/approval-rules{,/{id},/{id}/reconfirm}` | `current_principal` / `APPROVE_TIER3` | working |
| Imported/persisted approval evidence | — | — | absent-by-design → render read-only, never actionable |

## 5. Evidence destination
| UI action | Backing endpoint | Authz | Class |
|---|---|---|---|
| Ledger rows | `GET /v1/audit?limit=` | `VIEW_AUDIT_LOGS` (viewer+ readable) | working |
| Merkle root card | `GET /v1/audit/merkle/root` | `current_principal` | working |
| Inclusion proof | `GET /v1/audit/merkle/proof/{seq}` | `current_principal` | working |
| Proof verify | `POST /v1/audit/merkle/verify` `{leaf_hash, proof, root_hash}` | `current_principal` | working — verifies inclusion, NOT signer trust |
| Head anchor (signed tip) | `GET/POST /v1/audit/anchor` | `current_principal` | working — nearest thing to signed ledger evidence |
| Audit bundle export | `POST /v1/audit/export/bundle` | `current_principal` | working — unsigned chain+merkle summary (F-1) |
| **v0 bundle verify** | `pkgs/keelway-evidence` `POST /v1/evidence/verify` (separate service) | org-pinned keys | working — **different contract than runtime `/v1/evidence/verify` (F-2)** |
| EvidenceRoom capsule | `GET /v1/evidence/summary`, `POST /v1/evidence/generate` | `current_principal` | working — label "metrics capsule", not execution evidence |
| Flight tapes | `GET /v1/flight/tapes`, `GET /v1/flight/tape/{task_id}` | `current_principal` | working |

## 6. Environment destination
| UI action | Backing endpoint | Authz | Class |
|---|---|---|---|
| Models inventory | `GET /v1/models/local`, `/v1/models/ledger`, `/v1/models/economics` | `current_principal` | working |
| RBAC matrix | `GET /v1/rbac/matrix` → server `ROLE_PERMISSIONS` verbatim | `current_principal` | working — enforcement server-side |
| API tokens | `GET/POST/DELETE /v1/tokens` | `MANAGE_KEYS` | working — hashes never returned |
| Diagnostics | `GET /v1/doctor`, `GET /v1/system/doctor` | `current_principal` | working |
| SBOM | `GET /v1/sbom` | `current_principal` | working |
| Entitlements | `GET /v1/entitlements/status` | `current_principal` | working |
| Runners | `GET /v1/runner/jobs/pending`, `/v1/runner/environment/status` | `current_principal` | working |
| Governance keys | `/v1/governance/keys`, `/v1/governance/keys/verify`, `/v1/governance/persistence` | `MANAGE_KEYS` | working |
| Workspaces | `GET/POST /v1/workspaces`, `/v1/platform/workspaces` | `current_principal` | working |
| Air-gap toggle | `POST /v1/studio/airgap` | (verify role) | working — `air_gapped_verified` posture source |
| Agents registry | `GET /v1/agents/registry`, `POST .../toggle` | `current_principal` | working |

## 7. Settings sub-sections (fold into Environment in T7)
permissions (`/v1/approval-rules`), models (`/v1/models/*`), governance (`/v1/governance/*`, `/v1/rbac/matrix`), network (`/v1/airgap/audit`, `/v1/studio/airgap`), health (`/v1/doctor`), updates/appearance/keyboard/billing/general/danger — mixed local + server; classify per-field in T7.

## 8. Explicit non-goals confirmed
- No KFlow sub-tab in Runs (`/v1/kflow/*` endpoints exist but are frozen surfaces only).
- No standalone Chat destination (`/v1/chat/*` remains for the in-Runs composer).
- No new verification engine in JS — the console calls `pkgs/keelway-evidence` for bundle verdicts; runtime endpoints are consumed as data only.
