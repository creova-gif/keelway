# PRODUCT EXPERIENCE AUDIT — Keelway Dev App

**Method**: real isolated stack (fresh HOME + fresh DBs), full onboarding walkthrough, all 12 views + 4 rail tabs exercised over CDP in a real browser; every suspicious claim cross-checked against `/v1/*` endpoints and both SQLite stores. Companion to `docs/engineering/FUNCTIONAL_DEFECT_REGISTER.md` (defect IDs referenced below).

**Verdict**: The engineering is real; the *presentation layer* is not. Keelway's honest backend (hash-chained audit ledger, real flight tapes, deterministic scanner, gated execution) is wrapped in a frontend that fabricates workspaces, branches, tasks, pending approvals, metrics, and — worst — can simulate a completed run with a minted receipt when the backend is unreachable (D-004). The experience reads as an internal diagnostics console, not an AI engineering workspace.

---

## 1. First-run experience (onboarding)

| Aspect | Finding |
|---|---|
| Gate | Modal blocks everything until `keelway.onboarded=1`. 4 steps: runtime verify → model+routing → workspace bind → first task. **Real and mostly good.** |
| Step 1 (Verify) | Live doctor results, honest warnings. Copy leaks: "Verify Runtime" jargon (D-021), `templates=[object Object]` (D-017), ambiguous triple CTA (D-020). |
| Step 2 (Model) | Real select; "Simulated" model honestly flagged. Strong. |
| Step 3 (Workspace) | Prefills `/workspace/keelway` — a path that isn't the bound workspace (D-019, same fixture family as D-002). |
| Step 4 (First task) | Honest recap ("nothing runs until you dispatch"). Good. |
| Missing | No repo connect/clone, no GitHub link, no team/workspace invite — Journey A's "connect a repository" step is absent. |

## 2. Shell & navigation

- **Two parallel navs**: top rail (Tasks/Files/Record/Settings/⌘K) + sidebar "Unified platform views" (12 items) + workspace switcher + RBAC role picker + inbox + agents region — 3+ competing navigation concepts in one column.
- **Workspace identity is fabricated** (D-001/D-002): 3 demo workspaces, fake path `/workspace/keelway`, fake branch `feat/unified-dev-app` on a non-git workspace. This is the *header* of the product — the thing every screen repeats — and none of it is real.
- **Status bar**: ~10 elements: runtime, branch, model, Record #N, "chain verified", vault, alerts, logs, ⌘K, "Offline (setting)", "sent: unmeasured", "No counter yet". Dense, jargon-forward, internally contradictory (offline vs "Egress open", D-011; unmeasured counters, D-018).
- **Chat route duplicates the IDE composer** (D-016).

## 3. Home

Metrics+alerts dashboard ("LIVE PLATFORM"): attention count, running sessions, agents, egress; NEEDS ATTENTION card with the mislabeled `devops-sre` hold (D-007); SOVEREIGNTY card contradicting offline state (D-011); RECORD LEDGER card (real). **Zero actionable starting points** — no New Session, Open Repo, Clone, Connect GitHub, Resume Work, or Recent Projects. This is the clearest expression of the brief's core complaint: infrastructure status where a "start working" surface should be.

## 4. IDE / agent workspace (primary surface)

- Composer is real: objective → "Plan run" → **live run** `task_…` with real flight-tape events (`plan_initialized`, `tool:list_dir` executed in 0.58ms).
- **But execution is fully manual** (D-013): a 4-step plan never advances without the user choosing a tool + raw JSON args and clicking "Run step" each time; the plan counter stays "0/4" regardless. For the target customer this reads as broken.
- Bosun companion: "Draft" → indefinite "Running", zero recorded events, no timeout/error (D-014) — the most visible "indefinite loading" defect.
- Status desync: workspace "Running now" vs queue "Queued" vs session `idle` (D-015).
- Approvals queue works mechanically, but ships with a fabricated pending approval (D-003) that can be "approved" — fake governance on a real gate.
- Positives: "⌘↵ sends prompt only · never approves pending P-10 gates", honest "Estimates are labeled estimates" pre-flight strip, real review/logs affordances.

## 5. Agents

Real `keelway.agent/v1` manifests (12, matching the DB table) — but presented as a **manifest console**: digests, tiers, grants counts, per-agent model routes, plus provider-wire-format normalizers and a "self-healing root-causer" panel in the same scroll. This is admin surface, not an agent experience — no "describe a task → assign agent → run" flow (brief §7). devops-sre's "Needs approval" is a manifest state, mis-surfaced as a live gate on Home (D-007).

## 6. Project Manager & Product

Mechanically competent (filters, kanban/list toggle, create-issue form, RICE calculator) — but populated entirely by **frontend fixtures**: Sprint 14, "v1.1 Unified GA", KEEL-101..103, PRD-101 (D-005). A new user's real project data would collide with demo rows. These views should render empty states and real workspace-derived issues.

## 7. Automation

The KFlow studio is genuinely impressive — SVG DAG topology, bidirectional AST-synced Python/TS editor, per-node P-10 locks. **But it presents raw Python AST editing as the primary authoring model** — exactly what the brief says the ordinary customer must never need (§8). Needs: templates, NL authoring, trigger/scheduling UX, run history (the DAG engine + catalog from WS-L already exists server-side — the UI doesn't use it).

## 8. Marketplace

Two layers: KHub air-gapped registry (real — 22 verified skill bundles, real digests) and a "Verified Packages" catalog (fixture data). Problems: **sha256 digest is the headline of every card** (brief §9's exact complaint), and publisher-tier filters ("85/15", "80/20") imply a revenue program with zero third-party publishers (D-012). No install/config/permission-review flow visible at first pass.

## 9. Security

Real and rich: retention policy, compliance evaluator, live scanner (**verified real** — blocked `curl|sh` + `sk-live-`), OIDC/SCIM panel, dual-human quorum, encrypted vault. But undermined by: self-asserted "Score: 100%" contradicted by actual SC-7 4/5 (D-010), "OIDC + PKCE Active" with zero providers (D-009), and prefilled demo values (`alice@keelway.local`, `prop-prod-deploy-001`).

## 10. Operations

Worst epistemic violations per line: `dailyUsed = 42_000` constant, literal "TTFT p50: 148 ms" / "99.96%" strings presented as telemetry (D-006), "Active Tier · Pro" vs real `COMMUNITY` (D-008), plus a pricing simulator and co-harness/CI-gate demos in the same view. Also: "MiroFish 5-persona pricing check" is a market-simulation toy in a customer surface.

## 11. Documentation

Real KBrain memory-graph panel (scoped ACL, DLP guard, BM25+3-gram search) — but it's a **substrate demo, not documentation**: a "Help center" that opens on memory-fact recording forms. The 9-stage SDLC timeline and doc guides are fixture content.

## 12. No-Code Builder

Template blueprints → "Generate Project Blueprint" — claims to fast-prototype PRDs/issues/KFlow DAGs into the workspace. Whether it writes real entities needs verification (open probes). The concept belongs merged into Workflows per the new IA.

## 13. Files / Record / Settings (rail tabs)

- **Files**: honest empty editor, diff modes, VS Code disabled — clean.
- **Record**: **genuinely excellent** — real hash-chained ledger, "Verify chain" performs live verification (6 entries, no gaps), filters. The product's soul; should be "Session Activity" contextual, not a top destination.
- **Settings**: real standing-rules, immutable invariants, manifest registry — the best-organized surface in the app; enterprise admin belongs here, not in the main nav.

## 14. Cross-cutting themes

1. **Fixture layer**: `appStateHelpers.ts` (INITIAL_TASKS/PROPOSALS), `platformData.ts` (issues, PRDs, packages, deployments, guides), `platformRuntimeApi.ts` (workspaces, SSE-fabricated run). ~430 lines of `platformData.ts` alone. Delete-and-bind, not restyle.
2. **Jargon density**: P-10, Merkle head, SC-7, 4D routing, flight tape, WORM, seatbelt, AST spans — all correct internally, none translated for customers (brief §10 supplies the glossary).
3. **No empty-state philosophy**: every surface fabricates fullness instead of teaching.
4. **Duplicated surfaces**: Chat=IDE; 3 nav systems; Agents view contains 4 sub-apps.
5. **Contradictions**: offline↔egress-open, community↔Pro, compliant↔100%.
6. **What competitors do better**: Devin/Linear/Cursor lead with the *task* (start working in 1 click) and expose governance contextually; Keelway leads with the *platform*.

## 15. Audit scorecard vs release criteria (brief §21)

| Criterion | Verdict |
|---|---|
| New user understands product without studying architecture | **Fail** — jargon + fixture layer |
| Primary coding workflow genuinely operational | **Fail** — manual step executor (D-013); Bosun stalls (D-014) |
| Navigation coherent/predictable | **Fail** — 3 nav systems, 12 sibling views, dup routes |
| Users can see what agents are doing | Partial — live tape exists, buried |
| Inspect/review real changes | Partial — Files/diff real, unpopulated |
| Security & approvals effective | **At risk** — fabricable approvals (D-003) + forgeable receipts (D-004) |
| No indefinite loading | **Fail** — Bosun (D-014) |
| Enabled controls perform real actions | Mixed — many real, several cosmetic/seeded |
| Customer claims match verified function | **Fail** — fabricated metrics/identities |
| Honest limitation docs | This doc + register |
