# Beta Release Checklist — Frontend V2 Gates

> Program V2.0 deliverable · 2026-12-14 · Maps §22 release-acceptance gates to verified status.
> Legend: ✅ evidenced · ⚠️ partial · ❌ not met · ➖ not applicable to this surface.

## §22 gates

| Gate | Status | Evidence / gap |
|---|---|---|
| All P0 issues resolved | ✅ | APP-103/104/105 (zero-demo), SEC-068 (token-in-URL) shipped + live-verified; see CURRENT_STATE_AUDIT D1–D9 dispositions |
| Core agent workflows pass real E2E tests | ⚠️ | Run/resume/approve path verified (unit + live drill); full E2E browser suite absent |
| No fake production data or simulated execution | ✅ | All `INITIAL_*` fixtures `MODE==="test"`-gated; NO_DEMO_VERIFICATION traceability matrix clean for remediated surfaces |
| Shipped controls have functional backend connections | ⚠️ | Traceability matrix: most ✅; session share/handoff UI, dependency graph, metering absent (documented gaps, controls hidden/labeled) |
| Tasks workspace usable and accessible | ⚠️ | Usable ✅ (queue→detail→tabs→inspector→P-10 all live-verified); a11y ⚠️ (axe-core WCAG 2.2 AA now covers all remediated surfaces — APP-108; color-contrast + VoiceOver outstanding) |
| Typography readable and scalable | ⚠️ | Inter + JetBrains Mono per Paper; no user font-scaling test; light-theme contrast unverified |
| Major routes follow approved design system | ⚠️ | 25.2/25.3 ✅; ~22 other artboards pending (UX_AUDIT); teal-vs-brass accent conflict needs ADR |
| Authentication and local runtime boundaries secure | ✅ | SEC-068 session exchange; cookie auth; path allowlists; air-gap fail-closed; residual mediums documented in SECURITY_REVIEW |
| Critical/high a11y findings addressed | ⚠️ | axe-core WCAG 2.2 AA green on all remediated surfaces (vitest, dark/light/RTL); color-contrast rule disabled in jsdom + no VoiceOver pass — real-browser audit outstanding |
| No unresolved critical security vulnerabilities | ✅ | Token-in-URL remediated; no known criticals; mediums queued |
| Installation works on every advertised platform | ❌ | Web/CLI ✅; **desktop is feasibility-only** (DESKTOP_PACKAGING); don't advertise desktop until bundled |
| Documentation matches actual implementation | ⚠️ | This doc set + task docs current; DESIGN.md vs Paper accent conflict unresolved; some platform views still ahead of docs |
| Known limitations publicly and accurately disclosed | ✅ | Every gap above is labeled in-product ("not tracked", "no endpoint") or in these docs |

## Pre-beta work queue (priority order)

1. **Real-browser a11y pass** — Playwright + axe for color-contrast (jsdom can't compute it) + VoiceOver on queue → detail → approval flow (axe-core jsdom coverage landed in APP-108)
2. **E2E suite** — Playwright happy-path: launch → run task → approve P-10 → verify receipt
3. **Accent reconciliation ADR** — teal KDS vs brass Paper
4. **WS auth hardening** — eliminate `?token=` WS fallback (SECURITY_REVIEW medium)
5. **Desktop decision** — either bundle sidecar + sign, or remove from advertised platforms
6. **Remaining Paper artboards** — §13 onboarding + P1/P2 surfaces per UX_AUDIT
7. **Performance lab run** — Lighthouse on the verify stack; queue poll → SSE

## Beta claim guidance

**Supportable today**: local-first sovereign agentic IDE — web-served, CLI-launched, with governed agent runs, verifiable receipts, and honest state.

**Not yet supportable**: desktop app, marketplace, multi-tenant, visual-regression-tested UI, full a11y conformance.
