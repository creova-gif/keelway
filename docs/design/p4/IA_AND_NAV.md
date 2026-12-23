# P4 — Information Architecture & Navigation Spec

> T0 deliverable · 2026-12-22 · Gated by founder decision #8. Companion: `FEATURE_DISPOSITION.md`, `P4_ENTERPRISE_CONSOLE_PLAN.md`.

## 1. Current IA (verified against `feat/p4-console-t0-t1` @ origin/main)

**Top-level views** — `PlatformViewId` in `dev-app/src/lib/types.ts`:

`home` · `ide` · `agents` · `chat` · `pm` · `product` · `automation` · `marketplace` · `security` · `docs` · `operations` · `nocode`

**IDE rail sections** — `RailSection = tasks | files | record | settings` (with `settings` sub-sections: permissions, models, governance, network, appearance, labs, billing, general, keyboard, health, updates, danger).

**URL model** — `?view=<id>&section=<rail>&settings=<sub>&task=<id>&seq=<n>` (deep-linkable, `dev-app/src/lib/routing.ts`).

## 2. Target IA — five destinations

```
K′ Keelway                                    <network posture chip: Restricted | Connected>
WORKSPACE
  Overview      /console/overview      ← view=home (route alias)
  Runs          /console/runs          ← view=ide&section=tasks
  Approvals     /console/approvals     ← view=ide&section=tasks&pane=approvals (promoted)
  Evidence      /console/evidence      ← view=ide&section=record (promoted) + bundles
  Environment   /console/environment   ← view=ide&section=settings + operations + agents + security
```

Single `WORKSPACE` nav group. No second-level groups in the primary sidebar. Settings stays reachable but folds under Environment.

### Destination → surface map

| Destination | Composed from | Notes |
|---|---|---|
| **Overview** | `home` (12.12 layout: attention items, gates, fleet, sovereignty) | Read model only; every card deep-links to its owning destination |
| **Runs** | `ide`/`tasks` — level-1 queue + 12.13 three-column session workspace + `files` rail | Chat composer folds in here; standalone `chat` view frozen |
| **Approvals** | `tasksPane === "approvals"` P-10 queue promoted to destination | Actionable only where `/v1` authz exists (decision #3) |
| **Evidence** | `ide`/`record` rail promoted + `security` Record-ledger surface + new bundle workspace (T3) | Flagship — first vertical slice |
| **Environment** | `operations` (fleet/BYOM/SLOs), `security` (RBAC, compliance posture), `agents` (fleet identity), `settings` rail | Tabbed inside destination, not separate nav items |

### Frozen (per founder decision #7)

`pm`, `product`, `automation` (KFlow), `marketplace`, `docs`, `nocode`, `chat` (standalone). Hidden from nav and Command Palette behind `VITE_KW_FROZEN_VIEWS`; routes stay live so deep links and tests keep working; a frozen route renders a `SurfaceState kind="restricted"` with a "This surface is frozen in the P4 console" message — never a 404, never deleted.

## 3. Route behavior

- New canonical routes: `?view=overview|runs|approvals|evidence|environment` OR the path form above — pick one canonical form in T2 (recommend keeping the existing `?view=` query model and *aliasing* the five destination ids, to avoid breaking `routing.ts` and every deep link in tests).
- Aliases map 1:1: `runs`→`ide&section=tasks`, `approvals`→`ide&section=tasks&pane=approvals`, `evidence`→`ide&section=record`, `environment`→`ide&section=settings` (+ `settings=` sub-tabs), `overview`→`home`.
- Legacy `view=` values for frozen surfaces redirect through the restricted SurfaceState (preserves history, no destructive change).
- Command Palette: primary entries for the five destinations; frozen views removed from palette but reachable by explicit URL for recovery.

## 4. Posture chip

Global header shows deployment posture from a real endpoint (`/v1/health` network mode or equivalent — verify endpoint exists in T2; if none reports posture, chip reads `kwairgap`/`offline` config). Values: `Restricted` (no cloud egress), `Local verification`, `Connected`. No external calls to compute it — it reflects server-reported config only.

## 5. Acceptance checks (T2 gate)

- [ ] Exactly five primary nav entries render; zero frozen ids in nav or palette
- [ ] Every legacy `view=` URL still resolves (frozen → restricted state; live → alias target)
- [ ] Deep links `?view=runs&task=<id>` and `?view=evidence&seq=<n>` work
- [ ] Keyboard/screen-reader order: five destinations in DOM order, `aria-current` on active
- [ ] Posture chip renders a real posture value; absence of endpoint ⇒ chip hidden, not "Connected"
