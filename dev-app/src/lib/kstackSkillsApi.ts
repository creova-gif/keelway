import { getStudioToken } from "@/lib/api";
import { KSTACK_SKILLS_FIXTURE, type KstackSkillFixture } from "@/lib/kstackSkillsFixture";

export type KstackSkillSource = "registry" | "bundled" | "unreachable";

export interface KstackSkillItem extends KstackSkillFixture {
  digestSha256: string | null;
  pinned: boolean | null;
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
    version: String(raw.version ?? "unreported"),
    role: String(raw.role ?? "unreported"),
    description: String(raw.description ?? ""),
    permissions: Array.isArray(raw.permissions) ? raw.permissions.map(String) : [],
    inputs: toStringMap(contract.inputs),
    outputs: toStringMap(contract.outputs),
    digestSha256: typeof raw.digest_sha256 === "string" ? raw.digest_sha256 : null,
    pinned: typeof raw.pinned === "boolean" ? raw.pinned : null,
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
      pinned: null,
      revoked: false,
      source: "bundled" as const,
    })),
  };
}

export interface KstackSkillValidation {
  valid: boolean;
  errors: string[];
  skill: KstackSkillItem | null;
}

function authHeaders(): Headers {
  const headers = new Headers({
    Accept: "application/json",
    "Content-Type": "application/json",
  });
  const token = getStudioToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("X-Studio-Token", token);
    headers.set("X-Keelway-Token", token);
  }
  return headers;
}

async function postKstackJson(path: string, body: unknown): Promise<{ status: number; data: unknown }> {
  const res = await fetch(buildKstackUrl(path), {
    method: "POST",
    credentials: "same-origin",
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  const data: unknown = await res.json().catch(() => null);
  return { status: res.status, data };
}

function validationErrorMessage(data: unknown, fallback: string): string {
  if (isRecord(data) && typeof data.detail === "string" && data.detail) return data.detail;
  return fallback;
}

/** Dry-run a SKILL.md source against the registry validator. */
export async function validateKstackSkill(content: string): Promise<KstackSkillValidation> {
  try {
    const { status, data } = await postKstackJson("/v1/kstack/skills/validate", { content });
    if (status !== 200 || !isRecord(data)) {
      return { valid: false, errors: ["Skill validation endpoint unavailable"], skill: null };
    }
    return {
      valid: data.valid === true,
      errors: Array.isArray(data.errors) ? data.errors.map(String) : [],
      skill: isRecord(data.skill) ? decodeRegistrySkill(data.skill) : null,
    };
  } catch {
    return { valid: false, errors: ["Skill validation request failed"], skill: null };
  }
}

export type AuthorKstackSkillResult =
  | { ok: true; skill: KstackSkillItem }
  | { ok: false; error: string };

/** Validate + register a custom SKILL.md into the registry (audited). */
export async function authorKstackSkill(content: string): Promise<AuthorKstackSkillResult> {
  try {
    const { status, data } = await postKstackJson("/v1/kstack/skills/author", { content });
    if (status === 200 && isRecord(data)) {
      const skill = decodeRegistrySkill(data);
      if (skill) return { ok: true, skill };
    }
    return { ok: false, error: validationErrorMessage(data, `Skill authoring rejected (HTTP ${status})`) };
  } catch {
    return { ok: false, error: "Skill authoring request failed" };
  }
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
    if (!res.ok) return shouldSkipUnmockedTestFetch() ? bundledCatalog() : { source: "unreachable", skills: [] };
    const data: unknown = await res.json();
    if (!Array.isArray(data)) return shouldSkipUnmockedTestFetch() ? bundledCatalog() : { source: "unreachable", skills: [] };
    const skills = data
      .map(decodeRegistrySkill)
      .filter((s): s is KstackSkillItem => s !== null && !s.revoked);
    return { source: "registry", skills };
  } catch {
    return shouldSkipUnmockedTestFetch() ? bundledCatalog() : { source: "unreachable", skills: [] };
  }
}
