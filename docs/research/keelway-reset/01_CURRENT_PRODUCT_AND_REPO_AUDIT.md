# 01 — Current Product & Repository Audit (Gate 0)

**Date**: 2026-12-19 · **Agent**: Devin · **Program**: KEELWAY_PRODUCT_RESET_AND_AGENTIC_INFRASTRUCTURE_MASTER_PROMPT (Gate 0)
**Branch evidence**: `research/product-reset` @ `2bf6eb18` (audits the `feat/product-reconstruction` development line)
**Reference points**: `origin/main` @ `5a134f75` (this branch is 12 ahead / **49 behind**), tags `v1.0.0`, `v1.1.0`
**Method**: direct repo/CI/command verification on this HEAD; prior verified audits (`docs/audits/`, `KEEL-COMP-001-WS-A` on `docs/competitive-program`, eng review 2026-12-19 in `docs/roadmap/PRODUCT_RECONSTRUCTION.md`) folded in where cited. Nothing here is doc-trust — every status row cites code or command output.

---

## 1. Repository & governance state (verified via `gh`, `git`, `curl` — 2026-12-19)

| Fact | Verified value | Source |
|---|---|---|
| Repo | `creova-gif/keelway`, **public**, Apache-2.0, created 2026-10-29, pushed 2026-12-19 | `gh repo view` |
| Adoption signal | **0 stars, 0 forks, 0 open issues** | `gh repo view` |
| Releases | v1.0.0 + v1.1.0, both 2026-11-15 | `gh release list` |
| Asset downloads | wheels: **0 + 0**; source: 1 + 3; SBOM: 1 + 1; checksums: 1 + 2 | `gh api releases` |
| PyPI | **Not published** (JSON API `Not Found`; `release-pypi.yml` exists in CI but package absent) | `pypi.org/pypi/keelway/json` |
| Live deployment | `kora-sable.vercel.app` → **HTTP 402** (0.29s) — Vercel suspension/payment gate; **live product surfaces are down** | `curl -I` |
| Active version | `1.1.0` in `pyproject.toml` and `dev-app/package.json` | source |
| `product-facts.yaml` | `last_verified_at` 2026-11-05, `active_commit` `073d5e86` — **777 commits stale**; claims 768 passing tests vs **1,622 collected** today | `docs/product-facts.yaml`, `pytest --collect-only` |
| Task registry | `docs/agent-operations/ACTIVE_TASKS.md` — 252 task files; ~28+ marked `VERIFIED_COMPLETE` on `main`; wave-2 scope locked in `PRODUCT_RECONSTRUCTION.md` (paused pending this reset) | source |

**Interpreter note**: HEAD audited is the `feat/product-reconstruction` line (most current strategy docs + review records). `origin/main` has 49 commits not in this line (PRs through #455, incl. Home start-work surface, 12.12 fidelity fixes). Divergence direction matters for Phase C re-verification.

## 2. Surface inventory (measured on `2bf6eb18`)

| Surface | Path | Size | Verified state |
|---|---|---|---|
| Core runtime+API | `core/` | 237 py files / 65,451 LOC | WORKING — `from core.main import app` OK (36 top-level route entries); 30 route modules in `core/api/`; `routes.py` alone is 4,650 LOC |
| Second package | `keelway/` | 46 py / 4,736 LOC | PARTIAL — separate package w/ own `api/app.py`+routes, `approvals/` (quorum), `audit/` (recorder), `hal/` (Tier-2 simulated), `mcp/`, `policy/`, `runner/`, `sandbox/`, `ui/` |
| Reference engine | `keelway_core/` | 5 py / 318 LOC | DEPRECATED — excluded from wheel; own inline string state machine |
| Sovereign CLI | `cli.py` | 4,455 LOC | WORKING — runs under project `.venv` (Python 3.11.7); NOT installed on this machine (no `~/.keelway/venv`, not on PATH) |
| Dev app | `dev-app/` | React+Vite; 6 deps/15 devDeps; 41 platform components | WORKING — `npm run typecheck` exit 0; `vitest run` suite exists; typecheck green on this code |
| Marketing site | `web-next/` | Next.js pkg | PARTIAL — v3 site in flight; tokens-freshness gate vs dev-app; `public/install.sh` third installer copy |
| Legacy console | `web-console/` | single `index.html` | STALE — superseded by dev-app |
| Desktop | `desktop/` | Tauri src | FEASIBILITY-ONLY — `cargo build` debug binary verified on macOS arm64; `tauri build` bundling not done; unsigned, no notarization/keychain/updater |
| Mobile | `mobile/` | Expo pkg | PARTIAL — pairing flow only (per COMP-001 audit) |
| SDKs | `sdk/` | TS (`@keelway/sdk` zero-dep), Go (`keelway-go` stdlib) + `core/sdk/` Python | WORKING — zero-dep posture locked in AGENTS.md |
| Extensions | `extensions/` | pkg | PRESENT — VS Code/Cursor bridge (KEEL-DEBUG-021) |
| Serverless | `api/` | `early-access.js` + `.d.ts` | Vercel early-access intake function; live state unknown (site 402) |
| Installers | `scripts/install.sh`, `bin/install.sh`, `web-next/public/install.sh` | 3 scripts | WORKING but TRIPLICATED — `scripts/install.sh` is well-formed (dry-run/json/uninstall, exit codes); other two overlap and can diverge |
| Packaging | `Formula/keelway.rb`, `packaging/homebrew/keelway.rb` | 2 formulas | NOT PUBLISHED — no tap; `brew install keelway` fails cold |
| Deploy | `Dockerfile`, `docker-compose.yml`, `deploy/{helm,k8s,terraform}` | present | UNVERIFIED E2E — no deploy smoke test (carried from RELEASE_READINESS audit) |
| Evals | `evals/`, `evaluations/`, `core/eval/` | 3 locations | WORKING — golden suite + benchmarks; duplication to reconcile |
| Tests | `tests/` | 221 files, **1,622 collected** in 94.13s | Collection verified; full pass not run in Gate 0 |

## 3. Implemented vs simulated vs missing (claim-to-proof)

Evidence class: **[D]** independently demonstrated (ran/inspected this session) · **[R]** repository-reported (prior verified audit) · **[I]** inferred.

| Claim | Status | Evidence |
|---|---|---|
| Deterministic task lifecycle | WORKING [D] | `core/orchestration/state.py` `TaskState` — **16 members** (see §4.3 drift) |
| OS sandbox (Seatbelt/Bubblewrap) | WORKING [R]+[D] | `core/agents/sandbox.py` `Sandbox.verify()`; fail-closed; `.git` **file** probe gap found in eng review (linked worktrees use `.git` file, probe expects dir) |
| P-10 gate + 2-human quorum | PARTIAL [R]+[D] | `keelway/approvals/quorum.py` real; BUT `Principal.actor` = caller-chosen token name → one human can mint two principals (D28); `submit_quorum_approval` binds to `active_quorum_id` (stale request signing) |
| Flight tapes + Merkle audit | WORKING [R] | `core/platform/flight_tape.py`, `keelway/audit/recorder.py` hash chain; tamper-evident, NOT non-repudiable |
| Hybrid gateway + air-gap 403 | WORKING [R] | `AirGapViolationError` fail-closed egress |
| Speculative orchestration | HTTP-LEVEL [D] | `core/models/speculative.py` — draft/verify at HTTP layer; README honestly discloses "not GPU token-logit kernel" |
| Tier-2 HAL (TPM/PIV/WORM/Shamir) | **SIMULATED** [D] | `keelway/hal/` software-modeled; README labels "Experimental (Simulated)" — honest but must never appear as a security guarantee |
| KFlow DAG engine | PARTIAL [R]+[D] | `KFlowEngine` registry is **memory-only** — `.flow.json` checkpoints written but never read back; restart wipes DAG list. `POST /v1/kflow/dag/{id}/run` fabricates when `node_executor=None` + hardcoded `git_head_sha="c5eb183d2f9a0"` |
| KSpaces CRDT sync | PARTIAL [R] | exists; per-entity sync policies undesigned |
| Agent self-healing | PARTIAL [D] | `self_healing.py` initial `execute_test` runs **unrestricted shell before any worktree**; verified patches write into original checkout; uses weak `EphemeralWorktreeManager` (silent file-copy on git failure) |
| Worktree isolation | PARTIAL [D] | TWO impls: `WorkspaceFilesystem.create_worktree` (hard-fails) vs `EphemeralWorktreeManager` (silent `copytree` fallback, unrestricted shell). `set_workspace_fs` mutates module global → racy under concurrent sessions |
| Template bundles + marketplace | WORKING [R] | Ed25519 signed export/install round-trip; scanner blocks injection/exfil/secrets (PR #427 stack) |
| Harness adapters (Claude Code/Codex/Cursor…) | PARTIAL [R] | 6 declared in `core/agents/external/hosts.py`; invocation verified, uniform lifecycle spec absent |
| Emergency stop | WORKING [R] | `GovernanceController.engage/release_emergency_stop`, persisted + audited |
| SSO/SCIM, OIDC | PARTIAL/DEFERRED [R] | Phase-9 code exists (KEEL-ENT-016); deferred in product matrix |
| Cloud/hosted service, remote workers | **ABSENT** [D] | marketplace `⬜`, Mode C designed only; no managed cloud, no runner fleet |
| Billing/checkout/metering | PARTIAL [R] | settlement ledger (85/15), pricing simulator exist; no live checkout/payments |

## 4. Structural findings (duplication & drift register)

1. **Two API surfaces**: `core.main:app` (canonical per ADR-0045, ~20 routers) vs `keelway/api/app.py` (deployment-authority line). Not a bug — but must not diverge in semantics.
2. **Three task-state models**: `TaskState` 16-member enum (`core/orchestration/state.py`) vs `keelway_core/engine.py` inline string states (CREATED/APPROVED/VERIFYING…) vs README's "canonical 12-state" claim. `keelway_core` is deprecated but the README still describes a 12-state canonical set that matches neither implementation exactly → **naming/terminology debt**, needs one canonical lifecycle vocabulary (esp. `PLANNED`/`RUNNING`/`AWAITING_RETRY`/`TIMED_OUT` in core but absent from README's 12).
3. **Two worktree mechanisms** with contradictory failure semantics (hard-fail vs silent copy) — D25 consolidation decided in eng review (paused with wave-2).
4. **Three installer scripts + two Homebrew formulas** — only `scripts/install.sh` + `packaging/homebrew` are canonical candidates; `Formula/keelway.rb` repo-local, never pushed to a tap.
5. **Global `_workspace_fs` mutation** (`routes.py:1226`) — racy under concurrent per-task sessions.
6. **Approval consumed before execution** (`agent_loop.py:526-528`, memory-only) — approved action failing post-approval is silently lost; crash mid-execution leaves recoverable approval.
7. **`routes.py` 4,650-line monolith** — wave-2-era route growth unmodularized.
8. **Release-chain trust gaps** (eng review F6/F7): manual dispatch can sign artifacts built from ref X under tag Y; wheel ships **without rebuilt dev-app assets** → pilots installing the wheel get stale UI; trust bootstrap is cosign keyless (Sigstore OIDC), not key pinning.
9. **product-facts.yaml 777 commits stale** — single source of truth has drifted from the product it describes.
10. **Deployment down**: `kora-sable.vercel.app` 402 — no reachable public surface exists today; every external claim of "try it" dead-ends.

## 5. Distribution reality check

| Channel | State |
|---|---|
| GitHub releases | v1.0.0/v1.1.0 wheels — **0 downloads** |
| PyPI | not published (workflow exists) |
| Homebrew | formula exists, no tap — `brew install` fails |
| Clone+install | `scripts/install.sh` works (well-formed; dry-run verified) — 2-command path is the only working acquisition |
| Live site/API | **down (402)** |
| Docker/compose/helm | files exist, never smoke-tested |
| External adoption | 0 stars/0 forks/0 issues — no organic signal |

## 6. CI / release chain

- Workflows: `ci.yml`, `deploy.yml`, `release-artifacts.yml`, `release-gate-macos.yml`, `release-pypi.yml`.
- Release signing: **cosign keyless** (Sigstore OIDC bound to repo+workflow identity) — real supply-chain story.
- Gaps: tag/ref binding (F6), dev-app asset staleness in wheel (F7), PyPI job exists but package unpublished.

## 7. UX honesty status (recheck of master-prompt §2 concern)

- `dev-app/src/lib/apiFallbacks.ts` (32 exports of fabricated-healthy fixture data) is gated by `shouldUseOfflineFallbackInTest()` → `import.meta.env.MODE === "test"` only. **Verified: fixtures cannot surface in a production build.** The zero-demo policy + provenance concern the prompt raised is already enforced in code. Residual risk: the file's existence invites future leaks — keep the gate as an invariant.

## 8. What this audit does NOT cover (Gate 0 honesty)

- Full pytest run (1,622 collected; pass/fail not executed in Gate 0 — run in Gate 3 if needed).
- Live runtime smoke of `core.main:app` endpoints, dev-app runtime render, desktop/mobile builds.
- `origin/main`'s 49 newer commits — Home surface + fidelity work may change UX findings.
- Private interview/customer evidence — none exists; all demand claims are hypothesis.
- Legal/licensing analysis — Apache-2.0 confirmed; open-core boundary is Phase G.

## 9. Implications for the reset (facts → constraints)

1. **No demand signal exists.** 0 stars/forks/downloads, deployment down, no PyPI presence. The product has ~65k LOC of verified runtime engineering and **zero verified users**. Any wedge decision must weight "distribution before depth."
2. **The asset base is real but over-broad**: 12+ surfaces, 3 state models, 2 API surfaces, 3 installers — consistent with the master prompt's "candidate surfaces must earn their place" rule.
3. **Security/governance mechanics are the deepest verified layer** (sandbox, quorum, merkle audit, air-gap, lockfile) — most credible reuse for options B/D/E in Phase D.
4. **Known defect set is mapped** (eng review T1–T10, paused) — the fixes are cheap and valid under most pivots; they are *hygiene*, not strategy.
5. **`origin/main` diverged +49 commits** — the reset should reconcile which line is "the product" before any UX audit.
