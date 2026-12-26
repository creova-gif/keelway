import type { PlatformViewId, RailSection } from "@/lib/types";

/* ==========================================================================
   P4 Console — five-destination information architecture
   --------------------------------------------------------------------------
   The 12-view dev-app rail collapses into five console destinations
   (docs/design/p4/IA_AND_NAV.md). Destination ids are *URL aliases only* —
   they never appear in state; `parseKeelwayRoute` translates them to the
   canonical `view/section/pane` composite. Frozen views keep live routes
   but render a restricted SurfaceState and leave nav/palette.
   ========================================================================== */

export const CONSOLE_DESTINATION_IDS = [
  "overview",
  "runs",
  "approvals",
  "evidence",
  "environment",
] as const;

export type ConsoleDestinationId = (typeof CONSOLE_DESTINATION_IDS)[number];

/** Founder decision #7 / FEATURE_DISPOSITION — hidden surfaces, routes live. */
export const FROZEN_VIEW_IDS = [
  "chat",
  "pm",
  "product",
  "automation",
  "marketplace",
  "docs",
  "nocode",
] as const;

export type FrozenViewId = (typeof FROZEN_VIEW_IDS)[number];

export function isConsoleDestinationId(value: string | null | undefined): value is ConsoleDestinationId {
  return (CONSOLE_DESTINATION_IDS as readonly string[]).includes(value ?? "");
}

export function isFrozenView(view: string | null | undefined): view is FrozenViewId {
  return (FROZEN_VIEW_IDS as readonly string[]).includes(view ?? "");
}

/** Default = frozen. `VITE_KW_FROZEN_VIEWS=off` or localStorage
 *  `kw.frozen_views=off` restores the legacy 12-view surfaces — a
 *  presentation-only recovery hatch, no code edits required. */
export function frozenViewsEnabled(): boolean {
  if (import.meta.env.VITE_KW_FROZEN_VIEWS === "off") return false;
  try {
    if (typeof localStorage !== "undefined" && localStorage.getItem("kw.frozen_views") === "off") {
      return false;
    }
  } catch {
    /* non-browser or privacy-restricted env — stay frozen */
  }
  return true;
}

export interface ConsoleRoutePieces {
  view?: string;
  section?: string;
  pane?: string;
}

/** Destination → canonical composite route. Aliases are 1:1 per IA_AND_NAV §3;
 *  explicit `section=`/`pane=` params still beat these defaults in the parser. */
export const DESTINATION_ROUTE: Record<
  ConsoleDestinationId,
  { view: PlatformViewId; section?: RailSection; pane?: string }
> = {
  overview: { view: "home" },
  runs: { view: "ide", section: "tasks" },
  approvals: { view: "ide", section: "tasks", pane: "approvals" },
  evidence: { view: "ide", section: "record" },
  environment: { view: "ide", section: "settings" },
};

/** Composite route → owning destination, for nav highlight. Fold-pending
 *  legacy views (agents/security/operations) highlight Environment — their
 *  surfaces fold there in T7; the mapping is presentational only. Routes with
 *  no owning destination (frozen surfaces) return null — highlight nothing
 *  rather than the wrong destination. */
export function destinationForRoute(route: ConsoleRoutePieces): ConsoleDestinationId | null {
  if (route.view === "home") return "overview";
  if (route.view === "ide") {
    if (route.section === "record") return "evidence";
    if (route.section === "settings") return "environment";
    if ((route.section === "tasks" || route.section === undefined) && route.pane === "approvals") {
      return "approvals";
    }
    return "runs";
  }
  if (route.view === "agents" || route.view === "security" || route.view === "operations") {
    return "environment";
  }
  return null;
}

export const DESTINATION_META: Record<ConsoleDestinationId, { label: string; capability: string }> = {
  overview: { label: "Overview", capability: "Attention items, gates, fleet & sovereignty" },
  runs: { label: "Runs", capability: "Task queue, session workspace, files & sandbox" },
  approvals: { label: "Approvals", capability: "P-10 human-only gate queue" },
  evidence: { label: "Evidence", capability: "SHA-256 Record ledger & audit bundles" },
  environment: { label: "Environment", capability: "Settings, fleet, agents & sovereign posture" },
};
