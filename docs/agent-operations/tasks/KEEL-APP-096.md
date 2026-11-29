# KEEL-APP-096 — Per-agent deep links (`?agent=`) + live fault/TBT evidence

## Status: READY_FOR_REVIEW

Closes the last routing gap from the enterprise scorecard: agent profile
panels are now URL-addressable. Also lands the live CDP fault-injection +
TBT drill that clears the remaining -1s on resilience and performance.

### Changes

- `src/lib/routing.ts`: `agent` added to `OWNED_PARAMS`, `KeelwayRoute`,
  `parseKeelwayRoute` (same bounded validation as `task`), and
  `applyRouteToUrl`.
- `src/lib/appStateHelpers.ts`: `readInitialUrlState` returns `agent`.
- `src/components/platform/AgentsWorkspaceView.tsx`: `profiledAgentId`
  is now controlled-optional (`profiledAgentId?: string | null` +
  `onProfiledAgentChange`); uncontrolled callers unchanged.
- `src/components/platform/useUnifiedPlatformState.tsx`: `renderPlatformCanvas`
  recordProps gains `profiledAgentId`/`onProfiledAgentChange` — same seam as
  `selectedSeq`.
- `src/App.tsx`: `activeAgentProfileId` state (initialized + validated from
  `?agent=` against `INITIAL_LIFECYCLE_AGENTS`); mirror effect writes
  `agent=` only when `view=agents` and the id resolves; `popstate` restores
  it (validated against `agents`); unknown id → `route-failure` diagnostic +
  polite announcement; `renderPlatformCanvas` wired.

### Behavior contract

- `?view=agents&agent=code-architect` → Agents view with that profile open.
- Profile toggle writes `agent=` (pushState — Back closes the profile).
- Close panel / navigate away → param drops.
- Unknown agent id → registry + `route-failure` + announcement (no phantom UI).
- `token` and other foreign params preserved throughout.

### Verification

- `url-routing.test.tsx`: +5 tests (parse/serialize, deep link open,
  toggle→URL, back-button close, unknown-id recovery) — 16/16 file, 168/168 suite.
- `npx tsc --noEmit` clean; `dev_app_dist` rebuilt.
- **Live CDP check on packaged dist**: navigate to
  `?view=agents&agent=code-architect` → `[data-agent-profile]` renders;
  Close → `agent=` dropped, `token` preserved.

### Live fault-injection + TBT drill (evidence: `evidence/KEEL-APP-096/`)

- `__KEELWAY_FAULT_VIEW__="agents"` armed on live dist → real render crash →
  boundary fallback shown, shell/nav intact, `render-error` diagnostic
  recorded (sanitized), "Return to IDE" recovery works, disarm → normal render.
- `PerformanceObserver` longtask capture across all-12-view sweep:
  **TBT 32ms** (1 longtask) — closes the perf-instrumentation caveat.

### Honest residuals

- Deep links resolve against `INITIAL_LIFECYCLE_AGENTS` at mount — custom
  agents created at runtime aren't link-stable across reloads (same
  constraint as `task`, documented).
- INP (real-user interaction metric) still requires production telemetry;
  TBT is the lab proxy.
