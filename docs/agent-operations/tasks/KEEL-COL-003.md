# KEEL-COL-003 — Session Share Model & Scoped Observer Channel

- **TASK ID**: KEEL-COL-003
- **CATEGORY**: COLLABORATION / SECURITY / API
- **STATUS**: READY_FOR_REVIEW
- **OWNER**: Devin
- **IMPLEMENTED**: 2026-12-01 (branch `feat/col-003-session-share`, stacked on `feat/col-002-session-persistence`)
- **PARENT**: KEEL-COL-001 (multiplayer scoping, slice 2)

## 1. Objective

Let a session owner mint a revocable, expiring, read-only share token that lets
an external observer watch exactly one agent session's live event stream —
without ever gaining step/approve/resume capability and without leaking other
tasks' events.

## 2. Design (as built)

- `core/orchestration/session_shares.py` — `SessionShare` records at
  `.keelway/shares/<share_id>.json` (atomic tmp+rename, same pattern as session
  snapshots). Fields: `share_id, task_id, space_id?, scope, label?, token_hash,
  created_by, created_at, expires_at, revoked_at`. Raw token
  (`ks_` + `secrets.token_urlsafe(32)`) returned once, only `hash_token` (SHA-256)
  persisted. `expires_at` mandatory (default 24h, max 30d). `scope` accepts only
  `observer`; `intervener` is reserved for KEEL-COL-004 and rejected.
- `core/api/routes.py`:
  - `POST /v1/agent/sessions/{task_id}/share` (`EXECUTE_AGENT`) — 404 unless the
    session is live or persisted; optional `space_id` validated against
    `kspaces_manager`; returns share view + raw token + `observe_url` once.
  - `GET /v1/agent/sessions/{task_id}/shares` — audit listing; `token_hash`
    never exposed (`share_public_view`).
  - `DELETE /v1/agent/sessions/{task_id}/shares/{share_id}` — immediate revoke.
  - `GET /v1/agent/observe/{task_id}` — SSE. `?share=ks_...` resolves the share:
    wrong-task → 403, expired/revoked → 403 (audited as `session_observe_denied`
    under a `share:<id>` AUDITOR principal). Falls back to normal API-token auth
    when no share token resolves. Frames: `handshake` (scope/via labels),
    baseline `agent_loop_updated` (live state, or persisted snapshot marked
    `live:false, persisted:true` after restart), then only
    `agent_loop_updated` events for that `task_id`, each tagged `via`.
    Share validity is re-checked every loop tick — revocation closes the stream
    with a `session_share_revoked` frame within ~0.5s. Connect/disconnect audited.
- Honest labeling invariant: every observed frame carries `via:
  session_share:<id>` or `via: api`; persisted baselines carry
  `persisted: true`.

## 3. Security properties

- Fail-closed: unknown/expired/revoked/mismatched-task tokens all denied;
  share principals are `Role.AUDITOR` (read-only) and can never reach
  step/approve/resume/cancel endpoints.
- Token at rest is a hash; listing endpoints strip it; audit records actor as
  `share:<share_id>`.
- P-10 untouched: observers are spectators only — approval still requires a
  full principal with `APPROVE_AGENT_STEPS`.
- Local-first: zero egress; works with no remote channels configured.

## 4. Verification evidence

- `tests/test_session_shares.py` — 9/9 pass: lifecycle (create/list/revoke,
  raw token never on disk, hash only), 404 unknown session, 400 bad scope/space,
  KSpace binding, forged-expiry 403, scoped SSE filtering (foreign task events
  never surface), wrong-task share 403, mid-stream revoke closes with
  `session_share_revoked`, persisted-session baseline after simulated restart.
- Regression: `test_agent_session_persistence.py` 10/10,
  `test_agent_manifest_api.py` + `test_approval_relay.py` 29/29,
  `test_studio_realtime_events.py` + `test_kspaces_conflict.py` 16/16.

## 5. Known limitations / next slices

- `intervener` scope intentionally unimplemented — KEEL-COL-004 adds durable
  remote approvals + handoff on top of this share model.
- Share records are single-node JSON; multi-machine share sync is COL-006
  (deferred). Concurrent creation relies on atomic rename per file; a shares
  index is not maintained (listing scans the directory).
- Observer sees state frames only; tape-level replay for observers is a
  possible COL-004+ enhancement.
