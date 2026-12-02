import { getStudioToken } from "@/lib/api";
import { KSTACK_SKILLS_FIXTURE, type KstackSkillFixture } from "@/lib/kstackSkillsFixture";

export type KstackSkillSource = "registry" | "bundled";

export interface KstackSkillItem extends KstackSkillFixture {
  digestSha256: string | null;
  pinned: boolean;
  revoked: boolean;
  source: KstackSkillSource;
}

export interface KstackSkillsSnapshot {
  skills: KstackSkillItem[];
  source: KstackSkillSource;
}

const INITIAL_FETCH_FN = typeof globalThis.fetch === "function" ? globalThis.fetch : undefined;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function shouldSkipUnmockedTestFetch(): boolean {
  if (import.meta.env.MODE !== "test") return false;
  if (typeof globalThis.fetch !== "function") return true;
  return (
    !("mock" in (globalThis.fetch as unknown as Record<string, unknown>)) &&
    globalThis.fetch === INITIAL_FETCH_FN
  );
}

function buildKstackUrl(path: string, query?: Record<string, string | undefined>): string {
  if (!path.startsWith("/v1/kstack/")) {
    throw new Error(`Security violation: kstackSkillsApi allows only /v1/kstack/* paths, got ${path}`);
  }
  const search = new URLSearchParams();
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v) search.set(k, v);
    }
  }
  const token = getStudioToken();
  if (token) search.set("token", token);
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

function toStringMap(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) out[k] = String(v);
  return out;
}

function decodeRegistrySkill(raw: unknown): KstackSkillItem | null {
  if (!isRecord(raw) || typeof raw.name !== "string") return null;
  const contract = isRecord(raw.contract) ? raw.contract : {};
  const name = raw.name;
  return {
    id: name.includes("/") ? name.split("/").pop()! : name,
    name,
    version: String(raw.version ?? "0.0.0"),
    role: String(raw.role ?? "general"),
    description: String(raw.description ?? ""),
    permissions: Array.isArray(raw.permissions) ? raw.permissions.map(String) : [],
    inputs: toStringMap(contract.inputs),
    outputs: toStringMap(contract.outputs),
    digestSha256: typeof raw.digest_sha256 === "string" ? raw.digest_sha256 : null,
    pinned: raw.pinned !== false,
    revoked: raw.revoked === true,
    source: "registry",
  };
}

function bundledCatalog(): KstackSkillsSnapshot {
  return {
    source: "bundled",
    skills: KSTACK_SKILLS_FIXTURE.map((s) => ({
      ...s,
      digestSha256: null,
      pinned: true,
      revoked: false,
      source: "bundled" as const,
    })),
  };
}

export async function fetchKstackSkills(
  includeRevoked = false,
): Promise<KstackSkillsSnapshot> {
  const url = buildKstackUrl("/v1/kstack/skills", includeRevoked ? { include_revoked: "true" } : undefined);
  if (shouldSkipUnmockedTestFetch()) return bundledCatalog();
  try {
    const headers = new Headers({ Accept: "application/json" });
    const token = getStudioToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
      headers.set("X-Studio-Token", token);
      headers.set("X-Keelway-Token", token);
    }
    const res = await fetch(url, { credentials: "same-origin", headers });
    if (!res.ok) return bundledCatalog();
    const data: unknown = await res.json();
    if (!Array.isArray(data)) return bundledCatalog();
    const skills = data
      .map(decodeRegistrySkill)
      .filter((s): s is KstackSkillItem => s !== null && !s.revoked);
    if (skills.length === 0) return bundledCatalog();
    return { source: "registry", skills };
  } catch {
    return bundledCatalog();
  }
}
