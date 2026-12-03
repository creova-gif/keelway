# KEEL-APP-116 — Operator Help Center (artboard 25.21, traceability backlog #9d)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `feature/keel-app-116-help-center`
- **Design source**: Paper artboard **25.21 — Help / operator documentation** (page 25, `p-O-0`), `IMPLEMENTATION_TRACEABILITY.md` §2 row "25.21 Help/docs" + §3 item 9

## Objective

Add the task-first help browser from 25.21 — "find the right procedure before you touch the runtime" — as the default surface of the Documentation view, keeping the existing Diataxis Markdown studio behind a tab.

## What changed

| File | Change |
|---|---|
| `dev-app/src/components/platform/OperatorHelpCenter.tsx` | **New** (~450 lines). `HELP_GUIDES` — 10 curated, honest guides across the artboard's four sections (Getting started / Governance / Operations / Security), each describing shipped behavior only. Search across title/summary/section/body, quick-topic chips (First run / P-10 approvals / Air-gap setup / Receipts explained), sectioned index nav, reader pane (shared markdown renderer, leading H1 stripped to avoid duplicate title), keyboard-shortcut reference table (only real bindings), and a **Report issue** card that builds a local diagnostic JSON bundle (counts + public digests, explicit redaction note, preview/cancel/download). |
| `dev-app/src/components/platform/markdownPreview.tsx` | **New** — `renderMarkdownPreview` extracted verbatim from `DocumentationWorkspaceView` so both surfaces share one renderer (avoids a circular import). |
| `dev-app/src/components/platform/DocumentationWorkspaceView.tsx` | New **Help center / Docs studio** tab group; Help is the default surface per 25.21. `KBrainMemoryGraphPanel` renders unconditionally (knowledge surface relevant to both modes). All studio behavior (quadrant filters, editor, PRD sync, SDLC grid) unchanged behind the studio tab. |
| `dev-app/src/__tests__/operator-help-center.test.tsx` | **New** — 4 tests: index/sections/guides + axe, search filtering + quick-topic selection, honest empty state, real-shortcut table + redacted bundle preview/cancel. |
| `dev-app/src/__tests__/unified-10view-platform.test.tsx` | Documentation step now asserts the Help center default, then switches to Docs studio before exercising the Markdown editor. |
| `core/dev_app_dist/` | Rebuilt via `npm run build`. |

## Design decisions

- **Help-first default**: 25.21 frames this surface as operator documentation, not an authoring tool — the studio remains one click away and all `?view=docs` deep links still land correctly.
- **Honest guide content**: every guide describes verified shipped behavior (pairing ceremony, P-10 tiers, air-gap fail-closed, offline UNVERIFIED labeling, vault/doctor, redaction, signed-pack scanning). No invented DOC-xxx runbook IDs — entries carry semantic `guide-*` ids.
- **Real shortcuts only**: the reference table lists bindings that exist in `DevAppShell`/`CommandPalette`/queue views (⌘K, F6, ⌘1–3, ⌘J, ⌘⇧A/R, j/k/Enter/a/s/d, Esc) — no aspirational chords.
- **Diagnostic bundle is local and honest**: generated client-side with an explicit "secrets/PII/paths never included" note; labeled a local reference, not a server-issued ticket.

## Verification

- `npx tsc --noEmit`: clean
- `npx vitest run src/__tests__/operator-help-center.test.tsx`: 4/4 pass (incl. axe WCAG 2.2 AA)
- `npx vitest run` (full suite): **268/268 pass** (40 files)
- `npm run build`: success; dist rebuilt

## Known risks / notes

- Guide bodies are curated constants — they can drift from shipped behavior over time; the honest-state rule is that they only describe verified features.
- `renderMarkdownPreview` is a minimal renderer (headings/lists/code/paragraphs); help bodies are authored to that subset.
