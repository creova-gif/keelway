# KEEL-APP-113 — KStack Skills Library surface (artboard 25.14, traceability backlog #9a)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `feature/keel-app-113-skills-library`
- **Design source**: Paper artboard **25.14 — Skills library** (page 25, `p-O-0`), `IMPLEMENTATION_TRACEABILITY.md` §2 row "25.14 Skills library" + §3 item 9

## Objective

Ship the first backlog-#9 surface: a real skills library backed by the KStack builtin skill catalog (`core/kstack/skills/` SKILL.md files, `GET /v1/kstack/skills`), rendered per artboard 25.14 — filterable, searchable, expandable typed contracts — with an honest source label so the UI never claims a live registry it can't reach.

## What changed

| File | Change |
|---|---|
| `dev-app/src/lib/kstackSkillsApi.ts` | **New** (~105 lines). `fetchKstackSkills()` calls `GET /v1/kstack/skills` via the same-origin guarded client; decodes `SkillDefinition.to_dict()` payloads (revoked skills filtered out, missing fields tolerated). Falls back to `bundledCatalog()` with `source: "bundled"` on any fetch/decode failure — the label in UI states which source is live. |
| `dev-app/src/lib/kstackSkillsFixture.ts` | **New**. `KSTACK_SKILLS_FIXTURE` — all 22 builtin skills (name, `kstack/<id>`, role, version, description, permissions, input/output names, digest) transcribed from the real `core/kstack/skills/*/SKILL.md` frontmatter. Used as the bundled fallback and as the test fixture. |
| `dev-app/src/components/platform/SkillsLibraryView.tsx` | **New** (~200 lines). FilterBar + SearchField + role FilterChips; skill cards (`role="article"`) showing `kstack/<id>`, role, version, permissions, input/output counts, digest; expand toggle reveals the typed contract (inputs/outputs key→description) and full digest. Honest source banner ("bundled catalog shipped with this build" vs live registry). Empty state for zero filter matches. Styled per `KHubAirgapMirrorPanel` conventions. |
| `dev-app/src/components/platform/AgentsWorkspaceView.tsx` | `agentsPane` union extended `"catalog" \| "map" \| "skills"`; pane button group now has three buttons; `agentsPane === "skills"` renders `<SkillsLibraryView />`. Catalog and `?agent=` deep links unchanged. |
| `dev-app/src/__tests__/skills-library.test.tsx` | **New** — 8 tests: full catalog render + axe WCAG 2.2 AA; search filter; role-chip filter; contract expansion (inputs/outputs/digest); honest empty state; live-registry decode path (revoked filtered); bundled fallback on 500; pane-switch reachability from AgentsWorkspaceView. |
| `core/dev_app_dist/` | Rebuilt via `npm run build`. |

## Design decisions

- **Honest sourcing**: the catalog endpoint is real (`core/api/routes.py` → `SkillDefinition.to_dict()`), but the dev-app frequently runs without the KStack backend. Rather than fake registry data, the view ships the 22-skill bundled catalog (transcribed verbatim from SKILL.md files) and labels it "bundled catalog … registry unreachable" until a live fetch succeeds. Same pattern as the marketplace's honest-state approach.
- **Pane, not route**: skills live as a third pane inside Agents workspace (alongside catalog/orchestration map) rather than a new `?view=` rail entry — matches artboard 25.14's placement in the agents surface and avoids touching `PlatformViewId`/`ROUTABLE_VIEW_IDS` routing.
- **Role chips from data**: filter chips derive from the roles actually present in the catalog (no hardcoded list to drift).

## Verification

- `npx tsc --noEmit`: clean
- `npx vitest run src/__tests__/skills-library.test.tsx`: 8/8 pass
- `npx vitest run` (full suite): **247/247 pass** (37 files)
- `npm run build`: success; dist rebuilt

## Known risks / notes

- The bundled catalog is a **snapshot** — if `core/kstack/skills/` gains skills, `kstackSkillsFixture.ts` must be re-synced (or the live registry must be reachable). A drift test could compare fixture count vs `core/kstack/skills/` directory listing; not added in this pass.
- `SkillDefinition.to_dict()` field names were decoded defensively (snake_case + tolerances) since no live registry response was captured in-session; the decode path is covered by a mocked-payload test but not a live-backend integration test.
- Marketplace/help-docs/notifications/mobile-companion surfaces remain open under backlog #9.

## Next

- Traceability §3 item 9 remainder: marketplace honest-state alignment, notification center (25.20), help/docs browser refinement, mobile companion (C3)
- Traceability §3 item 4: receipt-joined timeline — still blocked on PR #384 data layer
