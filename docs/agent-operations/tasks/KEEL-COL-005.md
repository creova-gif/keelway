# KEEL-COL-005 — KSpace ↔ Agent Run Linkage & Delegation

- **TASK ID**: KEEL-COL-005
- **CATEGORY**: COLLABORATION / KSPACES / API
- **STATUS**: READY_FOR_REVIEW
- **OWNER**: Devin
- **IMPLEMENTED**: 2026-12-01 (branch `feat/col-005-space-run-linkage`, stacked on `feat/col-004-durable-approvals`)
- **PARENT**: KEEL-COL-001 (multiplayer scoping, slice 4)

## 1. Objective

Bind KSpace tasks to live agent-loop runs so a space can delegate work to an
agent, watch its lifecycle on the space timeline, and gate merge approval on
run completion plus resolved review comments.

## 2. Design (as built)

### Data model — `core/kspaces/models.py`, `manager.py`

- `SpaceTask` gains `agent_task_id` and `agent_run_status` (persisted through
  `spaces.json` load/save; `to_dict` covers them via `asdict`).
- `link_agent_run(space_id, task_id, agent_task_id, initial_status)` — binds
  the run, flips task `OPEN → IN_PROGRESS`.
- `update_agent_run_status` / `agent_run_links(agent_task_id)` — status write
  and reverse lookup used by the publish hook.
- `resolve_review_comment` — new manager method (member-or-agent resolver).
- `approve_merge` gate: **only when `agent_task_id` is set** — requires
  `agent_run_status == "completed"` and zero unresolved comments, else
  `ValueError` → HTTP 409. Unlinked tasks keep prior behavior (backward
  compatible; existing manager tests unaffected).

### Lifecycle derivation — `core/api/routes.py`

- `_agent_run_lifecycle(state)`: the loop has no `COMPLETED` status (enum
  value exists but is never assigned — step-driven API). A run is `completed`
  when every plan step is `completed`; `failed`/`cancelled` map directly;
  `awaiting_approval` preserved; everything else `running`.
- `_record_space_run_events` hooked into `_publish_agent`: on lifecycle
  *change* (deduped via `_space_run_last`) updates `agent_run_status` and
  records timeline events — `agent_run_started` (first sighting),
  `agent_approval_requested`, `agent_run_completed`, `agent_run_failed`,
  `agent_run_cancelled`. Intermediate `running` transitions update status
  silently. Failures warn-log, never break publish.
- `run_agent_task` refactored: body extracted to `_execute_agent_run(payload,
  principal)` shared by `/v1/agent/run` and the space run endpoint — identical
  manifest/policy/quorum semantics, no duplicated launch logic.

### API surface (all under `/v1/kspaces/{space_id}/…`)

| Endpoint | Role gate | Notes |
|---|---|---|
| `POST …/members` | owner/agent_manager | add member with `SpaceRole` |
| `POST …/tasks` | contributor+ | create `SpaceTask` |
| `GET …/tasks` | any member incl. viewer | list |
| `POST …/tasks/{tid}/comments` | contributor+ | review comment |
| `POST …/comments/{cid}/resolve` | contributor+ | required for merge gate |
| `POST …/tasks/{tid}/run` | contributor+ + `EXECUTE_AGENT` | launches agent loop; `agent_task_id` defaults to `{tid}-run`; 409 if already linked |
| `GET …/runs` | any member | live loops + persisted snapshots, `live:false` after restart |
| `POST …/tasks/{tid}/approve-merge` | owner/agent_manager | run-completion + comment gates for linked tasks |

Role resolution: `_space_role_value` maps the API principal to a space role;
the local owner (`Role.OWNER`, actor `local`) acts as space owner when not a
member — same exemption as the COL-004 handoff endpoint. `_effective_member_id`
attributes manager actions to `space.owner_id` for the local owner.

## 3. Security properties

- Viewers can read tasks/runs/timeline but cannot create, comment, run, or
  approve — enforced at the endpoint layer before manager calls.
- Merge approval remains owner/agent_manager only; run-linked tasks
  fail closed (409) until the run completes AND comments resolve.
- P-10 untouched: space runs go through the identical `_execute_agent_run`
  path — manifest validation, autonomy policy, quorum, and approval gates all
  apply unchanged.
- Local-first: zero egress; all state stays in `.keelway/kspaces/spaces.json`
  plus existing session/tape stores.

## 4. Verification evidence

- `tests/test_space_run_linkage.py` — 6/6 pass:
  - members endpoint role gate (contributor 403, owner 200);
  - run → linkage (`agent_task_id`, `in_progress`, `agent_run_status`),
    `/runs` listing live, `agent_run_started` timeline event;
  - viewer/non-member run denied, double-link 409, unknown space/task 404;
  - full lifecycle: run → merge 409 (not completed) → `list_dir` step →
    `completed` + `agent_run_completed` event → comment → merge 409
    (unresolved) → resolve → merge 200;
  - merge role matrix (contributor 403, agent_manager 200, unlinked task
    unaffected);
  - restart simulation: live loops dropped → `/runs` shows `live:false` with
    persisted state.
- Regression: `test_kspaces_conflict` + `test_kstack_kbrain_khub_kspaces_kflow`
  + `test_agent_manifest_api` + `test_agent_session_persistence` +
  `test_session_shares` + `test_durable_approvals` = 64/64 green;
  `test_agent_loop` + `test_agent_loop_policy_quorum` + `test_approval_relay`
  + `test_messaging` + `test_approvals` = 26/26 green.

## 5. Known limitations / next slices

- One agent run per space task (409 on re-link); re-run requires unlinking —
  no unlink endpoint yet.
- `agent_run_status` is derived at publish time; a run that completes entirely
  while the server is down stays at its last persisted lifecycle until resume
  — honest (`live:false`) and merge still gated on `completed`.
- Space runs don't automatically create a `SessionShare`; observers still opt
  in via COL-003 share tokens.
- COL-006 (CRDT session sync across machines) remains deferred per COL-001.
