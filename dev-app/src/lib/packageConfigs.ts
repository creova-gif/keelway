/* ==========================================================================
   Marketplace package configs — scoped write path + env var ref persist
   locally so "Save" is a real durable action, not a session-only flag.
   LocalStorage only, local-only (same boundary as workspaceLinks).
   ========================================================================== */

export interface PersistedPackageConfig {
  writeScope: string;
  envSecretRef: string;
}

const STORAGE_KEY = "keelway.packageConfigs";
const MAX_PERSISTED = 50;

function isPersistedConfig(v: unknown): v is PersistedPackageConfig {
  if (!v || typeof v !== "object") return false;
  const c = v as Partial<PersistedPackageConfig>;
  return typeof c.writeScope === "string" && typeof c.envSecretRef === "string";
}

export function readPersistedPackageConfigs(): Record<string, PersistedPackageConfig> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, PersistedPackageConfig> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (isPersistedConfig(value)) out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export function persistPackageConfig(pkgId: string, config: PersistedPackageConfig): boolean {
  try {
    const all = readPersistedPackageConfigs();
    all[pkgId] = config;
    const entries = Object.entries(all).slice(-MAX_PERSISTED);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
    return true;
  } catch {
    return false;
  }
}
