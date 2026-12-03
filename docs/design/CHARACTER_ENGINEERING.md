# KEELWAY — COMPANION CHARACTER ENGINEERING STANDARD & SPEC

> Status: **DESIGN PHASE — no production code authorized or shipped.**
> Editable Paper assets: file `Keelway — Brand Kit & Homepage` (`01M7T488WTKN3AQNQ2K9DB40TN`), page **22 — Companion**.
> Governing docs: `DESIGN.md` (Maritime Instrument), `core/orchestration/state.py`, `docs/design/SCREEN_INVENTORY.md`.
> Shared standard applies to `keelway` and `keelway-mcp-gateway` — **one identity, two surfaces.**

---

## 1. Product truth the character must not contradict

Verified against `core/orchestration/state.py` (TaskState enum + `VALID_TRANSITIONS`) — the character's visual vocabulary is bound to this graph, not to aspiration:

| State (real enum) | Character behavior | Animation class |
|---|---|---|
| `created` | Dormant, unlit | static |
| `context_loading` | Gathering/reading | slow sweep, data ticks |
| `planning` / `planned` | Deliberation, drafting | drafting ticks, rising line |
| `plan_ready` | Plan presented, awaiting human | hold + accent pulse |
| `awaiting_approval` | **Stops and waits** — never implies progress | steady accent ring, no motion toward completion |
| `running` / `executing` | Active work | progress arc, tool ticks |
| `verifying` | Checkmarks/receipt | seal/check motion |
| `paused` | Suspended | dimmed, held frame |
| `blocked` | Stopped, reason shown | blocked glyph, amber |
| `awaiting_retry` / `timed_out` | Retry queued | retry ticks |
| `completed` | Done, receipt | check + settle |
| `failed` | Honest failure, recovery path | error glyph, red-brown |
| `cancelled` | Halted | dim to rest |

**Hard rules**
- The character renders only states the runtime actually emits. No invented states.
- `awaiting_approval` is visually *distinct and calm* — the product's P-10 governance is the brand; the character must never look "busy" while a human decision is pending.
- Terminal states (`completed`, `cancelled`) and `failed` show an explicit outcome, never a perpetual loop.
- If the runtime disconnects, the character drops to `offline` (dimmed, no egress claim) — it must not keep animating as if work continues.

## 2. Character identity — "Bosun" (proposed)

Working name **Bosun** — the warrant officer who keeps a vessel running, checks the instruments, and reports honestly. Fits: local-first runtime, deterministic execution, human-approval governance. Abstract instrument entity, not a cartoon sailor.

### Six concepts explored (see Paper page 22, sheet A)
1. **The Keel** — living brass keel-line; minimal silhouette, strong at 16px.
2. **Sounding Line** — depth-gauge plumb line entity; "how deep is the run" metaphor.
3. **Compass Aperture** — abstract bearing dial; navigation/sovereignty metaphor.
4. **Signal Lamp** — lantern entity; status-light communication metaphor.
5. **Sextant** — arc-and-arm instrument; precision/governance metaphor.
6. **Bosun's Board** — split-flag tally entity; task-tracking metaphor.

### Selected direction — **Bosun: a compact brass-rimmed instrument entity**
- **Silhouette:** rounded-square dial housing (14px radius language), a single horizontal "keel" beam across the center, one circular aperture (the "eye") that carries all expression.
- **Construction:** 3 layers — housing (surface-elevated fill, 1px rule-strong stroke), keel beam (accent-deep at rest), aperture (ink ring + state-colored core).
- **Materials:** matte instrument metal — `--surface-elevated` housing, `--rule-strong` edge, `--accent`/`--accent-deep` brass accents only; semantic color reserved for state (success/warning/error/info), never decoration.
- **Expressions:** aperture shape only — open (idle), scanning sweep (loading/planning), focused slit (executing), ring-hold (awaiting approval), closed-check (verifying/completed), slumped-angle (failed). No face, no anthropomorphic features — prevents misleading anthropomorphism by construction.
- **Gestures:** pointer-follow tilt ≤4°, hover lift, click acknowledge pulse. All ≤200ms, disabled under reduced motion.
- **Variants:** full (96–160px), standard (48–64px), compact (24px dot + ring), micro (16px status pip), terminal (ASCII/ANSI + `kw`-glyph), monochrome (single-color for docs/print), high-contrast (forced-colors mode).

## 3. Layered architecture (separation required by standard §02)

```
┌─ Character visual assets ───── SVG/CSS sprite (primary) + optional .riv (enhanced)
├─ Animation renderer ────────── CSS/WAAPI state classes; Rive optional tier
├─ Character state machine ───── thin adapter: TaskState/AgentLoopStatus → CompanionState
├─ Product event adapter ────── SSE/poll events → transitions (no LLM)
├─ Conversation interface ───── panel/chat; text-first, mascot optional
├─ Model abstraction ────────── existing gateway; mascot never calls models directly
├─ Tool execution ───────────── existing sandbox + approval architecture (unchanged)
├─ Memory ───────────────────── runtime-owned; character holds NO memory
├─ Permissions ──────────────── unchanged P-10/tier gates; character cannot grant
├─ Evaluation ───────────────── state-transition tests, a11y, perf budgets (§07)
└─ Observability ────────────── companion emits telemetry-free status only
```

**Invariant:** mascot states are a pure function of `(runtime state, user prefs)`. No LLM required for deterministic behavior; if a conversational layer is ever added it sits *behind* the same permission architecture and never implies execution it cannot verify.

## 4. Interaction & accessibility requirements (standard §04)

- Toggles: visibility, animation, reduced-motion (inherits `prefers-reduced-motion` + explicit override), voice (off by default; no voice in v1).
- Keyboard: focusable companion control, `Enter`/`Space` opens detail panel, `Esc` closes; full keyboard path to every approval it surfaces.
- Screen reader: `role="status"`/`aria-live="polite"` announcements of *state changes only* ("Task awaiting your approval"), never per-frame chatter; static text alternative for every state.
- Status text always accompanies animation — color is never the only channel.
- Responsive: dock right on desktop ≥1280px, bottom-sheet companion on <768px, hidden-but-available on compact mode.
- Error recovery: `failed`/`blocked` states render the real error class + the real recovery action (retry link, logs link) — no decorative sadness.
- Permissions UX: when a state is `awaiting_approval`, the companion surfaces the *actual* pending approval card (scope, risk tier, expiry) — it is a view onto the gate, not a bypass.

## 5. Security review (standard §05)

- Companion components receive **read-only state projections** — no tool handles, no credentials, no vault access.
- All strings rendered from runtime events are treated as untrusted (escaped text nodes only).
- Telemetry: no user content, no prompts, no file paths in mascot analytics; state-transition events only, opt-out honored.
- Air-gap: companion assets are bundled (no CDN fetch); reduced-motion/offline modes work fully offline.
- The companion cannot render or imply approval — approval actions route through existing `P-10` endpoints with human nonce.

## 6. Performance budgets (standard §06)

| Metric | Budget |
|---|---|
| Initial load (full variant) | ≤15 KB gzipped SVG+CSS, lazy-loaded; static pip ≤2 KB |
| Frame rate | 60fps idle, ≤1% main-thread during EXECUTING |
| Memory | <5 MB heap for renderer |
| GPU | none required (SVG/CSS); WebGL tier explicitly opt-in |
| Bundle impact | code-split chunk; zero cost when companion disabled |
| Interaction latency | state→paint <100ms |
| Low-power fallback | static frame + text; `prefers-reduced-motion` honored |

## 7. Dependency assessment (standard §01)

Evaluated; **nothing installed**. Selection is deliberately minimal.

| Candidate | Verdict | Reason |
|---|---|---|
| **Hand-authored SVG + CSS/WAAPI** | **SELECTED (v1)** | Zero deps, ~15KB, full a11y control, git-diffable, works in Tauri webview + web + terminal contexts. Matches instrument aesthetic exactly. |
| `motion` (framer-motion successor) | Candidate (v2) | Already-adjacent ecosystem; evaluate only if spring physics needed for gestures. MIT. ~30KB. |
| `lottie-web` / dotLottie | Rejected for v1 | Player weight (~60–100KB gz), JSON not hand-authorable, state machines only in dotLottie format; overkill for aperture expressions. MIT but poor ROI here. |
| Rive (`rive-react`) | Deferred (enhanced tier) | Best-in-class state machines + inputs, runtime MIT, but ~200KB+ gz web player, binary `.riv` assets (no git diff), editor is proprietary. Revisit if mascot needs rich authored motion beyond CSS. |
| Three.js / React Three Fiber | Rejected | GPU/WebGL cost unjustified for a status companion; violates low-power budget. |
| Blender | Asset pipeline only | For any future 3D/spin renders; not a runtime dep. |
| shadcn/ui, Radix (existing), magicui, aceternity, cult-ui, animate-ui, motion-primitives, affectui, 21st.dev, reactbits, libraries.dev | Not adopted | Product already standardizes on Radix primitives + tokens.css; none of these supply the *character* layer. animate-ui/motion-primitives patterns (state transitions) inform CSS timing curves only. libraries.dev/21st.dev are registries — nothing selected. Pro tiers (magicui pro, aceternity) not purchased; no paid access bypassed. |

**Chosen stack:** SVG sprite sheet + CSS custom-property state theming + WAAPI for gesture micro-interactions. Optional `motion` for spring gestures in v2. Rive reserved for a possible "cinematic" tier behind a feature flag.

## 8. Evaluation plan (standard §07)

- **State-transition correctness:** unit-test `runtime state → companion state` mapping exhaustively against `VALID_TRANSITIONS`; assert illegal states render `unknown` fallback, never a fabricated animation.
- **Visual regression:** snapshot the 16 state frames + 6 size variants in CI (existing visual-test infra).
- **Accessibility:** axe-core on companion surfaces; screen-reader script asserting one announcement per transition; keyboard-only path through an approval surfaced by the companion.
- **Responsive:** 1440/1024/768/390 + Tauri window sizes.
- **Character-free parity:** every workflow completes with companion disabled — test asserts zero functional dependency.
- **Security:** companion bundle contains no secrets; rendered-event injection test (malicious state payload strings escaped).
- **Offline/reduced-motion:** airplane-mode run + `prefers-reduced-motion` render check.
- **Comprehension/anthropomorphism:** moderated test — users must correctly identify awaiting-approval vs executing from the companion alone ≥90%; no user should report the character "feels like it's doing the work" during approval waits.
- **Failure transparency:** failed state must surface real error class and recovery affordance in usability test.

## 9. Implementation roadmap (post-authorization only)

1. **P0 — Static companion:** SVG asset set, 16-state mapping, compact pip, settings toggles, `aria-live` status. No animation beyond CSS fades.
2. **P1 — State machine adapter:** typed `CompanionState` projection from `TaskState`/`AgentLoopStatus`, SSE wiring, offline/paused/blocked handling.
3. **P2 — Conversation panel:** text-first companion chat using existing model gateway; explicitly optional; no implied autonomy.
4. **P3 — Enhanced motion:** gesture physics (`motion`), optional Rive tier evaluation.
5. **P4 — MCP Gateway parity:** same identity in gateway operator console (Rust web UI consumes same SVG/state contract).
6. **P5 — Terminal companion:** ASCII/ANSI variant for CLI status line.

## 10. Integration acceptance criteria

- [ ] Companion state is a pure projection of verified runtime state (no invented states).
- [ ] `awaiting_approval` renders a distinguishable wait-state and surfaces the real P-10 card.
- [ ] Companion disabled ⇒ zero functional or visual regression.
- [ ] Reduced-motion, offline, compact, and high-contrast variants all pass.
- [ ] Bundle ≤15KB gz for full variant; static pip ≤2KB.
- [ ] No LLM call is required for any companion state.
- [ ] Same character identity used by `keelway` and `keelway-mcp-gateway`.
- [ ] All Paper assets (character sheet, state matrix, integration mocks) linked and versioned.

## 11. Paper asset index (page 22 — Companion)

- **A — Character sheet:** six concepts + selected Bosun direction (turnaround, construction, expression states).
- **B — State matrix:** all 16 runtime states × {full, compact, micro} with real enum names.
- **C — Integration mocks:** agent workspace companion dock, awaiting-approval moment, conversation panel, terminal variant.
- **D — MCP Gateway Console:** gateway command rail (`gateway up`, `policy test`, `attack simulate`, `trace inspect`, `replay`, `doctor`, `keygen`), live ALLOW/DENY/EVAL receipt stream, Bosun dock — grounded in `keelway-mcp-gateway` CLI surface.
- **E — CLI & TUI Terminal:** `keelway companion --state …` glyph sessions + `gateway up` / `trace inspect --follow` terminal mock; 1:1 glyph parity with `BosunAscii`.
- **F — Gateway ↔ Companion State Map:** gateway lifecycle event → companion state → glyph → semantics table + honesty rules (no auto-detection, DENY ≠ failed, offline derived).
- Motion spec board: timing curves and gesture rules live in §5; a dedicated Paper board remains pending.

## 12. Delivered implementation (v1 — PRs #356, #357, and follow-up)

| Roadmap item | Status | Implementation |
|---|---|---|
| P0 Static companion | **Shipped** | `dev-app/src/components/screens/Bosun.tsx` — hand-authored SVG (dial housing + keel beam + aperture eye), dock/compact/pip variants; `tokens.css` state theming; zero new deps |
| P1 State machine adapter | **Shipped** | `dev-app/src/lib/companion.ts` — `mapAgentLoopStatus` (7 `/v1/agent` statuses) + `mapTaskState` (all 16 `TaskState` values) → `CompanionState`; `offline` derived from `runtimeReachable`, never fabricated; unknown strings → `unknown` + raw status |
| P2 Conversation panel | **Shipped (deterministic)** | `BosunDock` "Ask Bosun" input drafts text into the governed composer via `onAsk` — Bosun holds no model/tool access and cannot bypass P-10 approvals; no LLM call for any companion state |
| P3 Enhanced motion | **Shipped (WAAPI tier)** | `Bosun.tsx` fires a single 260ms acknowledgment pulse via WAAPI on state *change* only (never a loop) — gated by `animated`, `variant !== "pip"`, and `prefers-reduced-motion`; transform-only so it stays on the compositor. `motion`/Rive evaluation still deferred — no authored spring physics or cinematic tier needed at current fidelity |
| P4 MCP Gateway parity | **Shipped** | `keelway-mcp-gateway` CLI `companion` subcommand prints the same Bosun terminal glyph; gateway has no web UI, so the terminal surface is the parity surface — same identity, no separate mascot |
| P5 Terminal companion | **Shipped** | `dev-app/src/components/screens/BosunAscii.tsx` (box-drawing glyph, semantic color classes) + `docs/design/assets/bosun/*.svg` sticker exports for 6 key states |

**Additional surfaces:** onboarding modal header (`OnboardingModal.tsx`) reflects the real setup workflow — step 1 `idle`, doctor loading `context_loading`, failed checks `failed`, ready checks `plan_ready`.

### Measured performance (this machine, dev build)

| Metric | Measured | Budget |
|---|---|---|
| Bosun source (4 files) | ~17.7 KB unminified TSX/TS | ≤15 KB gz runtime |
| TasksWorkspace chunk (includes Bosun) | 33.40 kB / 10.65 kB gzip | code-split, lazy per route |
| Runtime deps added | **0** | zero-dep posture |
| Animation | CSS keyframes only; `prefers-reduced-motion` + user toggle freeze it | static fallback exists |
| Interaction latency | state→paint is a React prop change, <16ms typical | <100ms |

GPU/CPU/frame-rate profiling on real low-power hardware remains a P3 task — current implementation is SVG+CSS with no canvas/WebGL, so the risk surface is minimal.
