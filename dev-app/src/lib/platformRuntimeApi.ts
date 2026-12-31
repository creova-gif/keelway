import { getStudioToken } from "@/lib/api";

export type RbacRoleId = "owner" | "admin" | "builder" | "operator" | "viewer";
export type LiveExecutionStatus = "idle" | "streaming" | "awaiting_p10_approval" | "completed" | "aborted" | "unreachable" | "incomplete";

export interface WorkspaceDirectoryItem {
  id: string; name: string; branch: string; path?: string;
  /** Wire isolation mode (server enum) or "unreported" when absent/unknown —
   *  never coerce unknown values to a real mode. */
  isolationMode?: "seatbelt_local" | "airgap_strict" | "container_isolated" | "dedicated_vpc"
    | "sqlite_wal_local" | "airgap_seatbelt" | "vpc_tenant" | "unreported";
}
const ISOLATION_MODES = new Set([
  "seatbelt_local", "airgap_strict", "container_isolated", "dedicated_vpc",
  "sqlite_wal_local", "airgap_seatbelt", "vpc_tenant",
]);
export interface VaultSecretMetaItem {
  name: string; namespace: string; maskedPreview?: string; fingerprintSha256?: string;
  version?: number; cipher?: string; updatedAt?: string; seeded?: boolean;
}
export interface WebhookEndpointItem {
  id: string; url: string; events: string[]; description: string;
  active: boolean | null; createdAt?: string; lastSignature?: string; seeded?: boolean;
}
export interface WebhookDeliveryReceipt {
  webhookId: string; eventId: string; eventType: string;
  signatureHeader: string; timestamp: string; status: "delivered" | "recorded_local" | "verified_local" | "unreachable" | "unreported" | "failed";
}
export interface LiveExecutionEvent {
  seq: number; runId: string;
  type: "run.started" | "step.tool_call" | "step.completed" | "p10.held" | "p10.approved" | "p10.denied" | "run.completed" | "run.aborted" | "runtime.unreachable" | "unreported";
  label: string; detail: string; timestamp: string; receiptSha256?: string; status?: LiveExecutionStatus;
  /** True when the event was scripted locally — never presented as ledger truth. */
  simulated?: boolean;
}
export interface PricingPersonaVerdict {
  name: string; role: string; recommendedTier: string; stance: "supportive" | "skeptical" | "unreported"; rationale: string; wtpMonthlyUsd: number | null;
}
export interface PricingSimulationResult {
  scheduleId: string; seats: number; monthlyApiSpendUsd: number; proAnnualUsd?: 29; byomAnnualUsd?: 15;
  supportiveRate: number | null; legacySupportiveRate: number | null; hiddenFeeDistrustScore: number | null; pricingHealthScore: number | null;
  proGrossMarginP50Pct: number | null; proGrossMarginP95Pct: number | null; byomGrossMarginPct: number | null; proxyTaxSavingsMonthlyUsd: number | null;
  personas: PricingPersonaVerdict[]; reportSummary: string; simulated?: boolean;
}

export const DEFAULT_WORKSPACES: WorkspaceDirectoryItem[] = [
  { id: "default", name: "Sovereign Core", branch: "feat/unified-dev-app", path: "/workspace/keelway", isolationMode: "sqlite_wal_local" },
  { id: "hipaa-intake", name: "HIPAA Sandbox", branch: "feat/hipaa-intake", path: "/workspace/hipaa-intake", isolationMode: "airgap_seatbelt" },
  { id: "finops-eu", name: "EU FinOps Ledger", branch: "main", path: "/workspace/finops-eu", isolationMode: "vpc_tenant" },
];

const INITIAL_FETCH_FN = typeof globalThis.fetch === "function" ? globalThis.fetch : undefined;
const SSRF_BLOCKED_HOSTS = new Set(["169.254.169.254", "metadata.google.internal", "metadata.goog", "100.100.100.200", "[fd00:ec2::254]"]);
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function shouldSkipUnmockedTestFetch(): boolean {
  if (import.meta.env.MODE !== "test") return false;
  if (typeof globalThis.fetch !== "function") return true;
  return !("mock" in (globalThis.fetch as unknown as Record<string, unknown>)) && globalThis.fetch === INITIAL_FETCH_FN;
}

export function buildRuntimeUrl(path: string, query?: Record<string, string | undefined>): string {
  if (!path.startsWith("/v1/platform/")) {
    throw new Error(`Security violation: platformRuntimeApi allows strictly /v1/platform/* paths, got ${path}`);
  }
  const search = new URLSearchParams();
  if (query) for (const [k, v] of Object.entries(query)) if (v) search.set(k, v);
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

function attachRuntimeHeaders(raw?: HeadersInit, role?: RbacRoleId, hasBody = false): Headers {
  const headers = new Headers(raw);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (hasBody && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (role) headers.set("X-Keelway-Role", role);
  const token = getStudioToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("X-Studio-Token", token);
    headers.set("X-Keelway-Token", token);
  }
  return headers;
}

async function requestRuntimeJson(path: string, init: RequestInit, query?: Record<string, string | undefined>, role?: RbacRoleId) {
  const url = buildRuntimeUrl(path, query);
  if (shouldSkipUnmockedTestFetch()) return { ok: false, status: 0, data: null as unknown };
  try {
    const res = await fetch(url, { ...init, credentials: "same-origin", headers: attachRuntimeHeaders(init.headers, role, Boolean(init.body)) });
    return { ok: res.ok, status: res.status, data: (await res.json().catch(() => null)) as unknown };
  } catch { return { ok: false, status: 0, data: null as unknown }; }
}

/**
 * A network failure (status 0) is only a success in the test environment, where
 * `shouldSkipUnmockedTestFetch` intentionally short-circuits the runtime so the
 * fixture UI flow stays exercisable. In production, status 0 means the runtime
 * never saw the mutation — it must report failure.
 */
function okOrTestEnv(res: { ok: boolean; status: number }): boolean {
  return res.ok || (res.status === 0 && shouldSkipUnmockedTestFetch());
}

export function maskSecretValue(plaintext: string): string {
  const clean = plaintext.trim();
  if (!clean) return "secr****0000";
  return clean.length <= 6 ? `${clean.slice(0, 2)}****` : `${clean.slice(0, 4)}****${clean.slice(-4)}`;
}

export function computeLocalFingerprintHex(seed: string): string {
  let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i += 1) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

export const canRbacMutateVaultOrWebhooks = (role: RbacRoleId): boolean => role !== "viewer";
export const canRbacApproveP10 = (role: RbacRoleId): boolean => role === "owner" || role === "admin" || role === "operator";

export function validateWebhookUrlClient(rawUrl: string): { valid: boolean; reason?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { valid: false, reason: "SSRF / Insecure Transport Blocked: Webhook endpoint URL is required." };
  let parsed: URL;
  try { parsed = new URL(trimmed); } catch {
    return { valid: false, reason: `SSRF / Insecure Transport Blocked: Malformed URL "${trimmed}".` };
  }
  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== "https:" && protocol !== "http:") {
    return { valid: false, reason: `SSRF / Insecure Transport Blocked: Disallowed scheme "${protocol}" (only HTTPS or loopback HTTP permitted).` };
  }
  const host = parsed.hostname.toLowerCase();
  if (SSRF_BLOCKED_HOSTS.has(host) || host.startsWith("169.254.") || (host.endsWith(".internal") && host.includes("metadata"))) {
    return { valid: false, reason: `SSRF / Insecure Transport Blocked: Cloud metadata target "${host}" is strictly forbidden.` };
  }
  if (protocol === "http:" && !LOOPBACK_HOSTS.has(host)) {
    return { valid: false, reason: `SSRF / Insecure Transport Blocked: Plaintext HTTP is rejected for non-loopback host "${host}". Use HTTPS.` };
  }
  return { valid: true };
}

export async function fetchWorkspacesList(): Promise<WorkspaceDirectoryItem[] | null> {
  const res = await requestRuntimeJson("/v1/platform/workspaces", { method: "GET" });
  if (!res.ok || !isRecord(res.data) || !Array.isArray(res.data.workspaces)) return null;
  const items = res.data.workspaces.filter(isRecord).map((w): WorkspaceDirectoryItem | null =>
    typeof w.id === "string" && typeof w.name === "string"
      ? { id: w.id, name: w.name, branch: typeof w.branch === "string" ? w.branch : "unreported", path: typeof w.path === "string" ? w.path : "" }
      : null,
  ).filter((w): w is WorkspaceDirectoryItem => w !== null);
  return items.length > 0 ? items : null;
}

export async function postCreateWorkspace(payload: { id: string; name: string; branch: string; isolationMode?: string }): Promise<{ ok: boolean; workspace: WorkspaceDirectoryItem }> {
  const body: Record<string, unknown> = { id: payload.id, name: payload.name, branch: payload.branch };
  if (payload.isolationMode !== undefined) body.isolation_mode = payload.isolationMode;
  const res = await requestRuntimeJson("/v1/platform/workspaces", {
    method: "POST", body: JSON.stringify(body),
  });
  if (!res.ok) return { ok: false, workspace: { id: payload.id, name: payload.name, branch: payload.branch } };
  const w = isRecord(res.data) ? res.data : {};
  return {
    ok: true,
    workspace: {
      id: typeof w.id === "string" ? w.id : payload.id,
      name: typeof w.name === "string" ? w.name : payload.name,
      branch: typeof w.branch === "string" ? w.branch : payload.branch,
      isolationMode: typeof w.isolation_mode === "string" && ISOLATION_MODES.has(w.isolation_mode)
        ? (w.isolation_mode as WorkspaceDirectoryItem["isolationMode"])
        : "unreported",
    },
  };
}

export async function postRbacCheck(payload: { workspaceId: string; actorId?: string; role: RbacRoleId; permission: string }): Promise<{ allowed: boolean; role: RbacRoleId; permission: string; reason: string; evaluatedLocally: boolean }> {
  const res = await requestRuntimeJson("/v1/platform/rbac/check", {
    method: "POST", body: JSON.stringify({ workspace_id: payload.workspaceId, ...(payload.actorId ? { actor_id: payload.actorId } : {}), role: payload.role, permission: payload.permission }),
  }, undefined, payload.role);
  if (res.ok && isRecord(res.data) && typeof res.data.allowed === "boolean") {
    return { allowed: res.data.allowed, role: payload.role, permission: payload.permission, reason: typeof res.data.reason === "string" && res.data.reason.length > 0 ? res.data.reason : "unreported", evaluatedLocally: false };
  }
  if (!shouldSkipUnmockedTestFetch()) {
    throw new Error(`RBAC verdict runtime unavailable (HTTP ${res.status || 503}) — no allow/deny decision was produced. Start the Keelway runtime and retry.`);
  }
  const allowed = payload.permission === "p10:approve" ? canRbacApproveP10(payload.role) : canRbacMutateVaultOrWebhooks(payload.role);
  return { allowed, role: payload.role, permission: payload.permission, reason: allowed ? `Role ${payload.role} permitted.` : `Role ${payload.role} denied for ${payload.permission}.`, evaluatedLocally: true };
}

function decodeVaultItem(raw: unknown): VaultSecretMetaItem | null {
  if (!isRecord(raw) || typeof raw.name !== "string") return null;
  const rawFp = raw.fingerprint_sha256 ?? raw.fingerprintSha256;
  const fp = typeof rawFp === "string" ? rawFp : undefined;
  return {
    name: raw.name, namespace: typeof raw.namespace === "string" ? raw.namespace : "byom",
    maskedPreview: typeof (raw.masked_preview ?? raw.maskedPreview) === "string" ? String(raw.masked_preview ?? raw.maskedPreview) : undefined,
    fingerprintSha256: fp ? (fp.startsWith("sha256:") ? fp : `sha256:${fp}`) : undefined,
    version: typeof raw.version === "number" ? raw.version : undefined,
    cipher: typeof raw.cipher === "string" ? raw.cipher : undefined,
    updatedAt: typeof (raw.updated_at ?? raw.updatedAt) === "string" ? String(raw.updated_at ?? raw.updatedAt) : undefined,
  };
}

export async function fetchVaultSecrets(workspaceId = "default"): Promise<VaultSecretMetaItem[] | null> {
  const res = await requestRuntimeJson("/v1/platform/vault/secrets", { method: "GET" }, { workspace_id: workspaceId });
  const list = isRecord(res.data) && Array.isArray(res.data.secrets) ? res.data.secrets : Array.isArray(res.data) ? res.data : null;
  return res.ok && list ? list.map(decodeVaultItem).filter((i): i is VaultSecretMetaItem => i !== null) : null;
}

export async function postVaultSecret(payload: { workspaceId?: string; name: string; namespace: string; secretValue: string; role?: RbacRoleId }): Promise<{ ok: boolean; item: VaultSecretMetaItem | null }> {
  const masked = maskSecretValue(payload.secretValue);
  const fp = `fnv1a:${computeLocalFingerprintHex(`${payload.name}:v1:${payload.secretValue.length}:${masked}`)}`;
  const res = await requestRuntimeJson("/v1/platform/vault/secrets", {
    method: "POST", body: JSON.stringify({ workspace_id: payload.workspaceId ?? "default", name: payload.name, namespace: payload.namespace, secret_value: payload.secretValue }),
  }, undefined, payload.role);
  const decoded = res.ok ? decodeVaultItem(isRecord(res.data) && isRecord(res.data.secret) ? res.data.secret : res.data) : null;
  const ok = okOrTestEnv(res) && (decoded != null || !res.ok);
  return { ok, item: decoded ?? (ok ? { name: payload.name, namespace: payload.namespace, maskedPreview: masked, fingerprintSha256: fp, version: 1, cipher: "AES-256-GCM" as const, updatedAt: "unreported", seeded: true } : null) };
}

export async function postRotateVaultSecret(payload: { workspaceId?: string; name: string; namespace?: string; secretValue: string; currentVersion?: number; currentMask?: string; role?: RbacRoleId }): Promise<{ ok: boolean; item: VaultSecretMetaItem | null }> {
  const trimmed = payload.secretValue.trim();
  if (!trimmed) return { ok: false, item: null };
  const nextVer = payload.currentVersion != null ? payload.currentVersion + 1 : undefined;
  const masked = maskSecretValue(payload.secretValue);
  const fp = `fnv1a:${computeLocalFingerprintHex(`${payload.name}:v${nextVer}:${masked}`)}`;
  const res = await requestRuntimeJson(`/v1/platform/vault/secrets/${encodeURIComponent(payload.name)}/rotate`, {
    method: "POST", body: JSON.stringify({ workspace_id: payload.workspaceId ?? "default", secret_value: trimmed }),
  }, undefined, payload.role);
  const decoded = res.ok ? decodeVaultItem(isRecord(res.data) && isRecord(res.data.secret) ? res.data.secret : res.data) : null;
  const ok = okOrTestEnv(res) && (decoded != null || !res.ok);
  return { ok, item: decoded ?? (ok ? { name: payload.name, namespace: payload.namespace ?? "byom", maskedPreview: masked, fingerprintSha256: fp, version: nextVer, cipher: "AES-256-GCM" as const, updatedAt: "unreported", seeded: true } : null) };
}

export async function deleteVaultSecret(name: string, workspaceId = "default", role?: RbacRoleId): Promise<{ ok: boolean }> {
  const res = await requestRuntimeJson(`/v1/platform/vault/secrets/${encodeURIComponent(name)}`, { method: "DELETE" }, { workspace_id: workspaceId }, role);
  return { ok: okOrTestEnv(res) };
}

export async function fetchWebhooks(workspaceId = "default"): Promise<WebhookEndpointItem[] | null> {
  const res = await requestRuntimeJson("/v1/platform/webhooks", { method: "GET" }, { workspace_id: workspaceId });
  const list = isRecord(res.data) && Array.isArray(res.data.webhooks) ? res.data.webhooks : null;
  if (!res.ok || !list) return null;
  return list.filter(isRecord).flatMap((w) => {
    const rawId = w.id ?? w.webhook_id;
    if (typeof rawId !== "string" || !w.url) return [];
    return [{
      id: rawId, url: String(w.url),
      events: Array.isArray(w.events) ? w.events.map(String) : [],
      description: typeof w.description === "string" && w.description ? w.description : "unreported",
      active: typeof w.active === "boolean" ? w.active : null,
      createdAt: typeof w.created_at === "string" ? w.created_at : typeof w.createdAt === "string" ? w.createdAt : undefined,
    }];
  });
}

export async function postCreateWebhook(payload: { workspaceId?: string; url: string; events: string[]; description?: string; role?: RbacRoleId }): Promise<{ ok: boolean; error?: string; webhook?: WebhookEndpointItem }> {
  const check = validateWebhookUrlClient(payload.url);
  if (!check.valid) return { ok: false, error: check.reason };
  const res = await requestRuntimeJson("/v1/platform/webhooks", {
    method: "POST", body: JSON.stringify({ workspace_id: payload.workspaceId ?? "default", url: payload.url.trim(), events: payload.events, ...(payload.description !== undefined ? { description: payload.description } : {}) }),
  }, undefined, payload.role);
  if (!okOrTestEnv(res)) {
    if (res.status === 0) return { ok: false, error: "Runtime unreachable — webhook registration was not committed. Start the Keelway runtime and retry." };
    const detail = isRecord(res.data) && typeof res.data.detail === "string" ? res.data.detail : "Endpoint rejected by SSRF / RBAC policy.";
    return { ok: false, error: `SSRF / Insecure Transport Blocked: ${detail}` };
  }
  const raw = isRecord(res.data) && isRecord(res.data.webhook) ? res.data.webhook : isRecord(res.data) ? res.data : {};
  const wireId = typeof (raw.id ?? raw.webhook_id) === "string" ? String(raw.id ?? raw.webhook_id) : null;
  const wireUrl = typeof raw.url === "string" && raw.url ? raw.url : null;
  const createdAt = typeof (raw.created_at ?? raw.createdAt) === "string" ? String(raw.created_at ?? raw.createdAt) : undefined;
  const localOnly = wireId === null || wireUrl === null;
  return { ok: true, webhook: { id: wireId ?? `wh-local-${computeLocalFingerprintHex(`${payload.workspaceId ?? "default"}:${payload.url}`).slice(0, 10)}`, url: wireUrl ?? payload.url.trim(), events: Array.isArray(raw.events) ? raw.events.filter((e): e is string => typeof e === "string") : payload.events, description: typeof raw.description === "string" && raw.description ? raw.description : "unreported", active: typeof raw.active === "boolean" ? raw.active : null, createdAt, seeded: localOnly } };
}

export async function deleteWebhook(webhookId: string, workspaceId = "default", role?: RbacRoleId): Promise<{ ok: boolean }> {
  const res = await requestRuntimeJson(`/v1/platform/webhooks/${encodeURIComponent(webhookId)}`, { method: "DELETE" }, { workspace_id: workspaceId }, role);
  return { ok: okOrTestEnv(res) };
}

export async function postTestWebhook(webhookId: string, workspaceId = "default"): Promise<WebhookDeliveryReceipt> {
  const res = await requestRuntimeJson(`/v1/platform/webhooks/${encodeURIComponent(webhookId)}/test`, { method: "POST", body: JSON.stringify({ workspace_id: workspaceId }) });
  const raw = isRecord(res.data) ? res.data : {};
  const headersObj = isRecord(raw.headers) ? raw.headers : {};
  const serverSig = raw.signature_header ?? raw.signature ?? headersObj["X-Keelway-Signature-256"];
  // Only a signature the server returned is a delivery signature. In the test
  // environment (fetch skipped) a locally computed fingerprint stands in and is
  // explicitly marked; unreachable in production reports failure plainly.
  const localSig = `fnv1a:${computeLocalFingerprintHex(`${webhookId}:ping`)}${computeLocalFingerprintHex(`${workspaceId}:hmac`)}`;
  const unreachable = res.status === 0 && !shouldSkipUnmockedTestFetch();
  const rawSig = typeof serverSig === "string" ? serverSig : localSig;
  return {
    webhookId, eventId: String(raw.event_id ?? "unreported"),
    eventType: String(raw.event_type ?? "unreported"),
    signatureHeader: unreachable ? "" : typeof serverSig === "string" ? (rawSig.startsWith("sha256=") ? rawSig : `sha256=${rawSig}`) : `${rawSig} (locally computed — not delivered)`,
    timestamp: String(raw.timestamp ?? "unreported"),
    status: unreachable
      ? "unreachable"
      : res.ok
        ? raw.status === "delivered" || raw.status === "recorded_local" || raw.status === "verified_local" || raw.status === "failed"
          ? raw.status
          : "unreported"
        : "failed",
  };
}

function decodeSseEvent(raw: unknown, fallbackRunId: string, seq: number, fallbackType?: string): LiveExecutionEvent | null {
  if (!isRecord(raw)) return null;
  const KNOWN_SSE_TYPES = new Set(["run.started", "step.tool_call", "step.completed", "p10.held", "p10.approved", "p10.denied", "run.completed", "run.aborted", "runtime.unreachable"]);
  const rawTypeStr = String(raw.type ?? raw.event ?? fallbackType ?? "unreported");
  const rawType = (KNOWN_SSE_TYPES.has(rawTypeStr) ? rawTypeStr : "unreported") as LiveExecutionEvent["type"];
  const sha = typeof (raw.receipt_sha256 ?? raw.receiptSha256 ?? raw.sha256) === "string" ? String(raw.receipt_sha256 ?? raw.receiptSha256 ?? raw.sha256) : undefined;
  return {
    seq: typeof raw.seq === "number" ? raw.seq : seq, runId: String(raw.run_id ?? raw.runId ?? fallbackRunId), type: rawType,
    label: String(raw.label ?? raw.step ?? "unreported"), detail: String(raw.detail ?? raw.message ?? "detail unreported"),
    timestamp: String(raw.timestamp ?? "unreported"),
    receiptSha256: sha ? (sha.startsWith("sha256:") ? sha : `sha256:${sha}`) : undefined,
  };
}

export async function startExecutionRunStream(params: {
  kind: "agent" | "workflow"; targetId: string; targetName?: string; objective: string;
  requiresP10?: boolean; workspaceId?: string; role?: RbacRoleId; onEvent: (ev: LiveExecutionEvent) => void;
}): Promise<{ runId: string; status: LiveExecutionStatus; events: LiveExecutionEvent[] }> {
  const requiresP10 = params.requiresP10 !== false;
  const fallbackRunId = `run_${computeLocalFingerprintHex(`${params.kind}:${params.targetId}:${params.objective}`).slice(0, 10)}`;
  const url = buildRuntimeUrl("/v1/platform/execution/runs");
  const collected: LiveExecutionEvent[] = [];
  if (!shouldSkipUnmockedTestFetch()) {
    try {
      const headers = attachRuntimeHeaders({ Accept: "text/event-stream, application/json" }, params.role, true);
      const res = await fetch(url, {
        method: "POST", credentials: "same-origin", headers,
        body: JSON.stringify({ kind: params.kind, target_id: params.targetId, objective: params.objective, requires_p10: requiresP10, stream: true, workspace_id: params.workspaceId ?? "default" }),
      });
      const ct = (res.headers.get("Content-Type") ?? "").toLowerCase();
      if (res.ok && ct.includes("text/event-stream") && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        let pendingEventName: string | undefined;
        const handleLine = (line: string) => {
          const trimmed = line.trim();
          if (!trimmed) { pendingEventName = undefined; return; }
          if (trimmed.startsWith("event:")) { pendingEventName = trimmed.slice(6).trim(); return; }
          if (!trimmed.startsWith("data:")) return;
          const payload = trimmed.slice(5).trim();
          if (payload && payload !== "[DONE]") {
            try {
              const ev = decodeSseEvent(JSON.parse(payload), fallbackRunId, collected.length + 1, pendingEventName);
              if (ev) { collected.push(ev); params.onEvent(ev); }
            } catch { /* ignore keepalive */ }
          }
          pendingEventName = undefined;
        };
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split(/\r?\n/);
          buf = lines.pop() ?? "";
          lines.forEach(handleLine);
        }
        buf += decoder.decode();
        if (buf.trim()) buf.split(/\r?\n/).forEach(handleLine);
      } else if (res.ok) {
        const json: unknown = await res.json().catch(() => null);
        if (isRecord(json) && Array.isArray(json.events)) {
          const rId = typeof json.run_id === "string" ? json.run_id : fallbackRunId;
          json.events.forEach((raw, idx) => { const ev = decodeSseEvent(raw, rId, idx + 1); if (ev) { collected.push(ev); params.onEvent(ev); } });
        }
      }
    } catch { /* offline fallback */ }
  }
  if (collected.length === 0) {
    // Runtime unreachable (or test environment): emit a clearly-marked
    // simulated preview. Never claims execution, completion, or a ledger receipt.
    const ts = `${new Date().toISOString().slice(11, 19)} UTC`;
    const sim = { simulated: true as const };
    const fallbackEvents: LiveExecutionEvent[] = [
      { seq: 1, runId: fallbackRunId, type: "run.started", label: `Would dispatch ${params.kind} (${params.targetName ?? params.targetId})`, detail: `Simulated preview — a seatbelt workspace "${params.workspaceId ?? "default"}" would be initialized for: ${params.objective}`, timestamp: ts, ...sim },
      { seq: 2, runId: fallbackRunId, type: "step.tool_call", label: "Scoped AST & policy preflight", detail: `Simulated preview — would run read-only context inspection on ${params.targetId}`, timestamp: ts, ...sim },
      { seq: 3, runId: fallbackRunId, type: "step.completed", label: "Synthesized deterministic execution plan", detail: "Simulated preview — diff & invariants would be verified in an isolated sandbox", timestamp: ts, ...sim },
      requiresP10
        ? { seq: 4, runId: fallbackRunId, type: "p10.held", label: "Held at P-10 Human-Only Checkpoint", detail: "Simulated preview — the run is not real; decisions cannot be committed while the runtime is unreachable.", timestamp: ts, status: "awaiting_p10_approval", ...sim }
        : { seq: 4, runId: fallbackRunId, type: "runtime.unreachable", label: "Runtime unreachable — simulated preview", detail: "Nothing was executed or committed to the Record ledger. Start the Keelway runtime to stream real executions.", timestamp: ts, status: "unreachable", ...sim },
    ];
    fallbackEvents.forEach((ev) => { collected.push(ev); params.onEvent(ev); });
  }
  const finalRunId = collected[0]?.runId ?? fallbackRunId;
  const terminal = collected.some((e) => e.type === "run.completed" || e.type === "run.aborted");
  const held = collected.some((e) => e.type === "p10.held") && !terminal;
  const unreachable = collected.some((e) => e.type === "runtime.unreachable") || (collected.length > 0 && collected.every((e) => e.simulated));
  const status: LiveExecutionStatus = unreachable ? "unreachable" : held ? "awaiting_p10_approval" : terminal ? "completed" : "incomplete";
  return { runId: finalRunId, status, events: collected };
}

export async function postExecutionP10Decision(params: { runId: string; decision: "approve" | "deny"; workspaceId?: string; role?: RbacRoleId }): Promise<{ ok: boolean; status: LiveExecutionStatus; events: LiveExecutionEvent[] }> {
  const res = await requestRuntimeJson(`/v1/platform/execution/runs/${encodeURIComponent(params.runId)}/p10`, {
    method: "POST", body: JSON.stringify({ decision: params.decision, ...(params.workspaceId ? { workspace_id: params.workspaceId } : {}) }),
  }, undefined, params.role);
  const rawEvents = isRecord(res.data) && Array.isArray(res.data.events) ? res.data.events : null;
  if (res.ok && rawEvents?.length) {
    const decoded = rawEvents.map((r, i) => decodeSseEvent(r, params.runId, 10 + i)).filter((e): e is LiveExecutionEvent => e !== null);
    if (decoded.length) {
      const terminal = decoded.find((e) => e.type === "run.completed" || e.type === "run.aborted");
      const stillHeld = !terminal && decoded.some((e) => e.type === "p10.held");
      const status: LiveExecutionStatus = terminal ? (terminal.type === "run.completed" ? "completed" : "aborted") : stillHeld ? "awaiting_p10_approval" : "incomplete";
      return { ok: true, status, events: decoded };
    }
  }
  const ts = `${new Date().toISOString().slice(11, 19)} UTC`;
  if (res.ok) {
    // Decision committed; runtime returned no event payload — report only what is known.
    return { ok: true, status: "incomplete", events: [
      { seq: 5, runId: params.runId, type: params.decision === "approve" ? "p10.approved" : "p10.denied", label: `Human P-10 Checkpoint ${params.decision === "approve" ? "Approved" : "Denied"}`, detail: "Decision committed by the runtime (approver identity server-resolved; no event payload returned — run state unreported).", timestamp: ts, simulated: true },
    ] };
  }
  if (!okOrTestEnv(res)) {
    // Production: network failure means the decision never reached the runtime.
    return { ok: false, status: "unreachable", events: [
      { seq: 5, runId: params.runId, type: "runtime.unreachable", simulated: true, label: `Runtime unreachable — P-10 ${params.decision} not committed`, detail: "The decision could not reach the runtime; the run remains held. Nothing was executed or rolled back.", timestamp: ts },
    ] };
  }
  // Test environment: simulated decision — labeled, never claims a ledger receipt.
  const events: LiveExecutionEvent[] = params.decision === "approve"
    ? [{ seq: 5, runId: params.runId, type: "p10.approved", label: "Human P-10 Checkpoint Approved", detail: `Simulated ${params.role ?? "unreported-role"} approval gesture · resuming stream (runtime unreachable).`, timestamp: ts, simulated: true },
       { seq: 6, runId: params.runId, type: "run.completed", label: "Execution stream completed", detail: "Simulated completion — nothing was executed or committed to the Record ledger.", timestamp: ts, status: "completed", simulated: true }]
    : [{ seq: 5, runId: params.runId, type: "p10.denied", label: "Human P-10 Checkpoint Denied", detail: `Simulated ${params.role ?? "unreported-role"} denial · sandbox rolled back (runtime unreachable).`, timestamp: ts, simulated: true },
       { seq: 6, runId: params.runId, type: "run.aborted", label: "Execution stream aborted", detail: "Simulated abort — zero workspace mutations persisted.", timestamp: ts, status: "aborted", simulated: true }];
  return { ok: true, status: params.decision === "approve" ? "completed" : "aborted", events };
}

export async function postSimulatePricing(params: {
  seats: number; monthlyApiSpendUsd: number; workspaceId?: string; role?: RbacRoleId;
}): Promise<PricingSimulationResult> {
  const seats = Math.max(1, Math.round(params.seats || 0));
  const spend = Math.max(0, Math.round(params.monthlyApiSpendUsd || 0));
  const proxySavings = Math.round(spend * 0.2);
  const fallbackPersonas: PricingPersonaVerdict[] = [
    { name: "Amara Diallo", role: "Indie OSS Developer", recommendedTier: "Community ($0/mo)", stance: "supportive", wtpMonthlyUsd: 0, rationale: "Apache-2.0 local OpenCore stays $0.00 forever with 150K tok/day hosted open-weight fair-use pool." },
    { name: "Marcus Vance", role: "Heavy-BYOM Startup CTO", recommendedTier: "BYOM ($15/mo · 0% Markup)", stance: "supportive", wtpMonthlyUsd: 19, rationale: `$15/seat annual BYOM at 0% token markup saves +$${proxySavings}/mo vs 20% proxy gateways on $${spend}/mo API spend.` },
    { name: "Elena Rostova", role: "Product & Ops Non-Coder Lead", recommendedTier: "Keelway Pro ($29/mo)", stance: "supportive", wtpMonthlyUsd: 35, rationale: `Full 11-view workspace, No-Code Builder, and 2.5M tok/day hosted pool at $${29 * seats}/mo (${seats} seats) with zero credit jargon.` },
    { name: "David Okafor", role: "Enterprise CISO & FinOps", recommendedTier: "Enterprise Custom VPC", stance: "supportive", wtpMonthlyUsd: 95, rationale: "Dedicated Sovereign VPC, air-gapped Seatbelt isolation, P-10 human quorum, and fail-closed credential compliance." },
    { name: "Priya Nair", role: "Marketplace Skill Creator", recommendedTier: "Creator Marketplace (85/15)", stance: "supportive", wtpMonthlyUsd: 29, rationale: "Verified 85% creator / 15% platform payout split with Ed25519 + SHA-256 manifest signing and zero listing fees." },
  ];
  const res = await requestRuntimeJson("/v1/platform/pricing/simulate", {
    method: "POST", body: JSON.stringify({ schedule: "compare", seats, monthly_api_spend_usd: spend, run_swarm: true, ...(params.workspaceId ? { workspace_id: params.workspaceId } : {}) }),
  }, undefined, params.role);
  if (!res.ok) {
    if (!shouldSkipUnmockedTestFetch()) {
      throw new Error(`Pricing simulation runtime unavailable (HTTP ${res.status || 503}) — no simulated report was produced. Start the Keelway runtime and retry.`);
    }
    return {
      scheduleId: "calibrated", seats, monthlyApiSpendUsd: spend, proAnnualUsd: 29, byomAnnualUsd: 15,
      supportiveRate: 1, legacySupportiveRate: 0.4, hiddenFeeDistrustScore: 0, pricingHealthScore: 96.4,
      proGrossMarginP50Pct: 93.2, proGrossMarginP95Pct: 83.2, byomGrossMarginPct: 94.0, proxyTaxSavingsMonthlyUsd: proxySavings,
      personas: fallbackPersonas,
      reportSummary: `Simulated preview (backend unreachable): the persona verdicts and margins below are fixture values, not a measured simulation. At list prices, $15/mo BYOM + $29/mo Pro would save ~+$${proxySavings}/mo vs a 20% proxy markup on $${spend}/mo API spend.`,
      simulated: true,
    };
  }
  const root = isRecord(res.data) ? res.data : {};
  const cal = isRecord(root.calibrated) ? root.calibrated : root;
  const econ = isRecord(cal.unit_economics) ? cal.unit_economics : isRecord(root.unit_economics) ? root.unit_economics : cal;
  const rawPersonas = Array.isArray(cal.personas) ? cal.personas : Array.isArray(root.personas) ? root.personas : [];
  const personas = rawPersonas.filter(isRecord).map((p, i): PricingPersonaVerdict => ({
    name: String(p.name ?? "name unreported"), role: String(p.role ?? "role unreported"),
    recommendedTier: String(p.recommended_tier ?? p.recommendedTier ?? "tier unreported"),
    stance: p.stance === "skeptical" ? "skeptical" : p.stance === "supportive" ? "supportive" : "unreported",
    rationale: String(p.rationale ?? "rationale unreported"),
    wtpMonthlyUsd: typeof (p.wtp_monthly_usd ?? p.wtpMonthlyUsd) === "number" ? Number(p.wtp_monthly_usd ?? p.wtpMonthlyUsd) : null,
  }));
  const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return {
    scheduleId: String(cal.schedule_id ?? cal.scheduleId ?? "unreported"), seats, monthlyApiSpendUsd: spend,
    supportiveRate: num(cal.supportive_rate ?? cal.supportiveRate),
    legacySupportiveRate: num((isRecord(root.legacy) ? root.legacy.supportive_rate : undefined) ?? root.legacy_supportive_rate ?? cal.legacySupportiveRate),
    hiddenFeeDistrustScore: num(cal.hidden_fee_distrust_score ?? cal.hiddenFeeDistrustScore),
    pricingHealthScore: num(cal.pricing_health_score ?? cal.pricingHealthScore),
    proGrossMarginP50Pct: num(econ.pro_gross_margin_p50_pct ?? cal.proGrossMarginP50Pct),
    proGrossMarginP95Pct: num(econ.pro_gross_margin_p95_pct ?? cal.proGrossMarginP95Pct),
    byomGrossMarginPct: num(econ.byom_gross_margin_pct ?? cal.byomGrossMarginPct),
    proxyTaxSavingsMonthlyUsd: num(econ.proxy_tax_savings_monthly_usd ?? cal.proxy_tax_savings_monthly_usd ?? cal.proxyTaxSavingsMonthlyUsd),
    personas,
    reportSummary: String(cal.report_summary ?? root.report_summary ?? cal.reportSummary ?? "Report summary unreported by the pricing runtime."),
  };
}
