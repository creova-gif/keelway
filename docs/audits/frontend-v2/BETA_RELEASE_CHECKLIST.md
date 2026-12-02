# v1.0 Release Checklist — Frontend V2 Gates

> Program V2.0 deliverable · 2026-12-14 · Maps §22 release-acceptance gates to verified status.
> Reframed from "beta" to v1.0 per ADR-0049 (full product: desktop + cloud webapp, local-first).
> Legend: ✅ evidenced · ⚠️ partial · ❌ not met · ➖ not applicable to this surface.

## §22 gates

| Gate | Status | Evidence / gap |
|---|---|---|
| All P0 issues resolved | ✅ | APP-103/104/105 (zero-demo), SEC-068 (token-in-URL), SEC-069 (WS ticket auth) shipped + live-verified; see CURRENT_STATE_AUDIT D1–D9 dispositions |
| Core agent workflows pass real E2E tests | ⚠️ | Playwright suite landed (APP-110/PR #403): launch → queue → run → P-10 approve → receipt, all real UI+API; CI wiring + broader specs pending |
| No fake production data or simulated execution | ✅ | All `INITIAL_*` fixtures `MODE==="test"`-gated; NO_DEMO_VERIFICATION traceability matrix clean for remediated surfaces |
| Shipped controls have functional backend connections | ⚠️ | Traceability matrix: most ✅; session share/handoff UI, dependency graph, metering absent (documented gaps, controls hidden/labeled) |
| Tasks workspace usable and accessible | ⚠️ | Usable ✅ (queue→detail→tabs→inspector→P-10 all live-verified); a11y ✅ automated (vitest axe + real-browser axe 0 violations post-APP-109); VoiceOver manual pass outstanding |
| Typography readable and scalable | ⚠️ | Inter + JetBrains Mono per Paper; contrast ✅ verified live (APP-109); no user font-scaling test |
| Major routes follow approved design system | ⚠️ | 25.2/25.3 ✅; ~22 other artboards pending (UX_AUDIT); accent conflict resolved — ADR-0050 ratifies brass `#C9A45C` (teal retired except legacy icon dot) |
| Authentication and local runtime boundaries secure | ✅ | SEC-068 session exchange; cookie auth; path allowlists; air-gap fail-closed; residual mediums documented in SECURITY_REVIEW |
| Critical/high a11y findings addressed | ⚠️ | Automated ✅ — vitest axe (207 tests) + real-browser axe 0 violations on all 15 views (APP-109); VoiceOver manual pass still outstanding |
| No unresolved critical security vulnerabilities | ✅ | Token-in-URL remediated; no known criticals; mediums queued |
| Installation works on every advertised platform | ❌ | Web/CLI ✅; **desktop committed as v1.0 deliverable** (ADR-0049) but bundling/signing/sidecar lifecycle still undone (DESKTOP_PACKAGING); don't advertise until shipped |
| Documentation matches actual implementation | ⚠️ | This doc set + task docs current; accent conflict resolved via ADR-0050 (DESIGN.md §1/§7 teal text still drifted — flagged in TOKENS.md naming debt); some platform views still ahead of docs |
| Known limitations publicly and accurately disclosed | ✅ | Every gap above is labeled in-product ("not tracked", "no endpoint") or in these docs |

## Pre-release work queue (priority order, v1.0 per ADR-0049)

1. **VoiceOver pass** — manual screen-reader walkthrough of queue → detail → P-10 approval (automated axe now fully green incl. real-browser contrast — APP-109)
2. ~~**E2E suite**~~ — ✅ done (APP-110, PR #403); follow-ups: CI wiring, more specs (queue filters, tabs, resume)
3. ~~**Accent reconciliation ADR**~~ — ✅ done (ADR-0050: brass `#C9A45C` canonical; teal retired except legacy BrandMark icon dot)
4. ~~**WS auth hardening**~~ — ✅ done (SEC-069, PR #406): single-use 60s `wst_` tickets via `POST /v1/auth/ws-ticket`; WS connect sends `?ticket=` or no query; `?token=` fallback eliminated client-side
5. **Desktop packaging execution** — ADR-0049 makes desktop a committed v1.0 deliverable: Tauri bundling, signing, sidecar lifecycle (DESKTOP_PACKAGING gaps)
6. **Cloud webapp surface (Mode B/C)** — sign-in/out webapp consuming cloud services; sequencing per PRODUCT_OPERATING_MODES
7. **Competitive benchmark harness** — published comparison vs agentic IDEs / local model runners / sovereign AI platforms (ADR-0049 gate)
8. **Remaining Paper artboards** — ~22 views, §13 onboarding next per UX_AUDIT
9. **Performance lab run** — Lighthouse on the verify stack; queue poll → SSE

## Beta claim guidance

**Supportable today**: local-first sovereign agentic IDE — web-served, CLI-launched, with governed agent runs, verifiable receipts, and honest state.

**Not yet supportable**: desktop app, marketplace, multi-tenant, visual-regression-tested UI, full a11y conformance.
