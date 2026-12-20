# Evidence & Source Register — keelway-reset

## Verified this session (2026-12-19, agent-executed commands)
| # | Evidence | Command/source | Result |
|---|---|---|---|
| S1 | Repo metadata | `gh repo view creova-gif/keelway --json` | public; Apache-2.0; 0 stars/0 forks/0 issues; created 2026-10-29 |
| S2 | Releases | `gh release list` + `gh api releases` | v1.0.0, v1.1.0 (2026-11-15); wheels 0 downloads |
| S3 | PyPI | `pypi.org/pypi/keelway/json` | `{"message":"Not Found"}` — not published |
| S4 | Deployment | `curl -I https://kora-sable.vercel.app/` | HTTP 402 (0.29s) — down |
| S5 | HEADs | `git rev-parse` / `rev-list` | product-reset @ 2bf6eb18; origin/main @ 5a134f75; 12 ahead/49 behind |
| S6 | Version | pyproject.toml, dev-app/package.json | 1.1.0 |
| S7 | product-facts staleness | git rev-list | active_commit 073d5e86 is 777 behind HEAD; 768 tests claimed vs 1,622 collected |
| S8 | Test collection | `pytest --collect-only -q` | 1,622 tests in 94.13s |
| S9 | App import | `python -c "from core.main import app"` | OK; 36 top-level route entries |
| S10 | CLI | `cli.py --version` via main `.venv` | argparse runs; no installed keelway binary (no ~/.keelway/venv) |
| S11 | dev-app | `npm run typecheck` | exit 0, clean |
| S12 | State drift | state.py vs keelway_core/engine.py vs README | 16-member enum / inline strings / "12-state" claim |
| S13 | apiFallbacks gate | dev-app/src/lib/api.ts:74-84 | `import.meta.env.MODE==="test"` only — prod-safe |
| S14 | LOC/surfaces | find+wc | core 237py/65,451; keelway 46py/4,736; keelway_core 5py/318; routes.py 4,650; cli.py 4,455 |
| S15 | Installers | ls | scripts/install.sh + bin/install.sh + web-next/public/install.sh + Formula/keelway.rb + packaging/homebrew/keelway.rb |
| S16 | CI | .github/workflows | ci.yml, deploy.yml, release-artifacts.yml, release-gate-macos.yml, release-pypi.yml |

## Prior verified artifacts (folded in)
- `docs/audits/KEEL-COMP-001-WS-A-REPOSITORY_REALITY.md` (branch `docs/competitive-program`, 2026-12-03, agent Devin) — surface + domain audit
- `docs/audits/{KEELWAY_CURRENT_STATE_2026-11,LOCAL_FIRST_PRODUCT_AUDIT,MOAT_M0_SOVEREIGNTY_AUDIT,PLATFORM_STATE_2026-11-16,RELEASE_READINESS_2026-11-16,STUDIO_STATES_2026-11-16,UI_UX_AUDIT,WEBSITE_UI_UX_AUDIT,current-state-2026-11-05}.md`
- `docs/roadmap/PRODUCT_RECONSTRUCTION.md` — CEO review (HOLD SCOPE) + eng review (36 findings, D23–D28, T1–T10) 2026-12-18/19
- `docs/product/COMPETITIVE_FEATURE_MATRIX.md`, `COMPETITIVE_UX_MATRIX.md` (2026-11 posture, directional)
- `docs/product/{PRODUCT_STRATEGY,ROADMAP,PRODUCT_EXPERIENCE_AUDIT,POST_AUDIT_EXECUTION_PLAN,LOCAL_FIRST_STRATEGY,PRODUCT_CAPABILITY_REGISTRY}.md`
- ADR-0001..0048 + ADR-UI-001; `docs/decisions/decision-precedence.md`
- `docs/agent-operations/ACTIVE_TASKS.md` + 252 task records

## External research (Phase A/B — pending; starting points from master prompt)
- StackOverflow 2025 AI survey · LangChain state-of-agent-engineering · OpenHands control-plane docs · LangSmith agent server · Temporal AI · E2B · Permit MCP Gateway · Arcade · LiteLLM · Langfuse OSS · Docker Agent · Copilot sandboxes · MCP spec · agentskills.io · Apache-2.0/OSD
- **Status: not yet executed** — Gate 0 produced the audit + matrix skeleton; Phase A/B depth is next gate.

## 2. Desk research sources (Phase A/B, 2026-12-20)

| ID | Source | Verified claim used | Date |
|----|--------|---------------------|------|
| W-01 | openhands.dev/enterprise + Agent Control Plane blog (2026-05-06) | OpenHands Enterprise ships "Agent Control Plane": RBAC/SSO, policy enforcement, sandboxed exec, centralized audit, cost attribution; MIT core + commercial enterprise/runtime-api | 2026-12-20 |
| W-02 | langchain.com/pricing + Agent Server docs (renamed from LangSmith Deployment, Nov 2026) | LangSmith Agent Server = framework-agnostic agent runtime w/ durable execution; Plus $39/seat/mo + $1/LSU; Enterprise self-hosted/hybrid | 2026-12-20 |
| W-03 | docs.temporal.io durable-execution/ai | Temporal ships durable execution for agents; Event History replay; HITL via signals/interrupts; OpenAI Agents SDK integration; unix-local/Docker sandboxes lost on Worker restart | 2026-12-20 |
| W-04 | docs.permit.io/permit-mcp-gateway + announcement blog (2026-03-17) | Permit MCP Gateway: per-call auth chain — authenticate → agent-identity drift check → ReBAC (agent+person) → trust ceiling (low/med/high) → approval rules/Guardian → audit log | 2026-12-20 |
| W-05 | docs.arcade.dev MCP gateways + tool-auth | Arcade: MCP Gateways via Streamable HTTP; OIDC user-source auth; headless-agent tokens; per-tool OAuth scopes; provider tokens never reach model/client | 2026-12-20 |
| W-06 | docs.litellm.ai (cost_tracking, budgets, virtual_keys) | LiteLLM: virtual keys w/ budgets at org/team/key/user/customer scopes; per-request spend tracking; guardrails; MCP/agent access inheritance | 2026-12-20 |
| W-07 | langfuse.com handbook/open-source + pricing-self-host + LICENSE | Langfuse: MIT core w/ ALL product features, no usage limits; EE `/ee` dirs (SCIM, audit logs, retention) license-keyed; ClickHouse-owned; native OTLP | 2026-12-20 |
| W-08 | e2b.dev/pricing + docs.e2b.dev/billing | E2B: Firecracker microVMs, per-second billing ($0.000014/vCPU/s), Hobby free/$150 pro/custom BYOC; snapshot pause/resume; ~80ms starts | 2026-12-20 |
| W-09 | docs.docker.com/ai/docker-agent | Docker Agent (ex-cagent): open-source YAML multi-agent framework bundled in Docker Desktop 4.63+; safety modes incl. restricted (fail-closed) | 2026-12-20 |
| W-10 | braintrust.dev + arize.com comparison articles | Braintrust (eval-first, CI gates) vs Arize AX/Phoenix (observability-first, ELv2 free self-host, OpenInference) | 2026-12-20 |
| W-11 | evalsi.dev/docs/guides/gate-an-agent-in-ci | Evalsi ships agent CI gate: fresh sandbox per task, hidden end-state grading, pass@k/pass^k, budget caps, exit-code-3 gate | 2026-12-20 |
| W-12 | survey.stackoverflow.co/2025/ai + press release | SO 2025 (49k+ respondents): 84% use/plan AI tools BUT 46% distrust accuracy (vs 33% trust, up from 31%); ~1/3 use agents; 52% don't/no-plan; 87% accuracy concern; 81% security/privacy concern; 45% debugging AI code time-consuming | 2026-12-20 |
| W-13 | langchain.com/state-of-agent-engineering (2027 report) | 2027 SoAE (1,100+ pros): **security/compliance = #1 production blocker at 33%, doubled from 16% YoY**; 87% use evals but only 12% very confident catching prod regressions; 70% use LLM judges; ISO/IEC 42001 pushing governance | 2026-12-20 |
| W-14 | langchain.com/resources/state-of-agent-engineering (2026 report) | 2026 SoAE (1,300+): 57.3% agents in production; quality #1 barrier (32%); latency #2 (20%); cost declining concern | 2026-12-20 |
| W-15 | github.com/anthropics/claude-code issues #104281, #75090, #114080, #37839 | Real approval-fatigue pain: dozens of repeated prompts/day for already-approved families (user stopped work); prompts every few seconds; structure-vs-prefix allowlist mismatch; #114080 "Suffering from approval fatigue" open Dec 2026 | 2026-12-20 |
| W-16 | docs.aws.amazon.com/wellarchitected agentic-ai-lens AGENTSEC05-BP01 | AWS Well-Architected: tamper-evident decision-artifact storage; agent IAM role must not modify own decision history; separate trust boundary; attribution to initiating source | 2026-12-20 |
| W-17 | techtarget.com/how-to-recover-from-ai-agent-errors | Enterprise IR guidance: audit records must identify agent/run/resources/inputs/outcome + permissions/approvals; protect from agent modification; reconcile "unknown outcome" operations | 2026-12-20 |
| W-18 | oleg.is/blog/govern-coding-agents-production | Governance audit spec: reconstruct intent/authority/action/effect independent of agent's own account; append-only store agent can't write; artifact digests | 2026-12-20 |
| S-19 | `spike/keelway_verify_spike.py` run (spike-venv py3.14, sqlalchemy 2.1.10 + pydantic 2.14.4) | verdict FEASIBLE: lockfile PINNED→LOCK_VERIFIED→DRIFT_RUG_PULL_BLOCKED; merkle inclusion proof verified + tampered root rejected; HMAC bundle verify + tamper rejection; exported artifact re-verified. Output: `evidence/spike-results.json` | 2026-01-06 |
| S-20 | `wc -l` + import-graph inspection of `core/security/merkle_audit.py` (226), `core/platform/flight_tape.py` (628), `core/platform/mcp_lockfile_and_bench.py` (432), `keelway/policy/bundle.py` (124), `core/cli_supply_chain.py` (185) | evidence core ≈1.5k LOC; deps: stdlib + sqlalchemy (DB fns only) + pydantic; coupling knot = `shadow_distillation`/`kbrain_khub` db-path resolvers | 2026-01-06 |
| S-21 | `spike/e4_integration_probe.py` on real codex rollout `~/.codex/sessions/2026/12/19/rollout-…01a28f67….jsonl` | E4 PASS: 49 normalized events (8 tool_call/result pairs, 13 msgs, 9 token-usage); merkle proof + signed bundle verified; event-edit + truncation tamper caught. Artifact `spike-e4-artifact.json`. claude-code leg deferred (CLI logged out) | 2026-12-20 |
