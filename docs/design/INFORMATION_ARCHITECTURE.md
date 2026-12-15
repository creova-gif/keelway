# INFORMATION ARCHITECTURE — Keelway Product Reconstruction

**Principle**: organize around customer jobs, not backend subsystems. Today's 12 sibling views map 1:1 to internal services; the new IA maps to what a developer comes to do.

## Proposed primary nav (6 destinations)

```
Home  ·  Sessions  ·  Projects  ·  Workflows  ·  Extensions  ·  Settings
                        │
        ┌───────────────┴───────────────────┐
        │  Contextual (inside surfaces):    │
        │  Trust & Security, Activity,      │
        │  Admin — reached from context,    │
        │  not the primary rail             │
        └───────────────────────────────────┘
```

| Destination | Job | Absorbs today |
|---|---|---|
| **Home** | Start work now: new session, open/clone repo, resume recent, pending approvals, connect GitHub, pick model | current Home (metrics demoted to a status chip + details) |
| **Sessions** | See what agents are doing; drive/approve/compare; review diffs; re-run | IDE, Chat, Agents runtime surface, task queue, approvals, Bosun |
| **Projects** | Repos, issues, sprints, PRDs — one planning surface | Project Manager + Product (merged; fixtures removed) |
| **Workflows** | Automate: templates → NL → visual DAG → schedules, run history | Automation (KFlow studio becomes "Advanced editor"), No-Code Builder |
| **Extensions** | Discover/install/configure skills, agents, MCP, packs w/ permission review | Marketplace (digests → "Verification" tab) |
| **Settings** | Model, appearance, network, workspace, keyboard, plan | existing rail Settings |

## Contextual enterprise/admin surfaces
Reached from Settings or object context — never primary nav:
- **Trust & Security** ← Security view (posture, compliance eval, vault, retention, SCIM/quorum)
- **Activity / Audit Record** ← Record tab (hash-chained ledger; contextualized per session too)
- **Admin** ← Operations (deployments, quota, runner health, co-harness), OIDC/SCIM, billing/entitlements
- **Advanced** ← manifest registry, wire-format tools, self-healing panels, KFlow AST editor

## Terminology translation (customer-facing)
| Internal | Customer-facing |
|---|---|
| P-10 Gate | Approval required (policy in details) |
| Flight tape / Record | Session activity · Audit record |
| 4D Routing | Automatic model selection |
| Cedar policies | Access rules |
| Merkle head/chain verified | Verified history (hash in details) |
| Manifest digest | Package signature (details) |
| Lifecycle agents | Agents (specialized) |
| Bosun | Keelway assistant (or drop the mascot name in chrome) |

## Old route → new route map
`?view=` params stay parseable; deprecated views redirect to their new home with a one-time "moved" notice.

| Old | New |
|---|---|
| `view=home` | Home (rebuilt) |
| `view=ide`, `view=chat` | Sessions (chat merges into session workspace) |
| `view=agents` | Sessions → agent picker; catalog → Settings → Agents (advanced) |
| `view=pm`, `view=product` | Projects (issues + PRDs tabs) |
| `view=automation`, `view=nocode` | Workflows (studio = Advanced mode) |
| `view=marketplace` | Extensions |
| `view=security` | Settings → Trust & Security (also linked from approval cards, sovereignty chips) |
| `view=docs` | Help (real help center; KBrain panel → Settings → Memory, advanced) |
| `view=operations` | Settings → Admin (quota/SLOs become *real* telemetry) |
| rail `section=record` | Activity — global in Settings + per-session tab |
| rail `section=files` | inside Session workspace (right panel) |
| rail `section=tasks` | Sessions list |
| rail `section=settings` | Settings |

## Session workspace layout (the one place work happens)

```
┌──────────────────────────────────────────────────────────┐
│ sidebar          │ main conversation          │ context  │
│ · workspace      │ · agent replies + plan     │ · files  │
│ · + New session  │ · tool activity summaries  │ · diff   │
│ · sessions list  │ · approvals inline         │ · tests  │
│ · repo/branch    │ · composer (model ▾)       │ · term.  │
│ · search         │                            │ · audit  │
└──────────────────────────────────────────────────────────┘
```
Right panel = contextual tabs (Files, Diff, Terminal, Tests, Activity). Collapsible/resizable; preferences persist. Nothing forces leaving this shell to finish a coding task.

## Experience tiers (brief §11)
- **Beginner**: guided onboarding (exists — extend with repo connect + first real task), defaults everywhere.
- **Professional**: parallel sessions, model routing, worktrees, terminal, diff review, custom agents, workflows.
- **Enterprise**: Settings → Admin + Trust & Security (SSO/SCIM, RBAC, policies, retention, audit evidence, cost). Security enforcement identical across tiers.
