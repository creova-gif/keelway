# TASK: KEEL-DSN-017 — Paper Workspace V3: Master-Prompt Execution & Resumable Progress Register

## 1. METADATA
- **TASK ID**: KEEL-DSN-017
- **CATEGORY**: DESIGN / UX / REPO
- **CREATOR**: Devin
- **ASSIGNED AGENT**: Devin
- **STATUS**: IN_PROGRESS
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
- [ ] Page-12 stacked frames fixed (DONE 2026-12-19)
- [ ] Pages 31–34 created with real designs (not placeholders), token-compliant
- [ ] Each new section screenshot-reviewed via `get_screenshot` before finishing
- [ ] `finish_working_on_nodes` called on all touched artboards
- [ ] Register (this file) + `ACTIVE_TASKS.md` updated at each checkpoint
- [ ] Verify instance cleaned up at session end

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
