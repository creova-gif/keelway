# Frontier Baseline Audit — UI/UX Program Phase 0

> **Status**: Phase 0 baseline (2026-12-01) · program: `KEELWAY_FRONTIER_UIUX_MASTER_PROMPT.md`
> **Scope**: capability matrix per surface — live-and-tested / coded-but-untested / documented-only / designed-only / missing / blocked.
> **Primary evidence**: `docs/design/SCREEN_INVENTORY.md` (verified live 2026-11-22 on isolated stack), `docs/design/COMPLETENESS_AUDIT.md`, `docs/design/DESIGN_PROGRAM.md`, PR-verified merges through `8d5587c`.

## 1. Executive state summary

| Dimension | Verified state |
|---|---|
| Design coverage | **High for shipped surfaces** — every shipped screen has a Paper artboard (pages 01–22). Gaps concentrate in *new frontier surfaces* (governance console, monitoring room, offline/trust-state family, TUI, distribution, enterprise operator) |
| Implementation | 12 `PlatformViewId`s (`dev-app/src/lib/types.ts`), 20+ platform panels, Tauri 2 shell compiles + spawns sidecar (KEEL-PROD-044 sprint 02) |
| Token parity | `tokens.json` ↔ `tokens.css` parity **gated in CI** (`design-token-check`, PR #361) |
| Companion (Bosun) | Fully shipped P0–P5 + P3 WAAPI gesture (PRs #356–#362); Paper artboards A–F on page 22 |
| Beta readiness | Mode-A ~90–95% verified (licence ceremony live, intake pipeline live-verified in prod, Ollama E2E, outage sim) |
| Blocked | MOB-006 physical iPhone; paid cloud-service decision; pricing validation — all founder-gated |

## 2. Capability matrix — frontier screen categories (master prompt §Phase 2)

| Category | Status | Evidence / gap |
|---|---|---|
| A. Website | **live-and-tested** | `web-next/` ~20 routes on Vercel; Paper pages 01/03/09 artboarded; parity sweep vs live deploy pending |
| B. Desktop setup / first-run | **coded-but-untested (partial)** | Tauri shell verified compile+spawn; onboarding modal in dev-app; installer-trust/readme surfaces **designed-only** (19.4); no packaged DMG yet |
| C. Desktop core (Control Room etc.) | **mixed** | Home overview = 12th view (APP-087, implemented); agent profile/builder implemented; **dedicated Control Room, parallel run grid, worktree view = designed-only or missing** |
| D. Agent governance | **coded-but-untested** | P-10 card shipped+artboarded (18.1); Settings·Permissions/Models/Governance panels shipped+artboarded (17.2–17.4); **unified governance console, secret broker, kill switch, incident replay, provenance explain = missing as coherent surface** |
| E. Workflow design (KFlow) | **coded-but-untested** | `NoCodeBuilderView`, `CyclicKflowAndAutopilotPanel`, `BidirectionalKflowStudioPanel` shipped; artboard 12.6 + 18.4a partial; **canvas debug/replay/branch states = designed-only** |
| F. Monitoring | **coded-but-untested** | `SiemAndObservabilityPanel`, `FlightTapeDebuggerPanel`, `QuotaAndPricingSimulatorPanel`, ops view shipped; artboard 12.2 partial; **unified monitoring room (HW/model routing/cost/tape timeline) = missing** |
| G. Offline / trust states | **designed-only (partial)** | State matrix 18.4e covers render contract; egress/air-gap verified live (Mode-A); **per-state family artboards (air-gapped, disk full, crashed sidecar, stale trace…) = missing** |
| H. CLI/TUI | **live-and-tested (partial)** | `cli.py` shipped + page 06 artboards; gateway CLI `companion` subcommand shipped (PR #37); **interactive TUI = absent by design** (master prompt: optional; CI must work without TTY — current posture complies) |
| I. Distribution | **blocked/partial** | Tauri targets declared (nsis/deb/appimage); **no signed/notarized artifacts, no update channel, no clean-VM matrix** — founder gates (certs, key custody) |
| J. Enterprise operator | **designed-only** | `EnterpriseIdentityAndQuorumPanel` shipped; licence tiers live post-ceremony; **policy package / evidence room / offline licensing UX = missing** |

## 3. Claim-to-code discrepancies (verified)

- ~~README "5-tier pricing" + "TUI" claims~~ — **fixed** (PR #218, #327-era audits).
- Website v3 → `web-next/` migration: Paper marketing artboards predate rebuild — **parity sweep pending** (Phase 6).
- `keelway companion` exists in gateway CLI but dev-app `BosunAscii` state names are a superset (16 vs 8) — **mapping documented** in Paper F; CLI exposes the 8 transport-relevant states only.
- Vault db-path leak on isolated launches — **fixed** (PR #324, `KEELWAY_STATE_DIR` precedence).
- BYOM invalid-key masked as `model_unavailable` — **fixed** (PR #331, `authentication_failed` category).

## 4. Install & setup flow status (verified)

- `install.sh` → venv + `~/.local/bin/keelway`: **11.6s** clean-container (python:3.11-slim bench, PR #331).
- `keelway doctor`: 300ms, DEGRADED only on absent model providers — honest.
- Onboarding resume: `keelway.onboarded` persists only on completion — verified.
- Desktop: Tauri sidecar spawn + health-gate + token verified; **DMG/signing/notarization = founder-gated** (certificates, Apple dev account).

## 5. Console/network exceptions & broken flows

- No standing egress by default verified (egress inventory: single loopback LISTEN, zero outbound — PR #324 session).
- Cloud-outage sim: Mode-A + local inference fully green under dead `HTTPS_PROXY`.
- Known UX debt: BYOM key errors now surface correctly post-#331; entitlement gating is storage/CLI-level not request-path (documented, acceptable until paid features ship).

## 6. Blockers requiring founder action

1. MOB-006 physical iPhone pass.
2. Apple/Windows code-signing certs + notarization credentials (Phase 7).
3. First paid cloud service decision (recommendation on file: hosted inference).
4. Pricing validation with developers.
5. Visual QA pass on Paper artboards A–F + new frontier boards (screenshots not machine-verifiable in-session).

## 7. Phase-2 design priority order (recommended)

1. **Control Room / Home depth** — extend implemented 12th view into the canonical "live system + next actions" surface.
2. **Agent governance console** — unify P-10, secrets, egress, kill switch, replay into one surface (biggest honesty-differentiator gap).
3. **Monitoring room** — tape timeline + model routing + cost ledger in one view.
4. **Offline/trust-state family** — artboard the 18.4e contract per state.
5. **Workflow canvas states** — KFlow debug/replay/branch.
6. **TUI spec** — doc-first (`docs/cli/TUI_SPEC.md`), optional per prompt.
7. **Distribution surfaces** — design now, implement post-certificates.

## 4. Paper index — page 23 "Frontier Screens" (`p-M-0`)

Hi-fi 1440×900 artboards, Maritime Instrument tokens, grounded in verified runtime semantics (TaskState, Cedar tiers, P-10 nonce gates, sha-256 receipt tape, air-gap posture). Bosun appears per-screen in the state the screen actually depicts.

| Artboard | Covers audit row | Node |
|---|---|---|
| 23.1 Control Room | C — desktop core | `4HC-0` |
| 23.2 Agent Governance | D — governance console | `4HD-0` |
| 23.3 Monitoring Room | F — observability | `4HE-0` |
| 23.4 Offline & Trust States | G — trust-state family | `4HF-0` |
| 23.5 Workflow Canvas | E — KFlow canvas | `4HG-0` |
| 23.6 Parallel Runs | C — run grid | `4RF-0` |
| 23.7 Workspace & Worktrees | C/E — isolation view | `4RG-0` |
| 23.8 Incident Replay | F/D — provenance + replay | `4RH-0` |
| 23.9 Agent Builder | D — grant ceiling / dry-run | `4RI-0` |

Caveat: no visual QA pass — `get_screenshot` output is not renderable in-session; artboards are spec-faithful.
