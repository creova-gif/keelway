import type { EgressBarMode } from "@/lib/types";

/* ==========================================================================
   Cross-tab state sync — BroadcastChannel "keelway.app-state"
   --------------------------------------------------------------------------
   The air-gap posture is fail-closed: a workspace open in two windows must
   not let one window keep cloud egress enabled after another locks it.
   `toggleAirGap` is a server-side setting — the toggling tab already POSTed
   it, so other tabs adopt the broadcast posture without re-calling the API.
   ========================================================================== */

export interface CrossTabMessage {
  kind: "air-gap";
  airGapLocked: boolean;
  mode: EgressBarMode;
  origin: string;
}

const CHANNEL_NAME = "keelway.app-state";
const tabId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

let channel: BroadcastChannel | null = null;

function getChannel(): BroadcastChannel | null {
  if (channel) return channel;
  try {
    channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL_NAME) : null;
  } catch {
    channel = null;
  }
  return channel;
}

/** Publish the server-reconciled air-gap posture to sibling tabs. */
export function publishAirGapState(airGapLocked: boolean, mode: EgressBarMode): void {
  const ch = getChannel();
  if (!ch) return;
  try {
    ch.postMessage({ kind: "air-gap", airGapLocked, mode, origin: tabId } satisfies CrossTabMessage);
  } catch {
    /* best-effort — constrained envs without BroadcastChannel degrade silently */
  }
}

/** Subscribe to posture broadcasts from sibling tabs. Returns an unsubscribe. */
export function subscribeCrossTabState(
  handler: (message: CrossTabMessage) => void,
): () => void {
  const ch = getChannel();
  if (!ch) return () => {};
  const listener = (event: MessageEvent): void => {
    const msg = event.data as Partial<CrossTabMessage> | undefined;
    if (
      msg &&
      typeof msg === "object" &&
      msg.kind === "air-gap" &&
      typeof msg.airGapLocked === "boolean" &&
      msg.origin !== tabId
    ) {
      handler(msg as CrossTabMessage);
    }
  };
  ch.addEventListener("message", listener);
  return () => ch.removeEventListener("message", listener);
}
