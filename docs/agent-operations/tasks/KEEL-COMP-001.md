# KEEL-COMP-001 — Global Competitive Superiority & Unified Platform Program

> **Status**: IN PROGRESS — §8 + WS-P (CLI/API/SDK parity) shipped (PR #427); WS-A audit delivered; remaining workstreams pending
> **Owner directive**: 2026-12-02 (attached "Global Competitive Superiority Program" brief, post-AgentRun review)
> **Relationship to KEEL-MOAT-001**: complementary. The moat program builds the
> defensible execution infrastructure; this program productizes it across the
> unified ecosystem (Core / Desktop / KeelwayCloud / CLI / SDK / Marketplace /
> Mobile-foundation) and proves advantage against named competitors.

## 1. Executive mandate

Transform Keelway into a globally competitive, production-ready agent
infrastructure ecosystem — "the operating environment for intelligent agents" —
competitive with and differentiated beyond AgentRun, Cursor, Antigravity,
Conductor, Factory, Devin, Codex, and the broader agent-infrastructure field.

This is not feature accumulation, mockups, or unsupported marketing claims.
Every claimed capability must be verified against real code and tests
(AGENTS.md §2 epistemic honesty). Benchmark claims require reproducible
evidence; unfavorable results are reported, not hidden.

## 2. Product architecture (target)

| Product | Purpose | Priority |
|---|---|---|
| Keelway Core | Shared runtime, orchestration, governance, routing, memory, verification | Immediate |
| Keelway Desktop | Downloadable local-first workstation (macOS/Win/Linux) | Immediate |
| KeelwayCloud | Real browser SaaS — usable without desktop install | Immediate |
| Keelway CLI | Developer automation / terminal workflows | Immediate |
| Keelway API & SDK | Programmable infrastructure (Python + TypeScript first) | High |
| Keelway Marketplace | Agents, skills, tools, workflows, templates, connectors | High |
| Keelway Mobile | Remote supervision/approvals companion (foundation now, app later) | Future |

Non-negotiables:
- Desktop fully useful without a cloud account.
- KeelwayCloud a genuinely usable web app without requiring desktop install.
- One shared agent infrastructure layer; products are interfaces, not silos.
- Explicit boundaries between local, remote, and private data.

## 3. Positioning (proposed, unvalidated)

"One platform. Any agent. Your infrastructure." — "Any agent" only usable
publicly with a supported-integrations qualification. Alternatives noted:
"Your agents. Your infrastructure. Your intelligence."

## 4. Competitive intelligence program

- **Primary**: AgentRun (agentrun.ai, docs, GitHub Parcha-ai/agentrun — Apache 2.0;
  study architecture, do not copy; respect licensing).
- **AI-native dev**: Cursor, Antigravity, Conductor, Factory, Devin, Codex,
  Claude Code, OpenCode, Zed, Warp, Capy.
- **Agent infra/orchestration**: LangChain/LangSmith, CrewAI, Agno, Mastra,
  OpenAI Agents SDK, Temporal, Prefect, Trigger.dev, Inngest, Docker.
- **No-code/business automation**: n8n, Dify, Flowise, Langflow, Activepieces,
  Retool, Make, Zapier.
- **Design/infra references**: Linear, Geist, Raycast, Railway, Grafana,
  Langfuse, 1Password, Infisical, Tailscale.

Deliverable: competitive-intelligence repository/doc set with source URLs,
publication dates, versions, screenshots, measured benchmarks, limitations,
evidence confidence. Capability matrix classifies each cell as: verified
advantage / parity / disadvantage / implemented-unverified / missing /
not-relevant / insufficient-evidence.

**Key finding already recorded in directive**: local execution + parallel
agents alone are NOT a moat (Cursor cloud agents, Conductor parallel sessions,
Factory web/mobile, Codex remote, Antigravity remote). Differentiation must
come from sovereignty, portability, governance, verifiable execution, and
cross-harness orchestration.

## 5. Competitive scorecard (proposed weights, adjustable after research)

| Dimension | Weight |
|---|---|
| Agent execution quality | 20% |
| Reliability & durability | 15% |
| Security & sovereignty | 15% |
| UI/UX & accessibility | 15% |
| Interoperability & portability | 10% |
| Cost efficiency | 10% |
| Cross-platform experience | 5% |
| Developer ecosystem | 5% |
| Onboarding & usability | 5% |

Security and functional integrity remain mandatory release gates regardless
of aggregate score.

## 6. Workstreams (from directive §7–§31, condensed)

- **WS-A Repository reality audit** — inventory all Keelway repos/apps/services;
  implemented vs simulated vs missing; security posture; deployment blockers.
  **DONE 2026-12-03** — `docs/audits/KEEL-COMP-001-WS-A-REPOSITORY_REALITY.md`.
- **WS-B Harness adapter spec** — provider-neutral interface (capability
  discovery, session init, task submission, streaming, tools, permissions,
  cancellation, recovery, artifacts, usage, errors) for Claude Code, Codex,
  Cursor Agent, OpenCode, Pi, Factory Droid, Antigravity, Gemini CLI, Copilot,
  + Keelway native harness. Authorized integrations only — no cookie reuse.
- **WS-C Model routing & compute independence** — separate model/harness/compute
  selection; compute-provider interface (local procs, containers, sandboxed,
  self-hosted workers, remote dev machines, managed cloud, enterprise infra);
  no fabricated compute nodes.
- **WS-D Durable execution** — persistent model separating definition /
  revision / task / workflow / run / attempt / event / tool invocation /
  artifact / approval / checkpoint; restart+resume, idempotency, replay.
- **WS-E Governed agent learning** — outcome eval → reusable skill extraction
  → versioned artifacts → eval-gated promotion → rollback; agents cannot
  weaken their own policies.
- **WS-F Multi-agent orchestration** — parallel/sequential/supervisor-worker,
  DAGs, worktree isolation, budget allocation, loop guards.
- **WS-G Desktop flagship** — approved Paper design system, black-and-gold
  identity, real installers per advertised OS.
- **WS-H KeelwayCloud flagship** — real auth/orgs/workspaces/cloud execution/
  command center/admin/billing; not a wrapper or waitlist.
- **WS-I Local↔cloud connectivity** — opt-in outbound pairing, device
  registration/revocable creds, scoped remote authorization, audit; no
  inbound firewall requirements; local-only mode independent.
- **WS-J Sync architecture** — deliberate per-entity sync policies, conflict
  detection, source-of-truth ownership; never sync credentials indiscriminately.
- **WS-K Universal agent builder** — no-code / low-code / developer modes
  compiling to one executable platform definition.
- **WS-L Horizontal workflows** — research, business ops, support, docs,
  compliance, data analysis, marketing, finance — few fully-implemented
  measurable workflows, not advertised hypotheticals.
- **WS-M Governance unification** — one policy engine across desktop/cloud/
  CLI/SDK/mobile; P-10, receipts, audit ledger, least privilege, separation
  of duties, tamper-evidence, evidence export, revocation.
- **WS-N Security program** — full threat model; auth token handling in local
  URLs (replace query-string credentials); SSRF/CSRF/path-traversal/secret
  leakage/prompt-injection/supply-chain review; no unverified compliance claims.
- **WS-O Marketplace & templates ecosystem** — see §8.
- **WS-P CLI/API/SDK parity** — real commands for the full lifecycle; versioned
  OpenAPI; typed Python+TS clients; working quickstarts; documented commands
  must actually execute.
- **WS-Q Design system v3** — shared versioned tokens across all surfaces;
  WCAG 2.2 AA; no generic-AI-dashboard aesthetic.
- **WS-R Zero-demo audit** — every production screen: real backend, authz,
  persistence, loading/empty/error/recovery states, tests, evidence. Simulated
  capabilities stay isolated and labeled.
- **WS-S Commercial architecture** — real checkout/subscriptions/metering/
  entitlements/invoices/caps; sandbox-tested payments; local-first core never
  paywalled into uselessness.
- **WS-T Evaluation laboratory** — permanent benchmark framework, comparable
  workloads, separated model/harness/platform/infra/UI quality attribution,
  published methodology, honest failure reporting.
- **WS-U Mobile foundation** — shared APIs/events/auth/design tokens now;
  responsive cloud web first; native decision deferred.

## 7. Execution phases (directive §32)

- **Phase 0 — Reality audit** (overlaps KEEL-MOAT-001 M0; extends repo-wide).
- **Phase 1 — Platform foundation** — shared contracts, agent definitions,
  event system, governance boundaries, design foundations; fix critical bugs,
  remove fake production behavior.
- **Phase 2 — Desktop flagship**.
- **Phase 3 — KeelwayCloud flagship**.
- **Phase 4 — Connected ecosystem** — pairing, remote access, sync.
- **Phase 5 — Competitive advantages** — durability, governed learning,
  cost optimization, multi-harness, orchestration (this is where the moat
  program's M-series lands as evidence).
- **Phase 6 — Commercial ecosystem** — integrations, SDKs, marketplace,
  docs, enterprise readiness.
- **Phase 7 — Mobile companion**.

## 8. Marketplace, templates & integrations (owner addition, 2026-12-02)

Owner directive addition: **add templates usable on the webapp as well as the
marketplace, plus integrations**.

Concrete requirements:
- A **template catalog** of ready-to-use agent/workflow/skill definitions that
  work both in the local marketplace surface AND the KeelwayCloud webapp —
  i.e., platform-neutral package definitions (KEEL-MOAT-001 M5 bundle format
  is the natural carrier).
- Templates must be real, runnable definitions — not mock listings — and pass
  the existing marketplace pre-publish security validator.
- Integration surface: MCP servers/tools, model providers, compute providers,
  and harness adapters per WS-B/WS-C specs.
- Sequencing: bundle round-trip (M5) → template packaging format → seed
  template catalog → marketplace/webapp surfacing → integration registry.

## 9. Mandatory deliverables (directive §33)

PLATFORM_MASTER_PLAN, COMPETITIVE_INTELLIGENCE, AGENTRUN_DEEP_DIVE,
COMPETITIVE_CAPABILITY_MATRIX, UNIFIED_PLATFORM_ARCHITECTURE,
DESKTOP_ARCHITECTURE, KEELWAYCLOUD_ARCHITECTURE, MOBILE_COMPANION_ROADMAP,
LOCAL_CLOUD_CONNECTIVITY, DATA_SYNCHRONIZATION_SPEC, HARNESS_ADAPTER_SPEC,
MODEL_ROUTER_SPEC, COMPUTE_PROVIDER_SPEC, DURABLE_EXECUTION_SPEC,
AGENT_LEARNING_SPEC, MULTI_AGENT_ORCHESTRATION_SPEC, GOVERNANCE_ARCHITECTURE,
THREAT_MODEL, SECURITY_VERIFICATION, DESIGN_SYSTEM_IMPLEMENTATION,
FUNCTIONALITY_TRACEABILITY_MATRIX, ZERO_DEMO_AUDIT, EVALUATION_FRAMEWORK,
BENCHMARK_RESULTS, INTELLECTUAL_PROPERTY_REGISTER, COMMERCIAL_MODEL,
BILLING_IMPLEMENTATION, MARKETPLACE_ARCHITECTURE, API_AND_SDK_REFERENCE,
DEPLOYMENT_RUNBOOK, DISASTER_RECOVERY_PLAN, RELEASE_READINESS.

Integrate into existing `docs/` structure; avoid duplicate documentation.

## 10. Release gates (directive §34)

Product / Desktop (real installers per OS) / Cloud (real browser executions) /
Connectivity / Design / Accessibility (WCAG 2.2 AA) / Security / Commercial
(real checkout+billing+entitlements) / Reliability / Documentation /
Competitive (reproducible advantage evidence on selected dimensions). Where a
competitor remains superior, state the gap and remediation roadmap — never
claim overall superiority without evidence.

## 11. Proposed engineering targets (directive §30, to validate against baseline)

Zero unauthorized restricted actions in security regression suite; zero
unresolved critical release-blocking vulns; no simulated production execution;
P95 interactive UI <200ms (defined local interactions); cloud availability
objective 99.9% (measured); ≥99% recovery on defined interruption scenarios;
median time-to-first-cloud-task <5min excl. provisioning; median desktop
onboarding <5min; measurable cost-per-successful-outcome improvement on
repeated workflows.

## 12. Rules

- No capability claimed IMPLEMENTED until verified against real code + tests.
- Local-first is architectural; nothing introduces mandatory cloud dependence.
- License-clean: study AgentRun (Apache 2.0) and all competitors lawfully;
  no unauthorized session-cookie reuse, scraping, or ToS-violating access.
- Never fabricate implementation, security assurances, benchmarks, or release
  readiness. Report failures and unfavorable results.
- When blocked by credentials/infrastructure/provider limits, document the
  exact blocker and continue independent work.

## 13. Sequencing vs KEEL-MOAT-001

Moat program (M0–M6) remains the infrastructure-evidence track and finishes
first: M5 bundle round-trip → M6 research agenda. This program's Phase 0/1
audit work can reuse the M0 sovereignty audit; Phase 5 competitive advantages
consume moat evidence (replay proof, outcome telemetry, eval suite, resource
governance, emergency stop). Template/marketplace work (§8) begins after M5
defines the portable bundle format.

## 14. Progress log

- **2026-12-03 — §8 templates & integrations increment shipped (PR #427,
  branch `feat/comp-001-template-bundles`, stacked on
  `feat/moat-m6-research-agenda`)**: full §8 sequence implemented and tested —
  `core/agents/template_bundles.py` (built-in templates -> signed
  `keelway.agent-bundle/v1` archives, fail-closed signing),
  `core/agents/template_catalog.py` (deterministic
  `keelway.template-catalog/v1`, all 6 templates MarketplaceSecurityScanner-
  verified), `core/agents/template_marketplace.py` + `MarketplaceRegistry`
  seeding (first-party signed `keelway.package/v1` listings
  `keelway-template-*`), `core/platform/integration_registry.py`
  (`keelway.integration-catalog/v1`: 6 harness adapters, model providers,
  compute backends, MCP bridges), and API surface
  (`GET /v1/agent/builder/templates/catalog`,
  `POST /v1/agent/builder/templates/export`,
  `POST /v1/agent/builder/templates/install`,
  `GET /v1/platform/integrations/catalog`). Install path is one-motion:
  marketplace `package_id` -> signed bundle export -> fail-closed
  verify-import into workspace. Tests: 16 template/bundle/catalog +
  7 agent-builder API + 5 integration-registry + marketplace regression
  suites green.
- **2026-12-03 — WS-P CLI/API/SDK parity shipped (same PR #427)**:
  `cli.py agent catalog|tpl-export|tpl-install` + `integrations list`;
  TS SDK `agents.templateCatalog/exportTemplates/installTemplate` +
  `platform.listIntegrations`; Go SDK `AgentsService`/`PlatformService`
  equivalents; Python SDK sync+async `get_agent_template_catalog`/
  `export_agent_templates`/`install_agent_template` +
  `platform.list_integrations`. All four §8 endpoints now have parity
  across CLI, TypeScript, Go, and Python clients.
- **2026-12-03 — WS-A repository reality audit delivered**:
  `docs/audits/KEEL-COMP-001-WS-A-REPOSITORY_REALITY.md` — consolidated
  surface inventory, implemented/simulated/missing matrix per
  competitive domain, security posture, deployment blockers (incl. new
  signing-key provisioning gap), and verified deltas since M0 (emergency
  stop now implemented; template bundle round-trip real).
- **2026-12-04 — WS-C/WS-D/WS-F capability programs shipped (same PR #427,
  branch `feat/comp-001-template-bundles`)**: three honest spec-first
  workstreams landed end-to-end.
  - **WS-C compute independence** (`core/platform/compute_spec.py`,
    `docs/spec/compute-provider-v1.md`): `keelway.compute-provider/v1`
    matrix; `resolve_agent_command_runner()` dispatch honoring
    `KEELWAY_AGENT_COMPUTE` (sandbox/environment/auto, fail-closed);
    `DockerEnvironmentRunner` wired into agent dispatch; rusage +
    `docker stats` usage metering (`core/platform/usage_meter.py`,
    `GET /v1/platform/compute/usage`). Remaining: 4 planned remote
    providers honestly `not_implemented`.
  - **WS-D durable execution** (`core/orchestration/durable_spec.py`,
    `docs/spec/durable-execution-v1.md`): `keelway.durable-exec/v1` —
    all 11 mandated entities now `supported`: signed versioned
    definitions, attempt records (`keelway.agent-attempt/v1` +
    `GET /v1/agent/attempts/{task_id}`), hash-chained events/tool tape,
    artifact registry from tape write/edit events
    (`GET /v1/agent/artifacts/{task_id}`), checkpoint↔task binding with
    resume-time restore, per-name manifest revision listing, idempotency
    keys on every agent mutating endpoint, opt-in retry policy
    (`GET/PUT /v1/agent/retry-policy/{task_id}`,
    `POST /v1/agent/retry/{task_id}`, `{"retry": true}` resume),
    step-level idempotency, and user-defined durable workflow DAGs
    (`core/orchestration/dag.py`, `keelway.workflow-dag/v1` +
    `keelway.workflow-run/v1` with launch/reconcile/cancel endpoints).
    Honest remaining gaps: cross-process/multi-node durability,
    tenant-keyed durable store, non-agent endpoint idempotency.
  - **WS-F multi-agent orchestration** (`core/orchestration/
    orchestration_spec.py`, `docs/spec/orchestration-v1.md`):
    `keelway.orchestration-spec/v1` — 10 of 12 capabilities `supported`,
    0 unsupported. Shipped: per-task `max_tool_calls` loop guard
    (funnel-enforced, snapshot-persisted, resume-restored), per-node
    `budget.max_tool_calls` in immutable DAG definitions, bounded
    `max_concurrency` DAG launches, `isolation: "worktree"` node
    worktrees with resume-safe fs scoping, bounded context handoff from
    completed deps' session snapshots, and durable team plans
    (`keelway.team-plan/v1` under `.keelway/team-plans/`, saved at every
    node transition) with `POST /v1/orchestration/team/resume/{team_id}`
    (stuck `running` → `failed`, never re-run; pending nodes continue
    under a fresh `_resume<N>` tape) plus plan list/get endpoints.
    Remaining partials: `supervisor_worker` (no dynamic spawning) and
    `cancellation` (no team-plan cancel path).
  - **WS-F increment 8 — team-plan cancellation** (`f516d42`):
    `cancel_requested` flag + `_ACTIVE_TEAM_PLANS` registry;
    `POST /v1/orchestration/team/cancel/{team_id}` honours cancel between
    node dispatches (in-flight node completes honestly) and resolves
    persisted inactive plans terminally. `orchestration_spec` now
    **11 supported / 1 partial / 0 unsupported** — `supervisor_worker`
    is the last remaining partial.
  - **WS-F increment 9 — supervisor-worker dynamic spawning** (`5b37b07`):
    `AgentRole.SUPERVISOR`/`WORKER`; supervisor nodes emit a `spawn_nodes`
    spec materialized mid-execution by `_spawn_declared_workers` (validated:
    unique ids, known roles, acyclic resolvable deps, 16/dispatch + 64/plan
    caps, rollback on invalid). Spawned nodes inherit team-plan
    durability/cancel/resume; spawn recorded on the flight tape.
    `orchestration_spec` now **12 supported / 0 partial / 0 unsupported** —
    WS-F functionally complete. Remaining WS-F dimensions are disclosed
    limits (deterministic not LLM-planned decomposition, in-process
    workers, no re-planning loop).

- **2026-12-09 — WS-M governance unification shipped (same PR #427,
  `4542dada`)**:
  - **Unified policy engine** (`core/security/policy_engine.py`):
    `UnifiedPolicyEngine.authorize()` composes the four parallel
    enforcement systems into one auditable decision — action registry
    (fail-closed on unknown actions), RBAC role→permission, scoped-key
    scope gate, standing-approval match (`requires_approval` when a
    P-10-scopable tool lacks a grant), and governed pre-flight via
    `TenantGovernanceEngine.evaluate_request` (residency/rate-limit/
    spend/emergency-stop). Every decision appends `policy.authorize.*`
    to the shared hash-chained governance audit ledger.
  - **API surface**: `POST /v1/governance/authorize` (advisory — the
    endpoint decides, it never grants) + `GET /v1/governance/actions`
    for SDK discoverability. Reachable by every HTTP surface;
    engine importable in-process for CLI over identical stores.
  - **Capability spec**: `core/security/governance_spec.py` emits
    `keelway.governance-spec/v1` — 10 capabilities scored with
    evidence: **10 supported / 0 partial / 0 unsupported**, exposed at
    `GET /v1/platform/governance/spec`.
  - Honest scope: not every enforcement call-site is yet routed
    through the composed engine (bypassing call-sites still consult
    the same underlying stores — same tables, no divergent engine).
    Legacy `keelway.policy.engine` remains the per-call tool gate;
    documented distinction in the module docstring.
  - Verified: `tests/test_unified_policy_engine.py` 9 passed;
    governance regression 43 passed; ruff + mypy clean on new modules.

- **2026-12-09 — WS-N security program increment shipped (same PR #427,
  `37cabaf9`)**:
  - **Token transport**: `_stream_token()` in `core/api/routes.py`
    unifies credential resolution across all stream endpoints
    (WS `/v1/ws/studio`, SSE `/v1/events/stream`, SSE `/v1/flight/stream`,
    session-observe `/v1/agent/observe/{task_id}`) — single-use
    `?ticket=` first, Authorization header next, legacy `?token=` last.
    The pre-existing `POST /v1/auth/ws-ticket` mechanism (wst_...,
    single-use, 60s TTL) now serves every stream endpoint, not just WS.
  - **Hard-close switch**: `settings.deny_query_token` (env
    `DENY_QUERY_TOKEN`) rejects `?token=` on stream endpoints —
    1008 on WS, 400 on SSE — while ticket/header paths keep working.
  - **Threat model**: `docs/security/THREAT_MODEL.md` — consolidated
    STRIDE-lite model, 10 threats (T1-T10) scored against committed
    controls with [VERIFIED]/[PARTIAL] states and explicit residual
    risk (local physical access, injection heuristics, compat window).
  - **Capability spec**: `core/security/security_spec.py` emits
    `keelway.security-spec/v1` — 12 capabilities scored with
    evidence: **11 supported / 1 partial / 0 unsupported**, exposed at
    `GET /v1/platform/security/spec`. `token_transport` stays honest-
    partial: `?token=` remains accepted by default for compat and
    `?share=` observer tokens remain query-scoped.
  - Tests: `test_auth.py` WS connects migrated to minted tickets;
    `test_security_spec.py` covers spec scoring, endpoint roundtrip,
    resolver precedence, and deny-flag behavior. 49 auth/security
    tests + 40 stream/origin/session regression tests pass; ruff clean.
  - Also deduped a stale `consume_ws_ticket` import in routes.py.

- **2026-12-09 — WS-I local<->cloud connectivity increment shipped (same
  PR #427, `653a4e72`)**:
  - **Device registry** (`core/security/device_registry.py`):
    `DeviceRegistry` persists paired-device records at
    `.keelway/paired_devices.json` — each binding remote endpoint
    metadata (name/endpoint/fingerprint) to an audited `kw_live_...`
    scoped key minted through `TenantGovernanceEngine.issue_key`, so
    device credentials ride the same hashed-at-rest, one-time-reveal,
    revocable lifecycle as every scoped key. Outbound-initiated only:
    no sockets, no listeners, no inbound firewall requirement.
  - **Endpoints**: `POST /v1/governance/devices` (register, 201,
    one-time credential reveal), `GET` list, `DELETE` revoke,
    `POST /v1/governance/devices/{id}/authorize` — per-action scoped
    remote authorization through `UnifiedPolicyEngine.authorize` with
    device scopes as `key_scopes` (WS-M composition); all lifecycle
    events append `device.register`/`device.revoke` to the shared
    hash-chained audit ledger.
  - **Capability spec**: `keelway.connectivity-spec/v1` — 8
    capabilities scored: **7 supported / 0 partial / 1 unsupported**
    (`cloud_counterpart_handshake` honestly unsupported — no
    KeelwayCloud redeem endpoint exists; WS-H scope). Exposed at
    `GET /v1/platform/connectivity/spec`.
  - Verified: `tests/test_device_registry.py` 6 tests +
    WS-M/security-spec regression (19 total) pass; ruff + mypy clean.

- **2026-12-09 — WS-J sync architecture increment shipped (same PR #427,
  `3a06c57b`)**:
  - **Per-entity policy registry** (`core/sync/policy.py`):
    `SyncPolicyRegistry` — fail-closed declared contracts per entity
    class (`syncable`, `source_of_truth` local/remote/shared/none,
    encryption + credential-scan flags). Undeclared entity types never
    sync; credential-bearing classes (`credential`, `api_key`,
    `session`, `vault_secret`, `device_credential`, `scoped_key`) are
    declared never-sync as governed decisions, not omissions.
  - **Credential exclusion**: `scan_payload_for_credentials` composes
    `DLPScanner` patterns + house formats (`kw_live_`, `wst_`,
    `keelway_`) — credential-bearing payloads refused at the journal
    write path, not redacted-and-shipped.
  - **Engine wiring**: `SovereignSyncEngine.record_mutation` fails
    closed through the registry; `import_envelope` skips policy-
    violating inbound records from misbehaving peers and reports
    `records_skipped_policy`.
  - **Capability spec**: `keelway.sync-spec/v1` — 8 capabilities:
    **7 supported / 0 partial / 1 unsupported**
    (`journal_durability` honestly unsupported — in-memory journal,
    no restart survival). Exposed at `GET /v1/platform/sync/spec`.
  - Verified: `tests/test_sync_policy.py` 18 tests + sync engine
    regression (24 total) pass; ruff + mypy clean.

- **2026-12-09 — WS-E governed agent learning increment shipped (same PR #427,
  `3ddff15d`)**:
  - **Governed learning pipeline** (`core/security/learning_governance.py`):
    `GovernedLearningPipeline` — outcome-eval → skill proposal →
    eval-gated promotion → versioned artifacts (`.vN.md` persisted per
    promotion) → one-step rollback, composed on `KStackRegistry`
    (`validate_skill` → `import_skill` → `revoke_skill`). Promotion
    writes the skill live into the operator registry; rollback revokes
    it. Candidates persist under `.keelway/learning/` and reload on
    restart.
  - **Self-weakening invariant**: promote/reject/rollback are
    `APPROVE_TIER3`-gated (owner/admin only) while propose is
    `EXECUTE_AGENT`-gated — agents may propose but never approve. A
    proposer-exclusion check additionally blocks self-approval for any
    actor that lacked approval authority at propose time (operators
    wearing both hats remain unblocked — an owner self-promoting grants
    nothing they couldn't already grant).
  - **Endpoints**: `POST/GET /v1/governance/learning/candidates`,
    `POST .../promote|reject|rollback`. Every lifecycle transition
    appends `learning.propose|promote|reject|rollback` to the shared
    hash-chained audit ledger.
  - **Capability spec**: `keelway.learning-spec/v1` — 8 capabilities:
    **7 supported / 0 partial / 1 unsupported**
    (`automated_skill_mining` honestly unsupported — eval-gated
    promotion pipeline exists, but no autonomous outcome→skill
    extraction runs unattended). Exposed at
    `GET /v1/platform/learning/spec`.
  - Verified: `tests/test_learning_governance.py` 9 tests + 87
    governance/kstack regression tests pass; ruff + mypy clean.

- **2026-12-09 — WS-T evaluation laboratory increment shipped (same PR #427,
  `5508f821`)**:
  - **EvalLab** (`core/eval/lab.py`): permanent benchmark framework over
    versioned, comparable `LabWorkload`s with explicit quality attribution
    across five layers — model (`HybridBenchmarkRunner`, deterministic mock
    mode), harness (EXTERNAL_AGENT_ADAPTERS interface conformance), platform
    (`GoldenEvalSuite` 22 probes), infra (WAL durability + write/read
    roundtrip), and ui (honestly unmeasured — no workload registered).
    SQLite WAL store (`eval_lab_results` + `eval_lab_receipts`), SHA-256
    sealed receipt per run, `history()` for cross-run comparison;
    re-registering a workload requires a version bump.
  - **Honest failure reporting (structural)**: executor exceptions become
    failed rows with preserved errors; empty layer/workload selections 400;
    unmeasured layers report `unmeasured=True` — never implied healthy.
  - **Endpoints**: `POST /v1/platform/evals/lab/run`,
    `GET .../workloads|scorecard|history` on the platform router
    (`runs:start` / `workspaces:read` RBAC respectively).
  - **Capability spec**: `keelway.eval-spec/v1` — 10 capabilities:
    **9 supported / 0 partial / 1 unsupported** (`ui_attribution`
    honestly unsupported). Exposed at `GET /v1/platform/eval/spec`.
  - **Published methodology**: `docs/engineering/EVAL_METHODOLOGY.md` —
    layer definitions, scoring semantics, workload versioning rules,
    failure-reporting contract, known limits.
  - Verified: `tests/test_eval_lab.py` 9 tests + eval/mcp regression
    (16 total) pass; ruff clean; mypy only pre-existing errors.

- **2026-12-11 — WS-K universal agent builder increment shipped (same PR #427,
  `65da849c`)**:
  - **Unified compiler** (`core/agents/compile.py`):
    `compile_agent_definition(mode, payload)` — one dry-run entrypoint for
    all three authoring modes, every mode converging on the same executable
    platform definition (`keelway.agent/v1` manifest validated by
    `am.validate`): `no_code` (BUILTIN_TEMPLATES + overrides → AgentSpec),
    `low_code` (keelway.spec/v1 AgentSpec → manifest), `developer`
    (hand-written manifest → direct validation, no spec round-trip).
    Returns compiled manifest + enumerated errors + risk warnings;
    payload-shape problems raise `CompileError` (400), content problems
    return `ok=False` — never a silent pass.
  - **Endpoint**: `POST /v1/agent/builder/compile` — side-effect-free
    compile+validate (scaffold/register/test-harness remain
    `build_and_register`'s job via `/v1/agent/builder/scaffold`),
    EXECUTE_AGENT-gated, audited as `agent_compile`.
  - **Capability spec**: `keelway.builder-spec/v1` — 10 capabilities:
    **9 supported / 0 partial / 1 unsupported**
    (`natural_language_builder` honestly unsupported — no-code means
    'pick a template', not NL→spec). Exposed at
    `GET /v1/platform/builder/spec`.
  - Verified: `tests/test_agent_compile.py` 9 tests + 71
    builder/template/manifest regression tests pass; ruff clean; mypy
    only pre-existing errors.
