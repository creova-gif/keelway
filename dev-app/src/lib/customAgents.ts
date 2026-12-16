import { INITIAL_LIFECYCLE_AGENTS } from "@/lib/platformData";
import type { LifecycleAgentItem } from "@/lib/platformData";

/* ==========================================================================
   Custom-agent persistence — builder-created agents survive reloads so
   `?agent=<id>` deep links stay stable. LocalStorage only, local-only, never
   egressed; mirrors the app's "workspace stays local" posture.
   ========================================================================== */

const STORAGE_KEY = "keelway.custom-agents";
const MAX_PERSISTED = 50;

/** Shape-check a candidate so corrupt JSON can't poison the agents list. */
function isLifecycleAgentItem(v: unknown): v is LifecycleAgentItem {
  if (!v || typeof v !== "object") return false;
  const a = v as Partial<LifecycleAgentItem>;
  return (
    typeof a.id === "string" &&
    typeof a.name === "string" &&
    typeof a.roleTitle === "string" &&
    typeof a.plainSummary === "string" &&
    typeof a.stage === "string" &&
    typeof a.defaultModel === "string" &&
    Array.isArray(a.tools) &&
    a.tools.every((t) => typeof t === "string") &&
    typeof a.requiresP10 === "boolean" &&
    typeof a.promptVersion === "string" &&
    (a.status === "ready" || a.status === "running" || a.status === "needs_approval")
  );
}

/** Read persisted custom agents (empty on corrupt/missing storage). */
export function readPersistedCustomAgents(): LifecycleAgentItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isLifecycleAgentItem).slice(0, MAX_PERSISTED);
  } catch {
    return [];
  }
}

/** Upsert a custom agent into persistence (most-recent-first, capped). */
export function persistCustomAgent(agent: LifecycleAgentItem): void {
  try {
    const rest = readPersistedCustomAgents().filter((a) => a.id !== agent.id);
    const next = [agent, ...rest].slice(0, MAX_PERSISTED);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* storage full / private mode — persistence is best-effort */
  }
}

/** Initial agent pool: persisted customs first; the static seed list is a test fixture. */
export function initialAgentPool(): LifecycleAgentItem[] {
  const seeds = import.meta.env.MODE === "test" ? INITIAL_LIFECYCLE_AGENTS : [];
  return [...readPersistedCustomAgents(), ...seeds];
}

/** Does an `?agent=` id resolve in the boot-time pool (static ∪ persisted)? */
export function isKnownAgentId(id: string): boolean {
  return initialAgentPool().some((a) => a.id === id);
}
