# KEEL-COL-004 — Durable Collaborative Intervention (Remote Approvals + Handoff)

- **TASK ID**: KEEL-COL-004
- **CATEGORY**: COLLABORATION / SECURITY / API
- **STATUS**: READY_FOR_REVIEW
- **OWNER**: Devin
- **IMPLEMENTED**: 2026-12-01 (branch `feat/col-004-durable-approvals`, stacked on `feat/col-003-session-share`)
- **PARENT**: KEEL-COL-001 (multiplayer scoping, slice 3)

## 1. Objective

Make remote (Telegram/WhatsApp) approval nonces durable across restarts, bind
them to KSpace membership roles instead of only the flat channel allowlist, and
let a space owner/manager hand pending-approval stewardship to another member —
all fail-closed, all audited, air-gap invariant preserved.

## 2. Design (as built)

### Durable nonce store — `core/api/approval_relay.py`

- `_pending` (nonce_hash → record) is now write-through persisted to
  `.keelway/approvals/pending.json` (legacy-aware `.kora/` fallback), atomic
  tmp+rename, same pattern as session snapshots/shares.
- Records carry `{task_id, fingerprint, space_id?, approver_identity?,
  created_at, expires_at}`; only the SHA-256 nonce hash is ever on disk —
  nonces are capabilities.
- `NONCE_TTL_SECONDS` = 7 days; `MAX_PENDING` = 256 eviction unchanged.
- `_load_pending()` runs at construction (and is re-callable to simulate
  restart); expired records claim as absent; persistence failure never blocks
  the in-memory path (warn-logged).
- New `peek(nonce)` reads a record without consuming it — authorization
  denials must not burn the one-time nonce, or a viewer's stray tap would
  lock out the legitimate steward.
- `forget_task(task_id)` invalidates all outstanding nonces for a task and
  persists; called on handoff and when a decision lands elsewhere.

### Space-role approver resolution — `core/api/messaging_routes.py`

- `apply_remote_decision` now peeks → validates pending fingerprint → resolves
  space binding → authorizes → claims (one-time) → re-verifies fingerprint →
  `agent.approve_pending` → `_publish_agent`.
- Space-bound nonces (`space_id` set): actor resolves to a KSpace member via
  `_actor_member_ids` (`telegram:42` → `42`, `whatsapp:+2547…` → stripped id).
  - Non-member → denied ("not a member of this Keelway space"), nonce kept.
  - `viewer` → denied, nonce kept.
  - `contributor`/`agent_manager`/`owner` → allowed for normal steps;
    `requires_quorum` pendings restrict to `agent_manager`/`owner`.
  - `approver_identity` (handoff binding): only the named member may decide;
    others get "handed to another member", nonce kept.
- Unbound nonces (no space share active at notify time) keep prior behavior:
  flat `telegram_approver_ids`/WhatsApp allowlist enforced upstream in the
  poller/webhook.
- `notify_if_paused` binds `space_id` automatically when the session has a
  valid `SessionShare` carrying one — no extra client step.

### Handoff — `core/api/routes.py`

- `POST /v1/agent/sessions/{task_id}/handoff` (`EXECUTE_AGENT`):
  `{space_id, to_member}`. 404 no live session · 409 no pending approval ·
  409 quorum pending (uses quorum endpoints) · 400 unknown space/member ·
  403 caller not space owner/agent_manager (local `Role.OWNER` principal
  exempt) · 403 viewer target.
- On success: `relay.forget_task(task_id)` kills outstanding nonces, then a
  fresh nonce is issued bound to `{space_id, approver_identity: to_member}` —
  sent over configured channels, or persisted for later delivery when
  air-gapped/no channels (`RelayBlocked` path calls `_new_nonce` directly).
- Audited as `session_handoff` (success and denial).

## 3. Security properties

- Fail-closed everywhere: expired/unknown/replayed/wrong-task nonces denied;
  tampered pending calls fail the fingerprint check; raced decisions re-verify
  after claim.
- Authorization denials (non-member, viewer, wrong steward) do NOT consume the
  nonce — only successful-or-raced authorized decisions do.
- Air-gap preserved: `poll_telegram_once`/`_decide` still refuse remote answers
  when `gateway.air_gap.enabled`; persisted nonces survive but cannot be
  claimed through the channel while air-gapped (verified by test).
- P-10 untouched: remote decisions still go through `approve_pending`, which
  enforces the manifest's approval policy; quorum pendings unchanged.
- Local-first: zero new egress; all state is local JSON under `.keelway/`.

## 4. Verification evidence

- `tests/test_durable_approvals.py` — 7/7 pass:
  - nonce survives simulated restart (disk reload → claim works, one-time),
    hash-only at rest (raw nonce absent from `pending.json`);
  - expired nonce claims as absent after reload;
  - `notify_if_paused` binds `space_id` via active session share;
  - space-bound nonce: non-member denied, viewer denied (nonce NOT burned),
    contributor approves and `write_file` executes;
  - handoff: viewer target 403, unknown member/space 400, success re-issues
    bound nonce — old nonce dead, non-steward denied without burn, steward
    approves;
  - handoff requires live session + pending approval (404/409);
  - air-gap: remote answers refused, persisted nonce still claimable only via
    direct claim (channel path stays shut).
- Regression: `test_approval_relay.py` + `test_messaging.py` +
  `test_session_shares.py` + `test_agent_session_persistence.py` +
  `test_approvals.py` + `test_approval_rules.py` = 66/66 green;
  `test_agent_loop.py` + `test_agent_loop_policy_quorum.py` = 8/8 green.

## 5. Known limitations / next slices

- Space binding is opportunistic: it attaches when a `SessionShare` with
  `space_id` exists at notify time. Sessions without a space share keep the
  flat allowlist — deliberate (local-first, no forced space requirement).
- Channel allowlist still gates *who can press buttons at all*; space
  membership then gates *which sessions they may decide*. A space member whose
  channel id isn't in `telegram_approver_ids` still can't reach the decision
  path — documented behavior, not a bypass.
- `intervener` share scope remains unimplemented; COL-004 intervention rides
  the existing relay + handoff rather than a new share scope.
- Share/nonce stores are single-node JSON; multi-machine sync is COL-006
  (deferred).
- Next slice: **KEEL-COL-005** — `SpaceTask.agent_task_id` + space-scoped run
  linkage/delegation.
