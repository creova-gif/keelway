# KEEL-APP-093 — Connectivity recovery + keyboard/focus evidence

## Status: READY_FOR_REVIEW

P0 items from the enterprise-readiness sprint: honest network-reconnection
behavior wired into the local diagnostics buffer, `route-failure` events on
invalid deep links, and focus-management fixes evidenced by tests.

### Architectural finding (documented, not "fixed")

There is no SSE/WebSocket client in the dev-app frontend. All platform data
flows through `requestSameOriginDecoded` (`src/lib/api.ts`) with honest
offline/provenance fallbacks, and agent execution state is
**backend-authoritative** — the daemon holds run state, so frontend refresh
or navigation cannot kill agent runs. The implementable gaps were therefore:
reconnect recovery (rehydrate authoritative state), failure visibility
(diagnostics), and focus order continuity.

### Changes

- `src/lib/api.ts`: `noteApiError` now emits an `api-failure` diagnostic
  (scope = request path, sanitized to `<path>` by the redaction layer).
  Existing `subscribeApiErrors` UI sink unchanged.
- `src/components/platform/useUnifiedPlatformState.tsx`: `online`/`offline`
  window listeners — `offline` records `api-failure`/`connectivity`,
  `online` records `reconnect`/`connectivity` and bumps `connectivityNonce`,
  a dep of the platform hydration effect → authoritative re-fetch on
  reconnect. Offline rendering already degrades honestly to local/example
  data (unchanged).
- `src/App.tsx`:
  - Invalid-route recovery (`?view=` unknown, bad `seq`, unknown `task`)
    now records `route-failure`/`routing` diagnostics alongside the polite
    announcement.
  - **Focus restore fix (WCAG 2.4.3):** the command palette opens
    programmatically — no `Dialog.Trigger` — so Radix had no restore target
    and Escape dropped focus on `document.body`. `handlePaletteOpenChange`
    captures `document.activeElement` on open and returns focus to it on
    close (rAF-deferred past Radix unmount); wired to both open paths
    (`onOpenCommandPalette`, palette `onOpenChange`).
- `core/dev_app_dist` rebuilt.

### Evidence

`connectivity-and-focus.test.tsx` 4/4:
- mocked network rejection → sanitized `api-failure` in buffer (`<path>`
  scope, secret redacted)
- offline/online dispatch → `api-failure`+`reconnect` diagnostics AND a
  second `fetchPlatformHydration` call (rehydration proven, not just the
  event listener)
- `?view=bogus` → `route-failure` diagnostic
- ⌘K → combobox focused; Escape → palette closed AND focus returned to the
  invoker (regression test for the body-focus bug)

Full suite **163/163** green; tsc clean.

### Keyboard/focus coverage status

| Behavior | Evidence |
| --- | --- |
| F6 landmark cycling (sidebar→main→review→logs→status) | `shell-and-palette.test.tsx` |
| ⌘1/⌘3 focus jumps, ⌘K open, palette prefix filters, Escape clears query | `shell-and-palette.test.tsx` |
| Palette focus in on open + restore to invoker on Escape | this task |
| VoiceOver / NVDA live verification | honestly pending — needs a real screen reader pass; jsdom + CDP evidence below is the current ceiling |

### Live-stack evidence (verify-keelway CDP, headless Chrome)

Ran the isolated stack (`control-keelway launch`, ephemeral token, isolated
`platform_runtime.db`) against the rebuilt `dev_app_dist` and drove real
`Input.dispatchKeyEvent` + `Network.emulateNetworkConditions` —
`docs/agent-operations/evidence/KEEL-APP-093/` holds the driver script and
result JSON. **7/7 checks pass:**

- Tab order reaches skip-link → rail → workspace controls (no BODY focus loss)
- F6 cycles MAIN ↔ ASIDE ↔ FOOTER landmarks live
- ⌘K opens palette, `INPUT`/combobox focused
- Escape closes palette and restores the invoker landmark (the WCAG fix,
  verified on the real browser — previously landed on `document.body`)
- Palette `>security` + Enter navigates: URL gains `?view=marketplace`,
  `document.title` → "Keelway — Marketplace"
- `Network.emulateNetworkConditions(offline)` → `api-failure`/`connectivity`
  recorded in `keelway.diagnostics`; restore → `reconnect`/`connectivity`
  recorded **and** `GET /v1/platform/overview` returns 200 after reconnect
- One live nit observed: `>security` palette query resolves to the
  "Marketplace & Security Validator" view — fuzzy match is intentional, noted
  for honesty

Bundle impact: main chunk ~545.5 kB (connectivity/focus deltas are inside
existing modules — no new imports).
