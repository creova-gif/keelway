import type { PlatformViewId, RailSection, SettingsSubSection } from "@/lib/types";

/* ==========================================================================
   URL Routing — deep links, history, refresh-safe state
   --------------------------------------------------------------------------
   The dev-app is a local-first SPA; routing is derived state over
   `?view=` query params rather than a framework router (zero new deps).

   Grammar (all params optional, unknown foreign params are preserved):
     ?view=<PlatformViewId>      primary view — the 12-view rail
     &section=<RailSection>      IDE rail section (tasks|files|record|settings)
     &settings=<SubSection>      settings sub-section (only when section=settings)
     &task=<SidebarTaskItem.id>  active task — serialized only for view=ide
     &seq=<number>               selected record-ledger sequence number
   ========================================================================== */

export const ROUTABLE_VIEW_IDS: readonly PlatformViewId[] = [
  "home",
  "ide",
  "agents",
  "chat",
  "pm",
  "product",
  "automation",
  "marketplace",
  "security",
  "docs",
  "operations",
  "nocode",
];

export function isPlatformViewId(value: string | null | undefined): value is PlatformViewId {
  return (
    value === "home" ||
    value === "ide" ||
    value === "agents" ||
    value === "chat" ||
    value === "pm" ||
    value === "product" ||
    value === "automation" ||
    value === "marketplace" ||
    value === "security" ||
    value === "docs" ||
    value === "operations" ||
    value === "nocode"
  );
}

/** Route params owned by the router — anything else in the query string
 *  (token, chrome, companion, onboarding, dev flags) is preserved untouched. */
const OWNED_PARAMS = ["view", "section", "settings", "task", "seq", "agent", "workspace"] as const;

export interface KeelwayRoute {
  view?: PlatformViewId;
  section?: RailSection;
  settings?: SettingsSubSection;
  task?: string;
  seq?: number;
  agent?: string;
  workspace?: string;
}

export interface ParsedRoute extends KeelwayRoute {
  /** True when a `view` param was present but not a known view id. */
  invalidView: boolean;
  /** True when a `seq` param was present but not a positive integer. */
  invalidSeq: boolean;
}

export function parseKeelwayRoute(search: string): ParsedRoute {
  const parsed: ParsedRoute = { invalidView: false, invalidSeq: false };
  try {
    const params = new URLSearchParams(search);
    const rawView = params.get("view");
    if (rawView !== null) {
      if (isPlatformViewId(rawView)) parsed.view = rawView;
      else parsed.invalidView = true;
    }
    const rawTask = params.get("task");
    if (rawTask !== null && rawTask.length > 0 && rawTask.length <= 128 && !/[?&#]/.test(rawTask)) {
      parsed.task = rawTask;
    }
    const rawSeq = params.get("seq");
    if (rawSeq !== null) {
      const n = Number(rawSeq);
      if (Number.isInteger(n) && n > 0 && n <= 999_999_999) parsed.seq = n;
      else parsed.invalidSeq = true;
    }
    const rawAgent = params.get("agent");
    if (rawAgent !== null && rawAgent.length > 0 && rawAgent.length <= 128 && !/[?&#]/.test(rawAgent)) {
      parsed.agent = rawAgent;
    }
    const rawWorkspace = params.get("workspace");
    if (rawWorkspace !== null && rawWorkspace.length > 0 && rawWorkspace.length <= 128 && !/[?&#]/.test(rawWorkspace)) {
      parsed.workspace = rawWorkspace;
    }
  } catch {
    /* constrained env — return defaults */
  }
  return parsed;
}

/** Write the owned route params onto `url`, preserving every foreign param. */
export function applyRouteToUrl(url: URL, route: KeelwayRoute): void {
  for (const key of OWNED_PARAMS) url.searchParams.delete(key);
  if (route.view) url.searchParams.set("view", route.view);
  if (route.section) url.searchParams.set("section", route.section);
  if (route.section === "settings" && route.settings) {
    url.searchParams.set("settings", route.settings);
  }
  if (route.task) url.searchParams.set("task", route.task);
  if (typeof route.seq === "number") url.searchParams.set("seq", String(route.seq));
  if (route.agent) url.searchParams.set("agent", route.agent);
  if (route.workspace) url.searchParams.set("workspace", route.workspace);
}

const VIEW_TITLES: Record<PlatformViewId, string> = {
  home: "Home",
  ide: "IDE",
  agents: "Agents",
  chat: "Chat",
  pm: "Project Manager",
  product: "Product",
  automation: "Automation",
  marketplace: "Marketplace",
  security: "Security",
  docs: "Documentation",
  operations: "Operations",
  nocode: "No-Code Builder",
};

export function routeDocumentTitle(view: PlatformViewId): string {
  return `Keelway — ${VIEW_TITLES[view]}`;
}
