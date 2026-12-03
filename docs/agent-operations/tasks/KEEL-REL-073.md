# KEEL-REL-073 — First-run journey verification (install → init → dev → agent run → P-10 → recovery)

**Status**: READY_FOR_REVIEW
**Agent**: Devin
**Date**: 2026-12-01

## Objective
Master-directive commercial readiness: verify the documented first-run
journey on a real wheel install — installation, first-run setup,
repository connection, model selection, agent execution, intervention,
approval, and session recovery.

## Method
- `scripts/verify_install.sh` — clean venv, editable install, doctor,
  agents detect (KEELWAY-REL-049 harness).
- `scripts/install.sh` into isolated `KEELWAY_PREFIX`/`KEELWAY_VENV`/
  `KEELWAY_DATA_DIR`.
- `pip wheel` + fresh-venv wheel install (the artifact install.sh/PyPI
  actually produce).
- `keelway init` in a fresh git repo; `keelway dev --port 7420` from the
  wheel install; exercised `/v1/*` agent-loop endpoints with the launch
  token.

## Results

| Journey step | Result |
|---|---|
| Install (install.sh, isolated dirs) | PASS — venv + `~/.local/bin/keelway` link + quickstart hint |
| Clean-env verify (verify_install.sh) | PASS — doctor HEALTHY, agents detect ≥2 |
| Wheel install → `keelway doctor` | **was DEGRADED** → fixed by KEEL-REL-072 (package-data); now HEALTHY |
| `keelway init` (fresh repo) | PASS — `.keelway/` config, git detected, Ollama models listed, sandbox self-test enforced |
| `keelway dev` | PASS — `/` 200, `/app` 200, `/health` 200; API 401 without token (fail-closed) |
| Repo connection (`/v1/files/tree`) | PASS — rooted at launch cwd |
| Model selection (`/v1/models`) | PASS — `keelway-core:7b` + Ollama models listed |
| Agent execution (`/v1/agent/run` + `/step`) | PASS — plan initialized, `list_dir` executed in-workspace, step completed |
| Human intervention / approval | PASS — `write_file` → `paused_for_approval` → `awaiting_approval`; approve requires explicit `approved: true` (omission rejected); deny returns `denied` |
| Audit integrity | PASS — `/v1/audit/verify` valid, 6148-entry Merkle chain; per-entry proofs served; approvals audited |
| Session recovery | PARTIAL — see gap below |

## Gap found (documented, not fixed here)
Agent loop state (`_active_agent_loops`) is in-memory only. After a
`keelway dev` restart, `/v1/agent/status/{task_id}` 404s and
`/v1/agent/runs` is empty. The **flight recorder tape persists**
(`.keelway/recordings/<task>.flight.json`, sha256-chained, redaction-aware)
so provenance survives, but a paused/running agent task cannot be resumed
or inspected via API after restart. This collides with the master
directive's "recoverable execution state" requirement — candidate scope
for the multiplayer/session workstream (persist loop state or rebuild it
from tape).

## Non-defects verified
- `keelway init` "secret contents leaked" under redirected `HOME` — probe
  artifact, not a sandbox escape (see KEEL-REL-072 notes).
- `research/datasets/seed`, `evaluations/results` — runtime output paths,
  correctly absent from wheel.

## Files
- Evidence: this doc + `docs/agent-operations/tasks/KEEL-REL-072.md`.
- No source changes in this task; REL-072 carries the packaging fix.
