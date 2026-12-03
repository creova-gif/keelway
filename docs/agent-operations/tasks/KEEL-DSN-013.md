# KEEL-DSN-013 — §8 screen inventory + priority screen batch (Paper 25.4–25.10)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `docs/brand-v2-screens-batch2`
- **Paper source**: file `01M7T488WTKN3AQNQ2K9DB40TN`, page `25 - Screens V2` (p-O-0)

## Objective

V2.0 prompt §8 — audit all routes and design every implemented or approved future screen. Deliverable this slice: consolidated screen inventory + first batch of hi-fi artboards for priority screens not yet covered.

## What changed

| Deliverable | Location |
|---|---|
| Screen inventory — all 30 §8 screens classified LIVE / DESIGNED / SPEC / MISSING with implementation mapping and priority order | `docs/design/SCREEN_INVENTORY_V2.md` |
| Paper artboard 25.4 — First launch & onboarding (J1) | `5GF-0` |
| Paper artboard 25.5 — Agent creation wizard (J7) | `5HS-0` |
| Paper artboard 25.6 — Model & provider config (J5) | `5JD-0` |
| Paper artboard 25.7 — Agent sessions (J3/J4) | `5L3-0` |
| Paper artboard 25.8 — Multi-agent orchestration | `5MY-0` |
| Paper artboard 25.9 — Approval queue / P-10 inbox (J4) | `5OE-0` |
| Paper artboard 25.10 — Logs & traces (J4) | `5QG-0` |

## Design decisions

- **Provider cards state egress posture before connect** — air-gap-safe vs allowlist vs self-hosted is labeled on the card, matching the fail-closed Cedar posture; the UI never offers what policy will deny.
- **Routing policy is explicit and pinned** — planner/reasoning/escalation tiers shown; in-flight runs keep their pinned model; air-gap hard rule for sensitive tasks.
- **Sessions link to tasks honestly** — ad-hoc Q&A sessions show "no receipts — Q&A only" rather than implying governance coverage.
- **Orchestration shows grant caps, not just edges** — children inherit strict subsets; a denied delegation is itself a receipt.
- **P-10 queue is per-decision with risk tiers** — approve-once / approve-for-session / deny; no bulk approve; keyboard map documented (j/k/a/s/d/v).
- **Logs are receipt-joined** — every row links to its sha-256 receipt; secrets/PII redacted at write time; chain verification surfaced as a first-class row.

## Verification

- Inventory grounded in `PlatformViewId` (12 views), `RailSection`, `TaskStatus`, `NoCodeBuilderView.tsx`, existing Paper pages 10–19 + 23–25.
- Paper: 7 new artboards on page p-O-0; all node trees returned successfully.
- Docs-only diff; no code paths touched.

## Files

- `docs/design/SCREEN_INVENTORY_V2.md` (new)

## Next

- Remaining §8 screens per inventory priority: agent command center/registry, workflow editor, tools & MCP, skills, marketplace, schedules, cost monitoring, audit history, runtime health, settings, notifications, help, error recovery, update experience, account
- §10–11 website ecosystem + CLI/desktop surfaces
- §12–13 a11y annotations + implementation handoff
