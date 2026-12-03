# V3 P0 — Functional-Integrity Baseline Findings

**Date**: 2026-12-02 · **Agent**: Devin · **Program**: KEEL-V3-001 · **Branch**: `fix/v3-p0-filesystem` (PR #411)

Audit of the six defects named in the owner directive, verified against
source + the packaged `keelway-runtime` binary (not just screenshots).

## Fixed this slice

| # | Symptom | Root cause | Fix |
|---|---|---|---|
| 1 | File-tree "decoding errors" / blank tree | `WorkspaceFilesystem.get_file_tree` treated sockets/FIFOs/devices/broken symlinks as directories → `iterdir()` → `NotADirectoryError` → **HTTP 500** on `/v1/files/tree` and `/v1/workspace`. Reproduced live: any `*.sock` in workspace root kills the endpoint. | Skip non-regular entries (`is_dir() or is_file()` guard). `core/storage/workspace_fs.py` |
| 2 | File-content 404s | `git status --porcelain` emits **repo-root-relative** paths. Workspace rooted at a repo subdirectory → every git-derived path failed `/v1/files/content` resolution. | Paths relativized to workspace root via `git rev-parse --show-toplevel`; out-of-root files skipped; collapsed untracked-dir entries (`path/`) skipped. |
| 3 | Marketplace loading states | `MarketplaceWorkspaceView` had **zero** loading/empty/error UI — blank grid during hydration, on empty catalog, and when the runtime didn't hydrate. | New `hydration` prop (wired from `platformHydration`) → loading status / catalog-unavailable / empty / no-filter-match states. |
| 4 | Simulated-capability claim | Installed-package receipt asserted `SPDX License · 85/15 Creator Settlement Verified` for **every** install, including local-only toggles where no settlement ran. | Neutral `Install receipt <sha256>`. |

Tests: `pytest tests/test_workspace_fs.py tests/test_git_workflow.py` 14/14 (+3 regression tests); `tsc --noEmit` clean; platform vitest 14/14; `dev_app_dist` rebuilt.

## Audited — already honest (no change needed)

- **Simulated-model labeling**: the zero-demo campaign (APP-103/104/105) already
  gates all fixture data to `MODE==="test"`. Every simulation surface carries an
  explicit label: `simulated, zero tokens` (composer routing preflight),
  `Simulated` / `Simulated weights — not real model` badges, `SemanticBadge
  kind="simulated"`. API fallbacks (`apiFallbacks.ts`) activate **only** in test
  mode — prod throws `ApiRequestError` and surfaces it via `noteApiError`.
- **Install/publish flows** hit real endpoints (`/v1/platform/marketplace/*`);
  optimistic local state reverts via `connectivityNonce` rehydration on
  rejection.

## Open P0 items (next slices)

| Item | Evidence | Proposed slice |
|---|---|---|
| Typography below accessible floor | 599 hardcoded `text-[9px]`/`[10px]`/`[11px]` call sites bypass the density token system (`--font-size-ui` 0.75–0.875rem). Many are defensible mono micro-labels (Linear/Raycast pattern), but 9px content text and non-token sizes break density modes. | P1: classify call sites (content vs decorative), route content text through density tokens, set 10px floor for readable text. Belongs with design-system v3 (P2). |
| Competing nav layers | Sidebar + top bar + command palette + workspace bar + per-view tab bars coexist; no single canonical nav grammar. | P1: nav audit vs reference board (Linear/Raycast/Zed patterns), consolidate to one grammar in Paper board first. |
| Default workspace = process cwd | `_workspace_fs = WorkspaceFilesystem()` binds `Path.cwd()` at import; packaged `.app` launched from Finder gets an arbitrary root (e.g. `/`). `/v1/files/tree` on `/` is slow and meaningless. | Small backend slice: fall back to `~/.keelway/workspace` or last-registered workspace when cwd isn't a plausible project root. |
| `git status` quoted paths | Porcelain quotes paths with special chars (`"a b.py"`); emitted path keeps quotes → content lookup 404. | Backend slice: parse porcelain `-z` or unquote C-style. |
| `get_git_diff` in subdir workspaces | `git diff HEAD` run at subdir root only diffs that subtree; pathspec handling assumes workspace==repo root. | Same slice as above or defer to workspace-root normalization. |

## Notes for the Paper reference board (P1)

- Marketplace: adopt Linear/Raycast "empty catalog" + skeleton patterns;
  publisher-tier filter chips already match Geist/Linear filter grammar.
- File tree: Zed/Raycast file explorers show non-regular entries (sockets,
  devices) — our skip is correct; surface a "hidden N special files" count
  if ever needed.
