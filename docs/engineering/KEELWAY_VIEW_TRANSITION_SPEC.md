# Keelway Dev-App — View-Transition State Specification

> Formalizes the implemented transition semantics of the 12-view SPA shell.
> This is a specification **of** the code — not a runtime machine. When a
> transition violates this spec, that's a bug; when the spec needs to
> change, update code + spec + tests together.
> Owned params: `view`, `section`, `settings`, `task`, `seq`, `agent`
> (`src/lib/routing.ts` `OWNED_PARAMS`). Foreign params (`token`, `chrome`,
> `companion`, `onboarding`) are never written or dropped by the router.

## 1. States

**View axis** (exactly one active): `home`, `ide`, `agents`, `chat`, `pm`,
`product`, `automation`, `marketplace`, `security`, `docs`, `operations`,
`nocode`. Default/boot state: `ide` (or URL-derived).

**Overlay axis** (independent of view): `palette-open` / `palette-closed`;
`onboarding-open` / `onboarding-closed`. Overlays do not change `view`.

**Context (view-scoped params)**:

| Param | Legal views | Backing state |
| --- | --- | --- |
| `section`, `settings` | `ide` only | `activeSection`, `settingsSubSection` |
| `task` | `ide`, `chat` | `activeTaskId` |
| `seq` | any (record-ledger selection) | `recordSelectedSeq` |
| `agent` | `agents` only | `activeAgentProfileId` → controlled `profiledAgentId` |

## 2. Transitions

| Name | Trigger | Effects | History |
| --- | --- | --- | --- |
| `nav` | rail click, palette Enter, journey bar, deep handlers (`onJumpToIdeTask`, `handleSelectSection`, recovery nav) | `setPlatformView` → mirror writes URL, `document.title`, boundary `resetKey` clears crashed-view state | `pushState` |
| `boot` | first mount | `readInitialUrlState` → initial state | `replaceState` normalize (no phantom entry) |
| `pop` | `popstate` (browser back/forward) | full-route restore: view + section + settings + task + seq + agent | none (browser-owned) |
| `recover` | unknown `view`/`seq`/`task`/`agent` at boot or pop | default/close + `route-failure` diagnostic + polite live-region announcement | normalize via mirror |

`handleSelectSection` is a compound transition: `setPlatformView("ide")` +
`setActiveSection` — one logical navigation, one history entry.

## 3. Guards

- **Global keyboard shortcuts are suppressed while any `[role="dialog"]`
  or `[role="alertdialog"]` exists** — covers ⌘K, ⌘1/⌘3, F6, Alt+A. Mouse
  nav is not guarded (dialogs are modal in Radix anyway).
- `agent` serializes only when `view=agents` **and** the id resolves
  against the agent list; stale/unresolvable ids are dropped from the URL.
- `task`/`section`/`settings` serialize only on their legal views (see §1).
- `setActiveAgentProfileId` validates `popstate` values against `agents`;
  `task` validates against `tasks`.
- Error boundary: `resetKey = platformView` — leaving a crashed view
  unmounts the fallback; returning mounts a fresh view.

## 4. Invariants (each has automated evidence)

1. After every settled transition, the URL reflects current owned state —
   the URL never lies about state. (`url-routing.test.tsx`, live CDP)
2. `agent` in URL ⇔ profile panel open on Agents view. (routing suite 096,
   live CDP)
3. Foreign params survive every transition verbatim. (suite + live CDP)
4. A transition into a view with a `faultView` match crashes → boundary →
   recovery transitions to `ide` → re-entry renders clean.
   (`evidence/KEEL-APP-096/` drill)
5. Overlay open/close never alters owned params. (APP-093 evidence)
6. Offline/backend-dead does not inhibit `nav`/`pop` transitions.
   (backend-kill drill, `evidence/KEEL-APP-095/`)

## 5. Non-goals (honest)

- No nested per-view state machines are specified — view-internal flows
  (builder wizard, dry-run, live stream) keep local state and are out of
  scope until they gain URL-level significance.
- No transition animation spec — instant mount/unmount.
- Runtime-created custom agents are not link-stable (see
  `KEELWAY_APPLICATION_ROUTE_REGISTRY.md`).
