# TASK: KEEL-DSN-017 — Paper Workspace V3: Master-Prompt Execution & Resumable Progress Register

## 1. METADATA
- **TASK ID**: KEEL-DSN-017
- **CATEGORY**: DESIGN / UX / REPO
- **CREATOR**: Devin
- **ASSIGNED AGENT**: Devin
- **STATUS**: READY_FOR_REVIEW
- **TARGET BRANCH**: feature/keel-dsn-017-paper-v3-p0
- **BASE COMMIT**: 225f5e7a (main)

---

## 2. OBJECTIVE & MOTIVATION

Execute the founder's "Frontier UI/UX, Brand System & Creative Production" master
prompt against Paper file `01M7T488WTKN3AQNQ2K9DB40TN` ("Keelway — Brand Kit &
Homepage") using this repository as behavioural ground truth. P0 = Desktop/Dev-App
UX, agent sessions, workspace/worktree management, and code review. P1 = unified
component system, mobile/CLI/MCP. P2 = website + creative production.

This file is the **resumable progress register** the master prompt requires —
update it at every checkpoint so any agent can resume without re-auditing.

---

## 3. GROUND TRUTH ESTABLISHED (do not re-run)

- **Canonical docs read**: `KEELWAY_CANONICAL_DESIGN_SYSTEM.md`, `APP_SHELL_V2.md`,
  `SCREEN_INVENTORY_FINAL.md`, `IMPLEMENTATION_TRACEABILITY.md`,
  `CRITICAL_JOURNEYS.md`, `FRONTIER_BASELINE_AUDIT.md`,
  `COMPETITOR_PATTERN_MATRIX.md`, `PRODUCT_OPERATING_MODES.md`.
- **Live verify instance** (verify-keelway skill, `scripts/control-keelway`):
  - state dir `/tmp/keelway-1213-run`, port `58399`,
    app URL `http://127.0.0.1:58399/app?token=kw_verify_c618d621a921b28aec518083580273f0`
  - Required env: `KEELWAY_NODE_BIN=/Users/justinmafie/.nvm/versions/node/v24.11.1/bin/node`
    (default PATH node v18 lacks WebSocket), `KEELWAY_PYTHON=/Users/justinmafie/keelway/.venv/bin/python`
  - **Run `cleanup` when the session ends.**
- **Evidence dir** `/tmp/keelway-evidence-design/`: screenshots of all 12 live views
  (`v-*.png`) + `v00-current.aria.txt`. Captured while a real task ran
  (`coder-7b v2.5.1`, plan 0/4). Use as Paper-vs-product reconciliation source.
- **Live-app observations** (2026-12-19): Home = Start-work hero + in-flight session
  cards + ATTENTION REQUIRED gate rows + honest stat strip (gates/ledger/egress/agents).
  Workspace/Chat = Sessions rail + Bosun strip + live run controls + plan + stream +
  composer + ⌘\ SESSION CONTEXT inspector (Files/Activity/Plan). Agents = 12 lifecycle
  manifest cards (digest, grants, egress, tier, model select). Security = compliance
  evaluator, vuln/secret scanner, OIDC+SCIM, dual-human P-10 quorum.

---

## 4. PAPER FILE STATE (file 01M7T488WTKN3AQNQ2K9DB40TN)

- 29 pages numbered 01–30 (page "21" never used; duplicates exist: `06 - CLI & Terminal`
  vs `27 - CLI & Desktop V2`; `05 - Sorvex Labs` vs `28 - Sorvex Labs V2`).
- Tokens: Maritime v3 set present (`--canvas #08090A`, `--accent #C9A45C`,
  `--ink #F4F5F5`, `--success #6FAE8E`, `--error #B0564E`, `--info #6F87A3`,
  `--r-control 6/--r-panel 10/--r-tile 14`, fs + space scales). Fonts: Inter + JetBrains Mono.
- `components: []` — **no Paper components yet**; every significant design is a
  standalone artboard (acceptable; read `get_guide({topic:"components/using"})` before
  introducing components).
- **FIXED 2026-12-19**: page 12 had six unnamed "Frame" artboards stacked at identical
  coordinates (0,909) — they are the original 12.1–12.6 sections (IDE view, Operations
  view, One interface two chassis, Agents run detail, Marketplace view, No-Code
  Builder). Spread into one continuous row x=0→19760 at 1520px pitch and renamed
  `12.1 — …` … `12.6 — …`; existing 12.7–12.14 shifted to x=9120→19760.

### Completed Paper coverage (pre-existing)
- All 30 `SCREEN_INVENTORY_FINAL` screens + 9 frontier screens (page 23) +
  V2 collections (pages 24–29) exist. Gaps are *missing journeys/states*, not screens.

### Confirmed gaps → planned new pages (numbering continues at 31)
| Page | Collection | Source of gap |
|---|---|---|
| 31 | Desktop Lifecycle & Native Chrome | `CRITICAL_JOURNEYS` next slices: Tauri first-run flow, disk-full/crashed-sidecar cards, tray, updates, crash recovery, offline |
| 32 | Code Review & Git Worktrees | §10–12 of master prompt: diff review, working-tree changes, worktree ownership, conflict detection, review→commit guardrails |
| 33 | Shell Direction Studies A/B/C + final model | master prompt §07 |
| 34 | Competitive Matrix | master prompt §03 artifact (repo `COMPETITOR_PATTERN_MATRIX.md` is the source) |
| 35+ | Trust-state family extension, web-app responsive, mobile depth, TUI spec | `FRONTIER_BASELINE_AUDIT` gaps |

### Founder-gated — DO NOT implement
- W5 pricing concept (not approved), code signing/notarization claims, physical
  iPhone pass, paid-cloud / hosted-execution surfaces (Mode A local-only is the only
  live mode; never silently upgrade modes B/C/D).

---

## 5. ACCEPTANCE CRITERIA
- [x] Page-12 stacked frames fixed (DONE 2026-12-19)
- [x] Pages 31–34 created with real designs (not placeholders), token-compliant
- [x] Each new section screenshot-reviewed via `get_screenshot` before finishing
- [x] `finish_working_on_nodes` called on all touched artboards
- [x] Register (this file) + `ACTIVE_TASKS.md` updated at each checkpoint
- [x] Verify instance cleaned up at session end (server 39756 + Chrome 39769 SIGTERM, state dir removed)

---

## 5a. P0 PAPER DELIVERY — PAGES 31–34 (complete)

**Page 31 — Desktop Lifecycle** (`PaU`, 8 boards, 1520px pitch):
31.1 lifecycle overview · 31.2 setup assistant + failing-check pane · 31.3 macOS
native chrome · 31.4 (in row) · 31.5 system tray + 5 icon states (a9FY) ·
31.6 update flow w/ Ed25519 verify + 3 exit paths (a9HU) · 31.7 recovery cards —
sidecar exit/disk-full/setup-paused + session restore (a9J1) · 31.8 offline
Mode A + uninstall data-retention matrix (a9KZ). Screenshot-verified.

**Page 32 — Code Review & Worktrees** (`PaV`, 8 boards a9MD–a9MK):
32.1 review queue (R-88/84/91/92, policy flags, tape seals) · 32.2 diff view,
tape-anchored hunks + policy-flagged file · 32.3 worktree mgmt table
(REVIEW/ACTIVE/CLEAN/STALE/BASE) · 32.4 run→PR flow (SEAL→COMPOSE→HUMAN→MERGE)
+ PR card w/ provenance · 32.5 review comments routed to agent run ·
32.6 merge-integrity checklist + merge.attest receipt · 32.7 conflict detection
(R-88 vs R-91 overlap, 3 resolution exits) · 32.8 run lifecycle
QUEUED→…→ARCHIVED + ephemeral-vs-permanent retention. Screenshot-verified.

**Page 33 — Shell Directions** (`PaW`, 6 boards a9ZN–a9ZS):
33.1 Direction A "command deck" · 33.2 Direction B "ops console" ·
33.3 Direction C "editor-forward" · 33.4 comparative matrix, 6 criteria —
A wins (a9ZQ) · 33.5 shell invariants (titlebar truth, 48px rail, ⌘K, gates
above fold, ⌘J evidence, status-bar mode) · 33.6 ADR: PROPOSED — Direction A +
B's fleet density as ⌘⇧O overlay; 3-step build order. Screenshot-verified.

**Page 34 — Competitive Matrix** (`PaX`, 5 boards):
34.1 adoption matrix — 8 surfaces × source/pattern/differentiator (aABB) ·
34.2 five explicit non-adoptions as guarded-invariant cards (aACE) ·
34.3 reference set — 15 products at pattern level, grouped, [V]/[I] confidence
(aAF3) · 34.4 four cross-cutting takeaways (aAG4) · 34.5 design-decision log →
board traceability (aAH5). Screenshot-verified.

**Audit pass (§35)**: duplicate pages reconciled non-destructively —
`05 - Sorvex Labs` → `05 - Sorvex Labs · V1 (superseded by 28)` and
`06 - CLI & Terminal` → `06 - CLI & Terminal · V1 (superseded by 27)`, both
marked with the crumpled-paper "previous drafts" icon. Page-number slot 21
was never assigned a collection; left unused by design and noted here so no
future agent treats it as a gap.

**Tool note**: `write_jsx` on an artboard replaces it with a root "Frame";
re-apply `width:1440px`, `height:fit-content`, `backgroundColor:--canvas`,
`overflow:clip` via `update_styles` and re-`rename_nodes` afterwards (done for
all 27 new boards).

---

## 6. DESIGN INVARIANTS (violating = rework)
- No fabricated running/live states; `awaiting_approval` = calmest state; DENY ≠ failed.
- Accent ≤15% coverage; elevation = border+wash only, no shadows in product UI.
- No decorative gradients/glows/textures in operational UI.
- Honesty chips for unmeasured telemetry (`unmeasured`, `not tracked`).

---

## 7. HANDOFF LOG
- 2026-12-19 Devin — orientation done; live evidence captured; page-12 stack fixed;
  register created. Next atomic step: create page 31 (Desktop Lifecycle) artboards.
- 2026-12-19 Devin — ALL P0 Paper work complete: pages 31–34 built, filled, and
  screenshot-verified (27 boards total). Audit pass done: V1 duplicate pages
  (05 Sorvex, 06 CLI) renamed "(superseded by 27/28)" with paper icon; slot 21
  confirmed never-assigned. `finish_working_on_nodes` called; verify instance
  cleaned. Status → READY_FOR_REVIEW. Next: P1 scope (component system,
  mobile/CLI/MCP) if and when scheduled.
- 2026-12-20 Devin — branch pushed; PR #458 open. ALL P1 Paper work complete:
  pages 35–38 built, filled, screenshot-verified (16 boards).
  - PaY "35 - Component System" (source: docs/design/COMPONENT_STATES.md):
    aAK8 = 35.1 Primitives·action states; aAMN = 35.2 Inputs & selection;
    aAP4 = 35.3 Data display·status grammar; aAR5 = 35.4 Overlays + P-10
    approval dialog. Fixed label-column wrap on aAPO.
  - PaZ "36 - Mobile Depth" (source: KEEL-MOB-001 + KEEL-COMP-001 matrix):
    aAT7 = 36.1 Doctrine & pairing; aAVQ = 36.2 Mission Control at phone
    scale; aAXQ = 36.3 States/offline/i18n; aAYY = 36.4 Scope boundaries.
    Doctrine honored: phone = "bridge watch, not the engine room" —
    approves/reads/watches, NEVER authors; design-only; MOB-006 stays
    founder-gated.
  - Pa10 "37 - CLI & TUI Spec" (source: cli.py _COMMAND_GROUPS,
    core/cli_tui.py, CHARACTER_ENGINEERING.md):
    aB1E = 37.1 Command grammar (six groups); aB2U = 37.2 Output contracts
    (check grammar, --json/--plain, exit codes 0/1/2/3); aB4D = 37.3 Bosun
    glyph parity (TaskState enum); aB5G = 37.4 TUI surfaces (sovereign
    banner, slash strip, pair + doctor transcripts).
  - Pa11 "38 - MCP Gateway" (source: ADR-003 + CHARACTER_ENGINEERING §P4):
    aB76 = 38.1 What the gateway is (consume + serve, JSON-RPC);
    aB99 = 38.2 Tool surface & trust (tiered table, keelway.admin refused,
    tools/list filtered); aBAJ = 38.3 OTel gen_ai.* telemetry (span
    attributes, air_gapped flag, no payload export); aBCA = 38.4 Governed
    request path (scope check → run → worktree → P-10 → verify → receipt +
    prune; failure posture).
  - Tool notes: `write_jsx` consumes the artboard — fix root via
    update_styles (1440px width, --canvas bg, overflow clip) + rename_nodes;
    set_text_content takes `updates[]` with `html`; HTML entities rejected —
    use ‹ › unicode.
  - `finish_working_on_nodes` called. Status → READY_FOR_REVIEW.
