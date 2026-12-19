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
