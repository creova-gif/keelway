# KEEL-MOB-007 — Mobile companion: "Open studio" deep link (Paper 25.21-c3)

- **Status**: READY_FOR_REVIEW
- **Agent**: Devin
- **Date**: 2026-12-02
- **Branch**: `feature/keel-mob-007-mobile-companion`

## Objective

Close the last gap on the Paper 25.21-c3 mobile companion artboard
("Watch from your pocket. Act on your desk."): the spec calls for an
**"Open on desktop"** affordance that deep-links from the phone back to
the local Studio. The RN app already shipped read-mostly monitoring,
biometric-gated approvals, receipts with on-device Merkle verify, and the
air-gap toggle (KEEL-MOB-001..006); the only missing piece was the
cross-device link.

## Changes

- `mobile/src/screens/MissionControlScreen.tsx`
  - New footer `TouchableOpacity` (`testID="open-studio"`,
    `accessibilityRole="link"`) that calls
    `Linking.openURL(conn.baseUrl)` — opens the paired Studio origin in
    the device browser. Failure surfaces the existing `t.unreachable`
    notice; it never fabricates a connection.
- `mobile/src/i18n/index.ts`
  - New `openStudio` string in all four locales (en / sw / fr / ar).

## Honest-state notes

- The link opens the **same origin the phone is already paired to**
  (`conn.baseUrl` from the `keelway mobile pair` link). No new auth
  surface, no token appended — the Studio's own pairing/token flow
  governs the browser session.
- Deliberate spec divergence (unchanged): the C3 artboard scopes V1 to
  read-only, but KEEL-MOB-003 shipped permission- and
  biometric-gated approvals on-device. That decision stands; this task
  only adds the missing deep link.

## Verification

- `npm run typecheck` (mobile): clean
- `npm test` (`bun test`): 12 pass / 0 fail
- No device/simulator toolchain on this host — same caveat as MOB-005/006;
  verification is tsc + unit tests + prior `expo export` bundling.

## Files modified

- `mobile/src/screens/MissionControlScreen.tsx`
- `mobile/src/i18n/index.ts`
- `docs/agent-operations/tasks/KEEL-MOB-007.md` (this file)
- `docs/agent-operations/ACTIVE_TASKS.md`
- `docs/design/IMPLEMENTATION_TRACEABILITY.md`
