# KEEL-APP-108 — Unified status bar (APP_SHELL_V2 §1/§3, traceability backlog #2)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-01
- **Branch**: `feature/keel-app-108-status-bar`
- **Design source**: `docs/design/APP_SHELL_V2.md` §1 (status bar region) + §3 (one connectivity truth), `IMPLEMENTATION_TRACEABILITY.md` §3 item 2

## Objective

Consolidate scattered connectivity/runtime signals into the single bottom status bar: runtime health dot + label, receipt-chain integrity state, active-run count, ⌘K hint, and a Bosun mini glyph — all derived from real signals, never fabricated.

## What changed

| File | Change |
|---|---|
| `dev-app/src/lib/api.ts` | `RuntimeHealthInfo` + `fetchRuntimeHealth()` — raw `GET /health` probe (root endpoint, unauthenticated by design, intentionally outside the `/v1/*` guarded client). Returns `null` on unreachable/bad shape; test-offline mode returns the demo-ok payload per codebase fallback convention |
| `dev-app/src/components/screens/BosunAscii.tsx` | `bosunGlyph(state)` export — single-cell aperture glyph for compact surfaces |
| `dev-app/src/components/shell/DevAppShell.tsx` | Status bar additions: runtime dot + label (`checking`/`ok`/`degraded`/`unreachable`, polled 30s + on `online`), `chain <state>` chip wired to real `verifyAuditChain()` (click re-verifies; `broken` renders danger), `N running` count from sidebar task states, Bosun mini glyph (`awaiting_approval`/`running`/`offline` only — never a false idle), ⌘K button (distinct `aria-label="Command palette"` to avoid collision with rail button) |
| `dev-app/src/__tests__/shell-and-palette.test.tsx` | +2 tests: full status bar content + palette callback; unreachable runtime → honest "runtime unreachable" + Bosun `offline` |
| `core/dev_app_dist/` | Rebuilt (`npm run build`) |

## Design decisions

- **Honest-state contract**: the Bosun mini glyph only renders for states derivable at shell level — transport unreachability → `offline`, sidebar `needs_approval`/`running` tasks → `awaiting_approval`/`running`. Live-run detail states (planning, verifying, …) are never claimed because no run polling happens in the shell; `null` renders nothing rather than a false "idle".
- **Chain chip is a button**: shows last verified state (`verified`/`broken`/`checking`/`unverified`/`idle`→"unverified") and re-verifies `GET /v1/audit/verify` on click — no background polling of a full-chain walk.
- **Health probe is silent**: failures set the dot state only; they do not inject `ApiRequestError` (a 30s probe must not spam the error channel — real user actions still surface errors normally).
- **Mobile companion unchanged**: status bar remains desktop-only (`effectiveMobileCompanion` gate preserved); companion nav covers mobile.

## Verification

- `npx tsc --noEmit`: clean
- `npx vitest run`: full suite green (214 tests; the one regression — duplicate "Open command palette" accessible name — fixed by renaming the status-bar button to "Command palette")
- `npm run build`: success; dist rebuilt

## Known risks / notes

- Vault state from the traceability row ("runtime/provider/vault") is partially covered: provider = egress block (existing), runtime = new health dot, vault = not yet surfaced (vault secrets list requires workspace + RBAC context; deferred — noted for a follow-up slice).
- Health poll interval is 30s; `degraded` (reachable but `database_connected:false`) is shown distinctly from `unreachable`.
- Execution panel (traceability row above this one) remains a separate backlog item.

## Next

- `IMPLEMENTATION_TRACEABILITY.md` §3 item 3: P-10 approval queue view (artboard 25.9)
- Optional: surface vault seal status in the status bar once a cheap vault-health endpoint exists
