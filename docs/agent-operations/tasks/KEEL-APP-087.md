# KEEL-APP-087 — Home · Overview dashboard (artboard 12.8)

## Status: COMPLETED

Implements the owner-signed-off 2026-11-23 decision: a Home surface sitting
above IDE in the rail, surfacing attention-required items/gates/cost across
every view.

- `PlatformViewId` += `"home"` (12th view, first in rail — above IDE per 12.8);
  PLATFORM_VIEWS, CommandPalette command, GoldenThreadJourneyBar stage map
  (home → plan_import, the entry stage), `resolveMainAriaLabel` updated
- `HomeOverviewView.tsx`: hydration badge (live/example/loading — honest
  disclosure), StatCard grid (attention / running sessions / agents active /
  cloud egress calls), "Needs attention" list (P-10 gates → jump-to-approval,
  failed sessions → open in Chat, drifted rules + gated agents → jump),
  sovereignty card (air-gap state + SC-7 check counts), record-ledger card
  (Merkle head + jump); reuses EmptyState/StatCard KDS primitives
- README/fixtures/skill renamed "Unified 11-View" → "12-View" per the
  naming-update requirement carried from 12.11
- Remaining signed-off queue: agent profile (12.9), agent builder (12.10)

Evidence: tsc clean; unified-12view suite 10/10; full dev-app 135/135.
