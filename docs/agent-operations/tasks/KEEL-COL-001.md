# KEEL-COL-001 — Multiplayer Engineering Workstream: Scoping & Slice Plan

- **TASK ID**: KEEL-COL-001
- **CATEGORY**: COLLABORATION / MULTIPLAYER / ARCHITECTURE
- **STATUS**: SCOPED
- **OWNER**: Devin
- **DATE**: 2026-12-01
- **BRANCH**: `docs/col-multiplayer-scoping`
- **PARENT DIRECTIVE**: CREOVA master execution directive — "Multiplayer engineering" section
- **RELATED**: KEEL-REL-073 (first-run gap: in-memory agent loops), KEEL-GA-015 (KFlow/KSpaces/CRDT), KEEL-RUNTIME-012 (SSE/RBAC/vault), KEEL-ENG-051 (ACP session bridge)

## 1. Objective

Scope the master directive's multiplayer requirements against what already exists,
identify verified gaps, and decompose into independently shippable slices that
preserve local-first operation, P-10 governance, and the deterministic execution
state machine.

Directive requirements under scope:

- Shared execution sessions
- Authenticated collaboration links
- Live observers
- Collaborative intervention
- Session handoffs
- Human review
- Multi-agent task delegation
- Permission-scoped artifacts
- Recoverable execution state
- Preserve local-only modes; explicitly distinguish local vs shared resources

## 2. Existing infrastructure (verified in code)

| Capability | Where | State |
|---|---|---|
| Team workspace domain | `core/kspaces/models.py` — `KSpace`, `SpaceRole` (owner/agent_manager/contributor/viewer), `AgentServiceIdentity` (scoped tools + expiry), `SpaceTask` (branch/base-sha/review comments/merge approval), timeline events | Persisted to `.keelway/kspaces/spaces.json` via `KSpacesManager` |
| KSpace REST surface | `core/api/routes.py` ~3376–3475 — list/create space, 3-way conflict check/resolve, timeline | No member-management or session-linkage endpoints exposed |
| CRDT sync | `core/platform/kflow_crdt.py` `KSpacesCrdtEngine.apply_ops`; `core/api/platform_kflow_routes.py` `/kspaces/sync` (POST, `agents:dispatch`), `/kspaces/state` (GET, `workspace:read`) | Syncs KFlow automation state between peers |
| Live event fan-out | `core/api/routes.py` `ConnectionManager` (WebSocket broadcast + `register_sse` queues); `_publish_agent` broadcasts `agent_loop_updated` to all Studio clients; `/v1/events/stream` SSE with per-`task_id` filter and proof-stage enrichment | Token-auth'd; **no per-space/per-share scoping** — every authenticated client sees every task's events |
| Approval relay | `core/api/approval_relay.py` + `messaging_routes.py` — Telegram/WhatsApp outbound with one-time nonces fingerprinted to the exact pending tool call; remote decisions applied via `apply_remote_decision`; air-gap aware | **Nonce store is in-memory** (`_pending`, MAX_PENDING=256) — lost on restart; approver identity is a flat chat/sender allowlist, not KSpace membership |
| Quorum approvals | `AutonomousAgentLoop.submit_quorum_approval` + `TwoHumanQuorumService` (`/v1/agent/quorum-approve/{task_id}`, `approve_tier3`) | Exists per-loop; not wired to space membership |
| P2P mesh | `core/orchestration/p2p_mesh.py` `get_shared_mesh()`, routes ~1136–1218 | Present; scope of mesh payloads not audited for session state |
| Agent loop state | `core/orchestration/agent_loop.py` `AutonomousAgentLoop`; `_active_agent_loops` dict in `core/api/routes.py` | **In-memory only** — KEEL-REL-073 verified: restart → status 404, runs empty. Flight tapes persist (`.keelway/recordings/*.flight.json`, sha256-chained) but loops cannot resume |
| Manifest re-hydration | `loop_from_manifest` in `core/agents/guard.py`; `manifest_ref` resolution via agent registry in `run_agent_task` | Manifest-backed runs can be reconstructed; non-manifest runs cannot |
| Phone-role precedent | `Role.PHONE` principal — paired phone approves one step at a time, no event streams, no standing rules | Existing scoped-credential pattern to generalize for observers |

## 3. Gap analysis vs directive

| Directive item | Verdict | Gap |
|---|---|---|
| Recoverable execution state | **PARTIAL** | Tapes persist; loop state does not. Paused/running tasks unrecoverable after restart (REL-073). |
| Live observers | **PARTIAL** | SSE/WS fan-out exists but is all-or-nothing per server; no observer-scoped, revocable, space-bound read channel. |
| Collaborative intervention | **PARTIAL** | Remote approve/deny via Telegram/WhatsApp works; nonce store volatile, approver identity not tied to space roles, no delegate/handoff semantics. |
| Authenticated collaboration links | **MISSING** | No share-link/token model binding a session to a space + role + expiry. PHONE role is the closest precedent. |
| Shared execution sessions | **MISSING** | Loops are process-local; no `session ↔ space` linkage; SpaceTask has no `agent_task_id`. |
| Session handoffs | **MISSING** | Requires (a) loop serialization/resume and (b) ownership transfer of pending approvals. |
| Human review | **PARTIAL** | SpaceTask review comments + merge approval exist; not connected to agent run artifacts/diffs. |
| Multi-agent task delegation | **PARTIAL** | `AgentServiceIdentity` + KFlow DAGs exist; no path from SpaceTask → agent run → result back into task. |
| Permission-scoped artifacts | **PARTIAL** | Manifest `permissions` + tool scoping per agent exist; no artifact visibility scoping across space members. |
| Local vs shared distinction | **MISSING** | No UI/API marker distinguishing local-only runs from space-shared sessions. |

## 4. Slice plan

Ordered by dependency; each slice is independently shippable behind existing
auth (no new public surface without a task doc).

### KEEL-COL-002 — Agent session persistence & resume (foundation)
- Serialize loop state on every `_publish_agent`: `.keelway/sessions/<task_id>.json`
  (goal, plan+statuses, status, policy, pending_approval, manifest ref/digest,
  actor, model/prompt versions, environment, timestamps).
- `GET /v1/agent/runs` merges live + persisted (marked `resumable`/`ended`).
- `GET /v1/agent/status/{task_id}` serves persisted state for ended/interrupted runs.
- `POST /v1/agent/resume/{task_id}` rebuilds a loop: manifest-backed via
  `loop_from_manifest` + registry ref; non-manifest via fresh
  `AutonomousAgentLoop` seeded with persisted goal/plan, `pending_approval`
  restored only when fingerprint still matches tape head.
- Closes the KEEL-REL-073 verified gap. No new auth surface.

### KEEL-COL-003 — Session share model & scoped observer channel
- `SessionShare` records persisted under `.keelway/kspaces/` (or sessions dir):
  `{share_id, task_id, space_id, principal/role, scope: observer|intervener,
  token_hash, expires_at, revoked_at, created_by}`.
- `POST /v1/agent/sessions/{task_id}/share` (owner/operator only) → returns
  one-time share URL/token; `DELETE` revokes; list endpoint for audit.
- Observer SSE: extend `/v1/events/stream` (or `/v1/agent/observe/{task_id}`)
  accepting share token → filtered `agent_loop_updated` for that task only,
  read-only (step/approve/cancel still require full principal).
- All observer connects/disconnects + view decisions audited.

### KEEL-COL-004 — Durable collaborative intervention
- Persist `ApprovalRelay._pending` nonces (workspace JSON, hashed) so remote
  approvals survive restart; bind nonce → `{task_id, fingerprint, space_id,
  approver_identity}`.
- Approver resolution via KSpace membership (`SpaceRole`) instead of flat
  chat allowlist; `viewer` cannot approve, `contributor`+ can approve
  within manifest policy, `agent_manager`/owner for tier-3.
- Delegate/handoff: `POST /v1/agent/sessions/{task_id}/handoff` transfers
  pending_approval stewardship to another space member (audited; nonce
  fingerprint re-issued).
- Air-gap invariant preserved: remote channels stay refused when air-gapped;
  local share-token channel works without egress.

### KEEL-COL-005 — KSpace ↔ agent run linkage & delegation
- `SpaceTask.agent_task_id` + `POST /v1/kspaces/{space_id}/tasks/{task_id}/run`
  launching an agent loop in space context (manifest or default policy).
- Run lifecycle events recorded to space timeline; `approve_merge` gated on
  run completion + review comments resolved.
- Space-scoped run listing (`GET /v1/kspaces/{space_id}/runs`).

### KEEL-COL-006 — Shared-state CRDT sync for sessions (deferred)
- Extend `KSpacesCrdtEngine` ops to session/share state for multi-machine
  peers. **Deferred** until COL-002..005 prove the single-node model; revisit
  after P2P mesh payload audit.

## 5. Non-goals / invariants

- No degradation of local-first: every share/session feature must work with
  zero configured remote channels; "shared" resources are explicitly marked.
- P-10 unchanged: remote/share-token principals can never exceed the
  permission envelope of the underlying agent manifest; `approve` still
  requires explicit boolean; tier-3 still requires `approve_tier3`.
- Fail-closed auth: share tokens hashed at rest, single-use where applicable,
  expiry mandatory, revocation immediate.
- Epistemic honesty: UI must label observed/shared sessions distinctly from
  locally-owned ones; never imply multi-machine sync that doesn't exist.
- Zero new runtime dependencies unless a slice doc explicitly approves.

## 6. Verification strategy per slice

- Unit: persistence round-trip, resume reconstruction, share-token lifecycle,
  nonce durability, role→permission mapping.
- Integration (verify-keelway stack): run → pause → restart server → resume →
  approve; share → observer SSE stream → revoke → stream denied.
- Evidence: `docs/agent-operations/evidence/KEEL-COL-00X/` per slice.

## 7. Risks

- Loop serialization must not capture secrets (command_runner, policy_engine,
  quorum service are runtime objects — persist only declarative state).
- `pending_approval` restore must re-verify against tape head to avoid
  approving a stale/different call (fingerprint binding already exists).
- SSE scoping must not leak other tasks' events to share-token holders.
- KSpaces manager is single-writer JSON; concurrent share creation needs
  atomic write or SQLite move (note for COL-003 implementation).
