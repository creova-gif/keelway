import {
  DEFAULT_WORKSPACES,
  type WorkspaceDirectoryItem,
} from "@/lib/platformRuntimeApi";

/* ==========================================================================
   Workspace persistence — locally-created workspaces survive reloads so
   `?workspace=<id>` deep links stay stable. LocalStorage only, local-only.
   ========================================================================== */

const STORAGE_KEY = "keelway.workspaces";
const MAX_PERSISTED = 25;

function isWorkspaceItem(v: unknown): v is WorkspaceDirectoryItem {
  if (!v || typeof v !== "object") return false;
  const w = v as Partial<WorkspaceDirectoryItem>;
  return (
    typeof w.id === "string" &&
    typeof w.name === "string" &&
    typeof w.branch === "string"
  );
}

export function readPersistedWorkspaces(): WorkspaceDirectoryItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isWorkspaceItem).slice(0, MAX_PERSISTED);
  } catch {
    return [];
  }
}

export function persistWorkspace(ws: WorkspaceDirectoryItem): void {
  try {
    const rest = readPersistedWorkspaces().filter((w) => w.id !== ws.id);
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([ws, ...rest].slice(0, MAX_PERSISTED)),
    );
  } catch {
    /* best-effort */
  }
}

export function unpersistWorkspace(id: string): void {
  try {
    const rest = readPersistedWorkspaces().filter((w) => w.id !== id);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rest));
  } catch {
    /* best-effort */
  }
}

/** Boot-time pool: default directory ∪ locally-created persisted entries. */
export function initialWorkspacePool(): WorkspaceDirectoryItem[] {
  const seen = new Set(DEFAULT_WORKSPACES.map((w) => w.id));
  const extras = readPersistedWorkspaces().filter((w) => !seen.has(w.id));
  return [...DEFAULT_WORKSPACES, ...extras];
}

export function isKnownWorkspaceId(id: string): boolean {
  return initialWorkspacePool().some((w) => w.id === id);
}
