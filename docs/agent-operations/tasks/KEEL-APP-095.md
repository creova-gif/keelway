# KEEL-APP-095 — P1 live-evidence sweep: perf budget + per-view a11y + backend-kill drill

## Status: READY_FOR_REVIEW

Live-CDP evidence push on the packaged production build — three classes of
proof that unit tests and a single-view audit can't carry on their own.

### What ran (22/22 checks, `evidence/KEEL-APP-095/`)

**Performance budget** — raw CDP `Performance.getMetrics` + `Network.enable`
transfer accounting on a fresh `Page.navigate` (no synthetic input, which
keeps LCP updating):

| Metric | Budget | Measured |
| --- | --- | --- |
| TTFB | < 200ms | 8ms |
| DOM complete | < 1s | 93ms |
| FCP / LCP | < 1.8s / < 2.5s | 136ms / 136ms |
| Wire weight | < 1.5MB | 684KB across 6 assets |
| JS heap after 12-view sweep | < 100MB | 10.7MB |

Lazy chunks (`TasksWorkspace` 28.9KB, `CalloutBanner` 2KB) appear in the
asset log — code-splitting verified, not assumed. Budgets codified in
`docs/engineering/KEELWAY_PERF_BUDGET.md` with honest caveats (loopback
only, TBT/INP not instrumented, LCP measurement protocol).

**Per-view a11y sweep** — all 12 views navigated via the real rail buttons
(onboarding modal dismissed first — it suppresses ⌘K by design and had
confounded an earlier run). Every view: 0 unnamed controls, 0 unlabeled
inputs, 0 images without alt, 0 heading-level skips, landmark set present.

**Backend-kill drill** — `SIGTERM` on the real server PID (not network
emulation — process death):

- API calls reject honestly (`network-fail`).
- Command palette opens (`⌘K` — SPA is client-side).
- View navigation still works (nocode → ide verified via `?view=`).
- `Alt+A` → real `toggleAirGap` api.ts path → `api-failure` diagnostic
  recorded with sanitized `<path>` scope.
- Degraded view renders honest fallback content — no blank screen.

### Files

- `docs/agent-operations/evidence/KEEL-APP-095/kw-p1-evidence.mjs` — driver
  (uses `withCdpPage` from `.cursor/skills/verify-keelway/scripts/lib/cdp-browser.mjs`)
- `docs/agent-operations/evidence/KEEL-APP-095/p1-evidence.json` — results
- `docs/engineering/KEELWAY_PERF_BUDGET.md` — budget table + caveats
- `KEELWAY_READINESS_SCORECARD.md` — +Performance row, resilience basis updated
- `KEELWAY_E2E_COVERAGE_MATRIX.md` — +section 5b, +summary rows
- `docs/agent-operations/ACTIVE_TASKS.md` — APP-094 → MERGED, +APP-095 row

### Honest residuals

- Loopback measurement only — describes the packaged/Tauri path, not WAN.
- TBT/INP uninstrumented (idle-bound UI; practical signal: 12-view sweep in
  ~12s with no dropped input).
- View-crash fault-injection via live CDP still unexercised (suite covers it).
- Real VoiceOver/NVDA pass remains the manual gate.
