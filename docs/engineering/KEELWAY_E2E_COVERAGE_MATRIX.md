# Keelway Dev-App — E2E / Resilience Coverage Matrix

> Enterprise-readiness sprint (KEEL-APP-090 … KEEL-APP-093). Maps each P0
> requirement to its mechanism and its evidence. Legend: ✅ verified
> (automated test and/or live CDP run) · 🟡 mechanism exists, live/manual
> verification pending · ⬜ open.

## 1. URL routing & deep-link state (KEEL-APP-091, PR #336)

| Requirement | Mechanism | Evidence |
| --- | --- | --- |
| All 12 platform views addressable | `?view=` param for every `PlatformViewId` (`src/lib/routing.ts`) | `url-routing.test.tsx` 11/11 ✅ |
| Contextual deep links | `?task=`, `?seq=`, `?section=`, `?settings=`, `?agent=` (KEEL-APP-096: per-agent profile panel) | same suite ✅ + live CDP `?view=agents&agent=code-architect` ✅ |
| Back/forward restores state | `pushState` per navigation + popstate full-route restore | suite + live CDP ✅ |
| Refresh-safe boot | `readInitialUrlState` parses route params before first render | suite ✅ |
| Per-view document title | `routeDocumentTitle` | live CDP: "Keelway — Marketplace" ✅ |
| Invalid-route recovery | unknown view/seq/task → defaults + polite announcement + `route-failure` diagnostic | suites 091+093 ✅ |
| Foreign params preserved | `token`, `chrome`, `onboarding` pass through untouched | suite ✅ |

## 2. Error boundaries & crash recovery (KEEL-APP-092, PR #337)

| Requirement | Mechanism | Evidence |
| --- | --- | --- |
| Per-view crash isolation | `ViewErrorBoundary` resetKey=`platformView` — shell/rail/palette survive | `error-boundaries.test.tsx` 9/9 ✅ |
| Shell-level fallback | outer boundary + `ShellErrorFallback` (Reload; honest note that agent runs continue in the daemon) | suite ✅ |
| Recovery actions | Retry view / Return to IDE / Copy diagnostics | suite ✅ |
| Sanitized fallback text | tokens, bearer creds, `sk-*`, absolute paths stripped before render | suite ✅ |
| Async/unhandled errors | `installGlobalDiagnostics` taps `error` + `unhandledrejection` | suite ✅ |
| Test/CDP fault injection | `__KEELWAY_FAULT_VIEW__` global | suite ✅ |

## 3. Privacy-preserving crash diagnostics (KEEL-APP-092, PR #337)

| Requirement | Mechanism | Evidence |
| --- | --- | --- |
| Local-first buffer | 100-event ring buffer + 50-event localStorage mirror, hydrated across reloads | suite ✅ |
| Sanitization | auth params, bearer/basic creds, `sk-*`, paths, 500-char cap, 8-frame stacks | suite ✅ |
| Zero egress | `exportDiagnostics()` makes no network calls (asserted) | suite ✅ |
| Export | user-initiated `keelway-diagnostics/v1` JSON only | suite ✅ |

## 4. Connectivity & execution continuity (KEEL-APP-093, PR #339)

| Requirement | Mechanism | Evidence |
| --- | --- | --- |
| Agent runs survive refresh/nav | execution state is backend-authoritative (daemon holds it) — architectural finding, documented | task doc ✅ |
| API failure visibility | `noteApiError` → `api-failure` diagnostic (sanitized `<path>` scope) | `connectivity-and-focus.test.tsx` 4/4 ✅ |
| Reconnect rehydration | `online` event → `reconnect` diagnostic + `connectivityNonce` → authoritative `fetchPlatformHydration` re-run | suite + live CDP (`Network.emulateNetworkConditions` → diagnostics + `GET /v1/platform/overview` 200) ✅ |
| Offline honesty | offline → `api-failure`/`connectivity`; UI already degrades to local/example data | suite + live ✅ |
| Invalid-route diagnostics | `route-failure`/`routing` on deep-link recovery | suite ✅ |

## 5. Keyboard & focus (KEEL-APP-093, PR #339)

| Requirement | Mechanism | Evidence |
| --- | --- | --- |
| F6 landmark cycling | `DevAppShell` landmark focus chain | `shell-and-palette.test.tsx` + live CDP ✅ |
| Focus jumps | ⌘1/⌘3 direct landmark focus | suite ✅ |
| ⌘K palette | open → combobox focused | suite + live CDP ✅ |
| Escape semantics | closes palette, query reset on reopen | suite ✅ |
| Focus restore on dialog close | `handlePaletteOpenChange` captures invoker, restores on close (WCAG 2.4.3 — previously dropped to `document.body`) | suite + live CDP ✅ |
| Tab order | skip-link → rail → workspace controls | live CDP trail ✅ |
| VoiceOver / NVDA | — | 🟡 DOM-level audit verified (12/12 CDP checks); real SR pass still pending |
| Focus-visible styling contrast | `--border-focus` token, 2px `:focus-visible` outline | ✅ computed live: dark 8.49/7.93:1, light 3.29/3.43:1 vs canvas/surface — passes WCAG 1.4.11 |

## 5a. DOM-level accessibility audit (live CDP, `evidence/KEEL-APP-094-a11y/`)

| Requirement | Result | Evidence |
| --- | --- | --- |
| Accessible names on all interactive elements | 0 unnamed controls | `a11y-dom-audit.json` ✅ |
| Landmark coverage | banner ×1, navigation ×2, main ×1, complementary ×1, contentinfo ×1, regions ×3 | same ✅ |
| Dialog semantics | labelled + modal (none open at audit time; palette verified in APP-093 run) | same ✅ |
| Live regions | `role=status` polite + status-bar polite | same ✅ |
| Heading order | h1→h2→h3, zero skips | same ✅ |
| Images alt / form labels | 0 unlabeled images, 0 unlabeled inputs | same ✅ |
| `:focus-visible` computed | 2px solid `rgb(201,164,92)` on real button | `focus-contrast.json` ✅ |

## 5b. Per-view a11y sweep, performance budget & resilience drill (live CDP, `evidence/KEEL-APP-095/`)

| Requirement | Result | Evidence |
| --- | --- | --- |
| A11y on every view, not just the shell | 12/12 views navigated + audited: 0 unnamed controls, 0 unlabeled inputs/images, 0 heading skips, landmarks present per view | `p1-evidence.json` `a11yPerView` ✅ |
| Paint budgets on packaged dist | FCP/LCP 136ms, TTFB 8ms, DOM complete 93ms | `p1-evidence.json` `perf` ✅ |
| Wire weight | 684KB across 6 assets; lazy chunks (`TasksWorkspace`, `CalloutBanner`) prove code-splitting | same ✅ |
| Heap after full sweep | 10.7MB JS heap after traversing all 12 views — no leak class | same ✅ |
| Backend SIGTERM resilience | API unreachable (`network-fail`), palette opens, navigation works, degraded views render — no blank screen | `p1-evidence.json` `resilience` ✅ |
| `api-failure` diagnostic via real api.ts path | `Alt+A` → `toggleAirGap` → `noteApiError` post-kill records sanitized `api-failure/<path>` | same ✅ |
| Live view-crash fault injection (APP-096) | `__KEELWAY_FAULT_VIEW__` armed on packaged dist → real render crash → boundary fallback, shell/nav intact, `render-error` diagnostic, "Return to IDE" recovery, clean re-render after disarm | `fault-tbt-evidence.json` 7/7 ✅ |
| TBT instrumentation | `PerformanceObserver` longtask capture across all-12-view sweep: TBT 32ms (1 task of 82ms) | same ✅ |

Budgets are codified in `KEELWAY_PERF_BUDGET.md` (loopback/packaged-build caveats documented; LCP measured on fresh navigation only — synthetic input keeps LCP updating).

## 6. State management & persistence

| Requirement | Mechanism | Evidence |
| --- | --- | --- |
| Server-authoritative rehydration | `fetchPlatformHydration` merges backend snapshot into state on mount + reconnect | suite ✅ |
| Offline degradation honesty | hydration badges show "example"/local data rather than pretending live | existing provenance tests ✅ |
| URL as derived state | single mirror effect, no duplicated router state | routing suite ✅ |

## Coverage summary

| Area | Unit/integration | Live CDP | Manual/SR | Status |
| --- | --- | --- | --- | --- |
| Routing | 16 tests | ✅ incl. per-agent deep link | — | verified |
| Error boundaries | 9 tests | ✅ live fault-injection drill 7/7 | — | verified |
| Diagnostics | covered in EB + connectivity suites | ✅ buffer persisted | — | verified |
| Connectivity | 4 tests | ✅ 2 cycles | — | verified |
| Keyboard/focus | 4+ tests | ✅ 7 checks | — | verified except screen reader |
| Screen reader | — | DOM audit 12/12 shell + per-view sweep ×12 | 🟡 real SR pass pending | partial |
| Performance budget | — | ✅ fresh-load FCP/LCP/TTFB/wire-weight/heap | — | verified |
| Backend-kill resilience | — | ✅ SIGTERM drill, real api.ts diagnostic path | — | verified |
