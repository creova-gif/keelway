# KEEL-COL-002 — Agent Session Persistence & Resume

- **TASK ID**: KEEL-COL-002
- **CATEGORY**: COLLABORATION / RELIABILITY / API
- **STATUS**: READY_FOR_REVIEW
- **OWNER**: Devin
- **IMPLEMENTED**: 2026-12-01 (branch `feat/col-002-session-persistence`)
- **PARENT**: KEEL-COL-001 (multiplayer scoping, slice 1 — foundation)
- **CLOSES**: KEEL-REL-073 verified gap — agent loop state is in-memory only; restart loses paused/running tasks

## 1. Objective

Make agent execution state recoverable: persist declarative loop state on every
publish, serve persisted state for ended/interrupted runs, and support explicit
resume so a paused-for-approval or mid-plan task survives a `keelway dev`
restart. Flight recorder tapes remain the cryptographic source of truth for
events; the session file is the resumable snapshot.

## 2. Current state (verified)

- `_active_agent_loops: Dict[str, AutonomousAgentLoop]` — `core/api/routes.py:1635`
- `_publish_agent` saves flight tape + broadcasts `agent_loop_updated` — `routes.py:1638`
- `get_state()` returns task_id/goal/status/policy/plan/pending_approval/events_count/recent_events/manifest — `core/orchestration/agent_loop.py:670`
- Endpoints keyed off `_active_agent_loops` only: status (1800), step (1808), approve (1854), cancel (1895), quorum-approve (1911); runs list (1783)
- Loop constructor takes non-serializable runtime deps: `workspace_fs`, `policy_engine`, `quorum_service`, `command_runner`, `guard`, `flight_recorder`, `semantic_index` — `agent_loop.py:70–110`
- Manifest re-hydration exists: `loop_from_manifest(manifest, task_id, fs, record_flight, ApprovalRuleStore)` — `core/agents/guard.py`; `manifest_ref` resolved via `core/agents/registry.py` in `run_agent_task` (routes.py:1695–1704)
- `initialize_plan(goal, steps)` rebuilds plan — `agent_loop.py:319`

## 3. Design

### 3.1 Session snapshot

Path: `<workspace>/.keelway/sessions/<task_id>.json` (workspace-scoped like tapes
and approval rules; `FLIGHT_RECORDINGS_DIR` precedent at routes.py:1056).

Written atomically (tmp + rename) inside `_publish_agent` after tape save.
Contents — declarative state only, never runtime objects:

```json
{
  "version": 1,
  "task_id": "...",
  "goal": "...",
  "status": "paused_for_approval|running|completed|...",
  "policy": "confirm_mutation",
  "plan": [{"id","description","status","observation"}],
  "pending_approval": {...} | null,
  "pending_approval_fingerprint": "sha256..." | null,
  "actor_id": "...",
  "model_id": null, "prompt_version": null,
  "environment": "internal",
  "manifest": {"manifest_json": {...}, "manifest_ref": "...", "digest": "...", "signed": true} | null,
  "created_at": "...", "updated_at": "...",
  "ended": false
}
```

`pending_approval_fingerprint` reuses `approval_relay.fingerprint()` semantics
(canonical JSON sha256) so resume can prove the restored pending call is the
same one the tape recorded.

### 3.2 Read path

- `GET /v1/agent/runs`: union of live loops (as today) + session files not in
  `_active_agent_loops`, newest first, each with `live: bool`, `resumable: bool`,
  `ended: bool`. No behavior change for live runs.
- `GET /v1/agent/status/{task_id}`: live loop → `get_state()` (unchanged);
  else session file → return snapshot `state` shape plus `"persisted": true`,
  `"resumable": ...`, `"ended": ...`. 404 only when neither exists.

### 3.3 Resume

`POST /v1/agent/resume/{task_id}` — `Permission.EXECUTE_AGENT`.

1. Reject if `task_id in _active_agent_loops` (409, already live).
2. Load session file; reject if `ended` or status terminal (completed/failed/
   cancelled/denied) → 409 with reason; client should start a new run.
3. Rebuild:
   - **Manifest-backed** (`manifest.manifest_json` or resolvable `manifest_ref`):
     re-validate + re-check signature via `_checked_manifest` (same fail-closed
     path as run), `loop_from_manifest` in `asyncio.to_thread`, restore
     `guard.signed`.
   - **Non-manifest**: construct `AutonomousAgentLoop` with persisted
     policy/environment/actor/model/prompt + `ApprovalRuleStore`,
     `verified_command_runner`, optional policy/quorum engines reconstructed
     from persisted `environment`/`governed` flags (same logic as
     `run_agent_task` lines 1734–1746).
4. Restore `goal`, `plan` (statuses/observations), `status`:
   - `paused_for_approval`: re-attach `pending_approval` **only if**
     `fingerprint(pending) == pending_approval_fingerprint` AND tape head's
     last pending event matches; else mark step failed → status `failed`
     with observation "pending approval lost across restart".
   - `running`/`planning`: resume as `paused` state requiring explicit
     `/v1/agent/step` (the loop is step-driven; there is no autonomous
     continuation — honest semantics, no fabricated progress).
5. Rebind `flight_recorder` to existing tape (`FlightRecorder(task_id)` loads
   prior tape if present — verify append behavior) so events continue the
   sha256 chain.
6. Register in `_active_agent_loops`, `_publish_agent`, audit
   `agent_task_resume`, return state.

`approve`/`step`/`cancel`/`quorum-approve` unchanged — they now also work on
resumed loops because resume re-registers in `_active_agent_loops`.

### 3.4 Lifecycle marking

- Terminal statuses (`completed`, `failed`, `cancelled`, `denied`) write
  `ended: true` in `_publish_agent` (status already flows through `get_state`).
- Session files are workspace-local data, not secrets: verify no token/key
  material enters the snapshot (audit fields: actor_id is a principal actor
  string already used in tapes).

## 4. Acceptance criteria

- [ ] Run agent → step to `paused_for_approval` → restart server →
      `GET /v1/agent/runs` lists the task (`live:false, resumable:true`) →
      `POST /v1/agent/resume/{id}` → `POST /v1/agent/approve/{id}` with
      `approved:true` → step executes. Verified on live verify-keelway stack.
- [ ] Non-manifest and manifest-backed (`manifest_ref`) runs both resume.
- [ ] Resume of a run whose pending_approval fingerprint mismatches tape →
      fails closed (status failed, audited), never approves a different call.
- [ ] Resume of terminal/ended run → 409.
- [ ] `/v1/agent/status` for ended run returns persisted snapshot, not 404.
- [ ] Flight tape chain remains valid across resume (Merkle verify passes,
      event count grows, no chain break).
- [ ] No secrets/runtime objects in session JSON (grep test).
- [ ] Existing agent-loop tests stay green; new tests for snapshot write,
      merge-list, resume paths, fingerprint mismatch.

## 5. Affected files (expected)

- `core/api/routes.py` — session persistence in `_publish_agent`, runs/status
  merge, resume endpoint, terminal-status marking
- `core/orchestration/agent_loop.py` — possibly a `restore_state()` /
  serialization helper + `PlanStep` reconstruction (minimal; prefer routes-side)
- `core/api/messaging_routes.py` — `apply_remote_decision` lookup must also
  check resumed loops (it already reads `_active_agent_loops`, so resume
  re-registers — verify only)
- `tests/test_agent_session_persistence.py` (new)
- `docs/agent-operations/tasks/KEEL-COL-002.md`, `ACTIVE_TASKS.md`

## 6. Risks

- `FlightRecorder` append/chain semantics on existing tape must be verified
  before resume claims chain continuity.
- Concurrent resume+run race: reuse the no-await check-then-register pattern
  from `run_agent_task` (routes.py:1730).
- Session file corruption → fail closed (treat as ended, surface error).
- Do NOT auto-resume on server start — resume is explicit (user intent +
  audit). Documented deviation from "transparent recovery" for governance.


## 7. Implementation evidence (2026-12-01)

- `core/orchestration/agent_sessions.py` (new): atomic session snapshots at
  `.keelway/sessions/<task>.json`, merged listing, tape-fingerprint pending
  verification, tape-seeded `FlightRecorder` restore.
- `core/api/routes.py`: `_publish_agent` persists snapshot every publish;
  `/v1/agent/runs` merges live + persisted (`live`/`ended`/`resumable` flags);
  `/v1/agent/status` serves persisted state; `POST /v1/agent/resume/{task_id}`.
- Tests: `tests/test_agent_session_persistence.py` — 10/10 pass; adjacent agent
  suites 36/36 green.
- Live drill (real `keelway dev`, wheel-install env): run → `write_file` →
  `paused_for_approval` → SIGTERM restart → `/v1/agent/runs` shows persisted
  `live:false` → resume (`pending_restored:true`) → approve → file written.
  Tape chain intact: `plan_initialized → approval_requested → session_resumed
  → approval_granted → tool:write_file`.
- Fail-closed verified: tampered pending args → `pending_restored:false`,
  status `failed`, approve returns `no_pending_approval`; terminal run → 409;
  corrupt session → 400; live task resume → 409.
- Quorum-pending (`requires_quorum`) resumes fail closed — quorum request state
  is in-memory; documented limitation.
