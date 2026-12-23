# P4 — Enterprise UI/UX & Design System Plan

> Status: **T0/T1 APPROVED** — founder decisions recorded 2026-12-22; T2+ pending review of this deliverable set.
> Date: 2026-12-22 (revised per founder gate) · Author: Devin
> Supersedes: the first draft of this file (docs/p4-enterprise-console-plan, `66e58fb9`).
> Inputs: founder decisions 2026-12-22 (§1), Strategic Reset memo, activated reset `docs/research/keelway-reset/16` (Wedge G), merged PR #459 (`pkgs/keelway-evidence`), `docs/design/COMPONENT_INVENTORY.md`, DESIGN.md (Maritime Instrument v3).

## 1. Founder decisions (binding — 2026-12-22)

1. **Console scope — middle path approved.** The five-destination console is the enterprise interface of the evidence/verification product. Wedge G remains the primary commercial direction; the console must NOT become another general-purpose dev/PM platform. `keelway-verify` remains independently installable and usable without the console or the full runtime.
2. **KFlow/Automation — frozen** behind feature flags; source, tests, compat preserved; removed from the primary experience. No KFlow sub-tab in Runs.
3. **Approvals — dedicated destination.** Actionable approvals only where real backend authorization + identity + persistence + policy enforcement exist. Imported approval evidence stays read-only.
4. **Order:** T3 Evidence → T4 Runs → T5 Overview → T6 Approvals → T7 Environment. Evidence is the flagship and the first complete vertical slice.
5. **Design system:** retain Maritime Instrument v3, existing stack, self-hosted assets. Quartz/Sodium/Mastra/Primer/coss UI = research references, not interfaces to clone. Production-quality primitives: DataTable, Drawer, CodeBlock, DiffView, TimelineView, StateKit, RoleBadge, FormKit — each supporting loading/empty/failed/restricted/disconnected/recovery states.
6. **Architecture:** merged `keelway-evidence` (PR #459) is the authoritative verification layer. No duplicate JS verification engine or duplicate evidence storage without an ADR. Console must distinguish signature validity, signer trust, integrity verification, confinement evidence, policy evidence — **never represent missing evidence as verified.**
7. **Restrictions:** freeze PM, Product, Projects, Marketplace, No-Code Studio, standalone Chat, unrelated docs/automation work. Preserve history, no destructive changes, no new frameworks/speculative infra/fake functionality.
8. **Acceptance gates** for T0+T1 are the deliverable list in §5 — submitted for review before T2+.

## 2. Product architecture (locked)

```
Keelway = independent evidence & verification for AI agents
├── keelway-verify        CLI + signing + verification + CI gate   (core product, installable alone)
├── keelway-console       this dev-app — enterprise review & evidence inspection (P4 target)
└── keelway runtime       engine that produces governed runs + tape (existing platform)
```

Organizations can adopt `keelway-verify` without the runtime or console. The console consumes the same `keelway-evidence/v0` contract — it never owns a second verification path.

## 3. Information architecture — 5 destinations

See `docs/design/p4/IA_AND_NAV.md` for the nav spec and route map, and `FEATURE_DISPOSITION.md` for the full register. Summary:

| Destination | Purpose | Built from |
|---|---|---|
| **Overview** | Deployment health, active runs, pending approvals | Home 12.12 |
| **Runs** | Sessions, execution plans, patches, tests, results | Workspace 12.13 (queue + 3-col workspace) |
| **Approvals** | Policy decisions, risk review, human authorization | Consolidated approvals pane → first-class |
| **Evidence** | Bundles, verification verdicts, audit packages — flagship | Record ledger + `keelway-evidence` integration |
| **Environment** | Infra, models, policies, identity, deployment config | Operations + Security + Agents + Settings |

Frozen (hidden behind `VITE_KW_FROZEN_VIEWS` flag or equivalent, routes preserved, tests kept): PM, Product, Marketplace, No-Code Builder, Documentation, Automation/KFlow, standalone Chat.

## 4. Design system (T1 scope)

Retained: Maritime Instrument v3 tokens, Inter/JetBrains Mono self-hosted woff2, zero-dep posture, Radix behaviors, existing primitives (Button, EmptyState, StatCard, FilterBar, SemanticBadge, CalloutBanner).

Built in T1 (see `p4/COMPONENT_GAP_ANALYSIS.md`): DataTable, Drawer, CodeBlock, DiffView, TimelineView, StateKit (`SurfaceState` — loading/empty/failed/restricted/disconnected/recovering), RoleBadge (engineer / security-approver / infra-operator + RBAC roles), FormKit, **VerdictBadge** — added beyond the founder's list because decision #6 requires a primitive that can express signature-valid / integrity / signer-trust / confinement / policy / unverified / unsigned / missing / failed as *distinct, non-confusable* verdicts. `missing` renders hollow/outline — it can never look verified.

## 5. T0+T1 acceptance deliverables (this submission)

| Gate | File |
|---|---|
| Updated plan | this file |
| Revised nav + IA | `docs/design/p4/IA_AND_NAV.md` |
| Feature disposition register | `docs/design/p4/FEATURE_DISPOSITION.md` |
| Component inventory + gap analysis | `docs/design/p4/COMPONENT_GAP_ANALYSIS.md` |
| Evidence schema + API integration map | `docs/design/p4/EVIDENCE_SCHEMA_API_MAP.md` |
| Role + permission matrix | `docs/design/p4/ROLE_PERMISSION_MATRIX.md` |
| Design token spec | `docs/design/p4/DESIGN_TOKEN_SPEC.md` |
| Evidence workspace hi-fi design | `docs/design/p4/EVIDENCE_WORKSPACE_DESIGN.md` |
| T1 components + tests | `dev-app/src/components/ui/{DataTable,Drawer,CodeBlock,DiffView,TimelineView,StateKit,RoleBadge,FormKit,VerdictBadge}.tsx` + `src/__tests__/p4-primitives.test.tsx` |

## 6. Phased plan (revised per founder order)

- **T0 ✅** this reconciliation + deliverable docs.
- **T1** design-system primitives (in flight on `feat/p4-console-t0-t1`).
- **T2** IA consolidation: 6 groups → 5 destinations; route map; freeze flags; deep-link redirects.
- **T3 Evidence (flagship, first vertical slice):** bundle-centric workspace per `EVIDENCE_WORKSPACE_DESIGN.md`; verify via merged `keelway-evidence` path (`POST /v1/evidence/verify` or in-process equivalent — integration per `EVIDENCE_SCHEMA_API_MAP.md`); verdict ladder UI (signature → signer trust → integrity → confinement → policy); export for security review.
- **T4 Runs:** session workspace + queue + results under the Runs destination.
- **T5 Overview:** health + active runs + pending approvals + egress posture.
- **T6 Approvals:** dedicated destination; actionable only on real `/v1/*` authorization paths; imported evidence read-only.
- **T7 Environment:** infra/models/policies/identity/deployment consolidation.
- **T8 states + a11y sweep** (P0 per founder): StateKit applied to every destination; disconnected/failed/recovery coverage; axe re-audit.
- **T9 end-to-end verification + release acceptance** per the founder's 10-item DoD checklist (§7).

## 7. Release acceptance checklist (founder DoD — tracked to completion)

- [ ] Independent verification works without the console
- [ ] Evidence workspace uses genuine signed bundles
- [ ] Tampered bundles and untrusted signers are rejected
- [ ] Every primary interaction has a real backend contract
- [ ] Role-based permissions are enforced server-side
- [ ] Disconnected deployment is independently tested
- [ ] Design-system components are accessible and reusable
- [ ] Frozen functionality remains recoverable
- [ ] End-to-end tests cover success and failure states
- [ ] Documentation accurately describes capabilities and limitations

## 8. Explicit non-goals

- Console as a general-purpose dev/PM platform (founder restriction #7)
- Duplicate JS verification engine or evidence store (decision #6 — ADR required if ever proposed)
- Marketing site redesign (P5), new frameworks, hosted SaaS console
- Making `keelway-verify` depend on the console or runtime (decision #1)
