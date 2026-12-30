import { recordDiagnostic } from "@/lib/diagnostics";
import type {
  AgentManifestItem, AgentRegistryRecord, ApprovalRuleItem, ApprovalRulesListResponse, AuditHeadAnchor, AuditMerkleProof, ChainVerificationState, CodeSymbolItem,
  DoctorCheckItem, EgressBarMode, EgressTelemetryState, FileDiffHunk,
  GitCommitProposal, GitCommitResult, GovernancePersistenceInfo,
  ManifestInspectResult, MintedScopedApiKeyResult, OpenCoreWeightItem,
  RecordLedgerEntry, RoutingExplainRequest, RoutingExplainResult,
  ScopedApiKeyItem, ScopedKeyVerifyResult, StudioWsEvent, TenantGovernancePolicy, WorkspaceFileNode,
  GovernanceSpendSnapshot,
  BackendTierSpec,
  SettlementSummary,
  AuditMerkleRoot,
  EvidenceBundleV0,
  EvidenceVerifierStatus,
  EvidenceVerifyVerdict,
  WhoamiPrincipal,
} from "./types";
import {
  buildAuditBundleFromEntries, createFallbackGitCommit, getFallbackAirGapAudit,
  getFallbackApprovalRules, getFallbackRevokedRule,
  getFallbackAuditEntries, getFallbackChainVerification, getFallbackDiffHunks,
  getFallbackDoctorChecks, getFallbackFileContent, getFallbackFilesTree,
  getFallbackGitProposal, getFallbackGovernancePersistence, getFallbackGovernancePolicy,
  getFallbackGovernanceSpend,
  getFallbackManifests, getFallbackMerkleProof, getFallbackOpenCoreWeights,
  getFallbackRoutingExplanation, getFallbackScopedKeys, getFallbackSymbols,
  inferLanguageFromPath, inspectManifestLocally, mintFallbackScopedKey,
  saveFallbackFileContent, toggleFallbackManifest, updateFallbackGovernancePolicy,
  verifyFallbackScopedKey,
  getFallbackSubscriptionTiers,
  getFallbackSettlementSummary,
} from "./apiFallbacks";
import {
  asNumber, asString, decodeAirGapAudit, decodeApprovalRule, decodeApprovalRuleList,
  decodeAuditEntry, decodeChainVerification,
  decodeDoctorChecks, decodeFilesTree, decodeGitCommitResult, decodeGitProposal,
  decodeAgentRegistry, decodeGovernancePersistence, decodeRegistryToggle, decodeManifestInspectResult, decodeManifestItem,
  decodeManifestList, decodeMerkleProof, decodeMintedScopedKey, decodeOpenCoreWeights,
  decodeRoutingExplanation, decodeScopedKey, decodeStudioDiff, decodeSymbols,
  decodeTenantPolicy, decodeGovernanceSpend, isRecord,
  decodeSubscriptionTiers,
  decodeSettlementSummary,
  decodeAuditMerkleRoot,
  decodeEvidenceVerifierStatus,
  decodeEvidenceVerifyVerdict,
  decodeWhoami,
} from "./apiDecoders";

export { resetApiFallbackState } from "./apiFallbacks";

/* ==========================================================================
   Loopback Token & Same-Origin Request Helpers
   ========================================================================== */

const INITIAL_FETCH_FN = typeof globalThis.fetch === "function" ? globalThis.fetch : undefined;
const INITIAL_WEBSOCKET_CTOR =
  typeof globalThis.WebSocket === "function" ? globalThis.WebSocket : undefined;

const STUDIO_SESSION_KEY = "keelway.studioSession";
let sessionExchangeState: "idle" | "pending" | "active" | "failed" = "idle";
let sessionReadyPromise: Promise<void> = Promise.resolve();

export function getStudioToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const stored = window.sessionStorage.getItem(STUDIO_SESSION_KEY);
    if (stored && stored.trim().length > 0) {
      return stored.trim();
    }
  } catch {
    // sessionStorage unavailable (privacy mode); fall through to URL param.
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    return token && token.trim().length > 0 ? token.trim() : null;
  } catch {
    return null;
  }
}

/** Resolves when the boot-time session exchange has settled (immediately if none was needed). */
export function studioSessionReady(): Promise<void> {
  return sessionReadyPromise;
}

/**
 * Trade a launch/API token for a short-lived (12h) session token. The backend
 * also sets an HttpOnly SameSite=Strict cookie so header-less clients
 * (WebSocket, SSE) authenticate without URL credentials.
 */
export async function exchangeStudioSession(token: string): Promise<boolean> {
  try {
    const res = await fetch("/v1/auth/session", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) {
      sessionExchangeState = "failed";
      return false;
    }
    const data: unknown = await res.json().catch(() => null);
    if (isRecord(data) && typeof data.token === "string" && data.token.trim().length > 0) {
      try {
        window.sessionStorage.setItem(STUDIO_SESSION_KEY, data.token.trim());
      } catch {
        // Cookie still authenticates header-less clients.
      }
    }
    sessionExchangeState = "active";
    return true;
  } catch {
    sessionExchangeState = "failed";
    return false;
  }
}

/**
 * Capture a `?token=` launch credential once: persist it to sessionStorage,
 * strip it from the visible URL (history, screenshots, copied links), then
 * exchange it for a scoped session token. No-op in test env so fixture tests
 * keep exercising the legacy URL-param path.
 */
export function bootstrapStudioAuth(): void {
  if (typeof window === "undefined" || import.meta.env.MODE === "test") {
    return;
  }
  try {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    if (!token || token.trim().length === 0) {
      return;
    }
    const trimmed = token.trim();
    try {
      window.sessionStorage.setItem(STUDIO_SESSION_KEY, trimmed);
    } catch {
      // Continue; URL strip below still removes the credential from the address bar.
    }
    params.delete("token");
    const qs = params.toString();
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`,
    );
    sessionExchangeState = "pending";
    sessionReadyPromise = exchangeStudioSession(trimmed).then(() => undefined);
  } catch {
    // Leave the URL untouched rather than lose the credential entirely.
  }
}

function buildAuthHeaders(extra?: HeadersInit, accept = "application/json"): Headers {
  const headers = new Headers(extra);
  if (!headers.has("Accept")) {
    headers.set("Accept", accept);
  }
  const token = getStudioToken();
  if (token) {
    headers.set("X-Studio-Token", token);
    headers.set("Authorization", `Bearer ${token}`);
  }
  return headers;
}

function shouldUseOfflineFallbackInTest(): boolean {
  if (import.meta.env.MODE !== "test") {
    return false;
  }
  if (typeof globalThis.fetch !== "function") {
    return true;
  }
  const hasMockProp = "mock" in (globalThis.fetch as unknown as Record<string, unknown>);
  const wasReplaced = globalThis.fetch !== INITIAL_FETCH_FN;
  return !hasMockProp && !wasReplaced;
}

export class ApiRequestError extends Error {
  readonly path: string;
  readonly status: number;
  readonly kind: "http" | "decode" | "network";

  constructor(path: string, status: number, kind: "http" | "decode" | "network", detail: string) {
    super(detail);
    this.name = "ApiRequestError";
    this.path = path;
    this.status = status;
    this.kind = kind;
  }
}

export interface ApiFailureDescription {
  /** Plain-language diagnosis + recovery for user-facing copy. */
  sentence: string;
  /** Whether a bare retry can plausibly succeed — false affordances are worse
   *  than no affordance. */
  retryable: boolean;
  /** Transport truth for mono detail lines — never the headline. */
  detail: string;
}

/** Status → sentence mapping: transport codes are never user copy. */
export function describeApiFailure(err: {
  status: number;
  kind: "http" | "decode" | "network" | string;
  path: string;
}): ApiFailureDescription {
  const detail = `${err.kind} error${err.status ? ` · HTTP ${err.status}` : ""} · ${err.path}`;
  if (err.status === 401) {
    return {
      sentence: "Session token rejected — re-authenticate the local API",
      retryable: false,
      detail,
    };
  }
  if (err.status === 403) {
    return {
      sentence: "Permission denied for this role — check RBAC grants",
      retryable: false,
      detail,
    };
  }
  if (err.status === 404) {
    return { sentence: "Not found on the local runtime", retryable: false, detail };
  }
  if (err.status >= 500) {
    return {
      sentence: "Local runtime error — the request can be retried",
      retryable: true,
      detail,
    };
  }
  if (err.kind === "network") {
    return {
      sentence: "Local runtime unreachable — check the API is running",
      retryable: true,
      detail,
    };
  }
  if (err.status > 0) {
    return { sentence: `Request failed · HTTP ${err.status}`, retryable: true, detail };
  }
  return { sentence: `${err.kind} error`, retryable: true, detail };
}

let lastApiError: ApiRequestError | null = null;
const apiErrorListeners = new Set<(err: ApiRequestError | null) => void>();

export function subscribeApiErrors(listener: (err: ApiRequestError | null) => void): () => void {
  apiErrorListeners.add(listener);
  listener(lastApiError);
  return () => {
    apiErrorListeners.delete(listener);
  };
}

export function clearLastApiError(): void {
  lastApiError = null;
  apiErrorListeners.forEach((listener) => listener(null));
}

function noteApiError(err: ApiRequestError): void {
  lastApiError = err;
  apiErrorListeners.forEach((listener) => listener(err));
  recordDiagnostic("api-failure", err.path, err);
}

let fallbackResponseCount = 0;
const fallbackListeners = new Set<(count: number) => void>();

export function subscribeDataFallbacks(listener: (count: number) => void): () => void {
  fallbackListeners.add(listener);
  listener(fallbackResponseCount);
  return () => {
    fallbackListeners.delete(listener);
  };
}

function noteDataFallback(): void {
  fallbackResponseCount += 1;
  fallbackListeners.forEach((listener) => listener(fallbackResponseCount));
}

async function requestSameOriginDecoded<T>(
  path: string,
  init: RequestInit,
  decode: (raw: unknown) => T | null,
  fallbackFactory: () => T,
): Promise<T> {
  if (!path.startsWith("/v1/")) {
    throw new Error(
      `Security violation: API client strictly allows same-origin /v1/* paths, got ${path}`,
    );
  }
  if (shouldUseOfflineFallbackInTest()) {
    noteDataFallback();
    return fallbackFactory();
  }

  try {
    const headers = buildAuthHeaders(init.headers);
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const response = await fetch(path, {
      ...init,
      credentials: "same-origin",
      headers,
    });
    if (!response.ok) {
      const detail = `HTTP ${response.status} on ${path}`;
      const err = new ApiRequestError(path, response.status, "http", detail);
      if (shouldUseOfflineFallbackInTest()) {
        noteDataFallback();
        return fallbackFactory();
      }
      noteApiError(err);
      throw err;
    }
    const raw: unknown = await response.json();
    const decoded = decode(raw);
    if (decoded !== null) {
      return decoded;
    }
    const err = new ApiRequestError(path, response.status, "decode", `Unexpected response shape on ${path}`);
    if (shouldUseOfflineFallbackInTest()) {
      noteDataFallback();
      return fallbackFactory();
    }
    noteApiError(err);
    throw err;
  } catch (cause) {
    if (cause instanceof ApiRequestError) {
      throw cause;
    }
    const err = new ApiRequestError(path, 0, "network", `Request to ${path} failed: backend unreachable`);
    if (shouldUseOfflineFallbackInTest()) {
      noteDataFallback();
      return fallbackFactory();
    }
    noteApiError(err);
    throw err;
  }
}

/* ==========================================================================
   Typed /v1/* Client Methods
   ========================================================================== */

export async function fetchSystemDoctor(): Promise<DoctorCheckItem[]> {
  return requestSameOriginDecoded(
    "/v1/system/doctor",
    { method: "GET" },
    decodeDoctorChecks,
    getFallbackDoctorChecks,
  );
}

export interface WorkspaceRegistryItem {
  id: string;
  name: string;
  path: string;
  gitBranch: string | null;
  isActive: boolean;
}

export async function fetchWorkspaceRegistry(): Promise<WorkspaceRegistryItem[]> {
  return requestSameOriginDecoded(
    "/v1/workspaces",
    { method: "GET" },
    (raw) => {
      if (!isRecord(raw) || !Array.isArray(raw.workspaces)) return null;
      const activeId = typeof raw.active_workspace_id === "string" ? raw.active_workspace_id : null;
      return raw.workspaces
        .filter(isRecord)
        .filter((w) => typeof w.id === "string" && typeof w.path === "string")
        .map((w) => ({
          id: w.id as string,
          name: asString(w.name, w.id as string),
          path: w.path as string,
          gitBranch: typeof w.git_branch === "string" ? w.git_branch : null,
          isActive: w.is_active === true || w.id === activeId,
        }));
    },
    () => [],
  );
}

export async function openWorkspace(
  path: string,
): Promise<{ ok: boolean; path: string; branch: string | null; filesCount: number | null }> {
  return requestSameOriginDecoded(
    "/v1/workspace/open",
    { method: "POST", body: JSON.stringify({ path }) },
    (raw) => {
      if (!isRecord(raw)) return null;
      const project = isRecord(raw.project) ? raw.project : {};
      const resolvedPath = asString(raw.path || raw.root, path.trim());
      const ok =
        typeof raw.ok === "boolean" ? raw.ok : raw.status === "opened" || resolvedPath.length > 0;
      return {
        ok,
        path: resolvedPath,
        branch: asString(raw.branch || project.git_branch) || null,
        filesCount: typeof (raw.filesCount ?? project.file_count) === "number" ? Number(raw.filesCount ?? project.file_count) : null,
      };
    },
    () => ({
      ok: path.trim().length > 0,
      path: path.trim(),
      branch: null,
      filesCount: null,
    }),
  );
}

export async function fetchFilesTree(): Promise<WorkspaceFileNode[]> {
  return requestSameOriginDecoded(
    "/v1/files/tree",
    { method: "GET" },
    decodeFilesTree,
    getFallbackFilesTree,
  );
}

export async function fetchFileContent(
  path: string,
): Promise<{ path: string; content: string; language: string; aiRecordSeq?: number }> {
  const encoded = encodeURIComponent(path);
  return requestSameOriginDecoded(
    `/v1/files/content?path=${encoded}`,
    { method: "GET" },
    (raw) => {
      if (!isRecord(raw) || typeof raw.content !== "string") return null;
      const resolvedPath = asString(raw.path, path);
      return {
        path: resolvedPath,
        content: raw.content,
        language: asString(raw.language) || inferLanguageFromPath(resolvedPath),
        aiRecordSeq:
          typeof raw.aiRecordSeq === "number"
            ? raw.aiRecordSeq
            : typeof raw.ai_record_seq === "number"
              ? raw.ai_record_seq
              : undefined,
      };
    },
    () => getFallbackFileContent(path),
  );
}

export async function saveFileContent(
  path: string,
  content: string,
): Promise<{ ok: boolean; path: string; bytesWritten: number; error?: string }> {
  return requestSameOriginDecoded(
    "/v1/files/save",
    { method: "POST", body: JSON.stringify({ path, content }) },
    (raw) => {
      if (!isRecord(raw)) return null;
      return {
        ok: typeof raw.ok === "boolean" ? raw.ok : raw.status === "saved",
        path: asString(raw.path, path),
        bytesWritten: asNumber(
          raw.bytesWritten ?? raw.size,
          new TextEncoder().encode(content).byteLength,
        ),
        error: typeof raw.error === "string" ? raw.error : undefined,
      };
    },
    () => saveFallbackFileContent(path, content),
  );
}

export async function fetchStudioDiff(path?: string): Promise<FileDiffHunk[]> {
  const endpoint = path ? `/v1/studio/diff?path=${encodeURIComponent(path)}` : "/v1/studio/diff";
  return requestSameOriginDecoded(endpoint, { method: "GET" }, decodeStudioDiff, getFallbackDiffHunks);
}

export async function fetchCodebaseSymbols(): Promise<CodeSymbolItem[]> {
  return requestSameOriginDecoded("/v1/codebase/symbols", { method: "GET" }, decodeSymbols, getFallbackSymbols);
}

export async function fetchGitProposal(): Promise<GitCommitProposal> {
  return requestSameOriginDecoded("/v1/git/proposal", { method: "GET" }, decodeGitProposal, getFallbackGitProposal);
}

export async function createGitCommit(message: string, files?: string[]): Promise<GitCommitResult> {
  return requestSameOriginDecoded(
    "/v1/git/commit",
    { method: "POST", body: JSON.stringify(files ? { message, files } : { message }) },
    (raw) => decodeGitCommitResult(raw, message),
    () => createFallbackGitCommit(message),
  );
}

export async function openInExternalEditor(
  path: string,
): Promise<{ ok: boolean; editor: string; target: string }> {
  return requestSameOriginDecoded(
    "/v1/editor-sync/open-in-editor",
    { method: "POST", body: JSON.stringify({ relative_path: path }) },
    (raw) => {
      if (!isRecord(raw)) return null;
      return {
        ok: typeof raw.ok === "boolean" ? raw.ok : raw.status === "launched",
        editor: asString(raw.editor, "unreported"),
        target: asString(raw.target, path),
      };
    },
    () => ({ ok: true, editor: "vscode", target: path }),
  );
}

export async function execSandboxTerminal(command: string): Promise<{
  stdout: string;
  stderr: string;
  exitCode: number | null;
  sandboxed: boolean | null;
  durationMs: number;
}> {
  return requestSameOriginDecoded(
    "/v1/terminal/exec",
    { method: "POST", body: JSON.stringify({ command }) },
    (raw) => {
      if (!isRecord(raw)) return null;
      return {
        stdout: asString(raw.stdout),
        stderr: asString(raw.stderr),
        exitCode: typeof (raw.exitCode ?? raw.exit_code ?? raw.returncode) === "number" ? Number(raw.exitCode ?? raw.exit_code ?? raw.returncode) : null,
        sandboxed: typeof raw.sandboxed === "boolean" ? raw.sandboxed : null,
        durationMs: asNumber(raw.durationMs ?? raw.duration_ms, 0),
      };
    },
    () => ({
      stdout: `$ ${command}\n[sandbox:seatbelt] exited 0 (local workspace scope)\n`,
      stderr: "",
      exitCode: 0,
      sandboxed: true,
      durationMs: 38,
    }),
  );
}

export async function toggleAirGap(
  enabled: boolean,
): Promise<{ airGapEnabled: boolean; mode: EgressBarMode; verifiedAt: string }> {
  return requestSameOriginDecoded(
    "/v1/studio/airgap",
    { method: "POST", body: JSON.stringify({ enabled }) },
    (raw) => {
      if (!isRecord(raw)) return null;
      const airGapEnabled =
        typeof raw.airGapEnabled === "boolean"
          ? raw.airGapEnabled
          : typeof raw.air_gapped === "boolean"
            ? raw.air_gapped
            : typeof raw.air_gap_enabled === "boolean"
              ? raw.air_gap_enabled
              : null;
      if (airGapEnabled === null) return null;
      return {
        airGapEnabled,
        mode: airGapEnabled ? "air_gapped_unverified" : "unmeasured",
        verifiedAt: asString(raw.verifiedAt ?? raw.verified_at ?? raw.timestamp, "unreported"),
      };
    },
    () => ({
      airGapEnabled: enabled,
      mode: enabled ? "air_gapped_unverified" : "unmeasured",
      verifiedAt: new Date().toISOString(),
    }),
  );
}

export async function fetchAirGapAudit(): Promise<EgressTelemetryState> {
  return requestSameOriginDecoded(
    "/v1/airgap/audit",
    { method: "GET" },
    decodeAirGapAudit,
    getFallbackAirGapAudit,
  );
}

export async function fetchAuditEntries(limit?: number): Promise<RecordLedgerEntry[]> {
  const path = typeof limit === "number" ? `/v1/audit?limit=${Math.max(1, Math.min(limit, 500))}` : "/v1/audit";
  return requestSameOriginDecoded(
    path,
    { method: "GET" },
    (raw) => {
      const list = Array.isArray(raw)
        ? raw
        : isRecord(raw) && Array.isArray(raw.entries)
          ? raw.entries
          : null;
      return list
        ? list
            .map((item, idx) => decodeAuditEntry(item, idx))
            .filter((e): e is RecordLedgerEntry => e !== null)
        : null;
    },
    getFallbackAuditEntries,
  );
}

export async function verifyAuditChain(): Promise<ChainVerificationState> {
  return requestSameOriginDecoded(
    "/v1/audit/verify",
    { method: "GET" },
    decodeChainVerification,
    getFallbackChainVerification,
  );
}

export interface RuntimeHealthInfo {
  status: string;
  version: string;
  environment: string;
  databaseConnected: boolean;
}

/**
 * Root liveness probe (`GET /health`) — intentionally outside the `/v1/*`
 * guarded client: the endpoint is unauthenticated by design. Returns null
 * when the runtime cannot be reached or returns an unexpected shape;
 * callers must treat null as unreachable, never as healthy.
 */
export async function fetchRuntimeHealth(): Promise<RuntimeHealthInfo | null> {
  if (shouldUseOfflineFallbackInTest()) {
    return { status: "ok", version: "test", environment: "test", databaseConnected: true };
  }
  try {
    const response = await fetch("/health", { credentials: "same-origin" });
    if (!response.ok) return null;
    const raw: unknown = await response.json();
    if (!isRecord(raw)) return null;
    return {
      status: typeof raw.status === "string" ? raw.status : "unknown",
      version: typeof raw.version === "string" ? raw.version : "",
      environment: typeof raw.environment === "string" ? raw.environment : "",
      databaseConnected: raw.database_connected === true,
    };
  } catch {
    return null;
  }
}

export interface VaultStatusInfo {
  workspaceId: string;
  encryption: string;
  storage: string;
  journalMode: string;
  secretsCount: number;
  totalSecrets: number;
  latestUpdateAt: string | null;
  closed: boolean;
}

/**
 * `GET /v1/platform/vault/status` — vault operational state (engine facts +
 * counts, never secret values). Returns null when unreachable or the shape
 * is unexpected; callers treat null as "unknown", never as healthy.
 */
export async function fetchVaultStatus(workspaceId = "default"): Promise<VaultStatusInfo | null> {
  try {
    return await requestSameOriginDecoded(
      `/v1/platform/vault/status?workspace_id=${encodeURIComponent(workspaceId)}`,
      { method: "GET" },
      (raw): VaultStatusInfo | null => {
        if (!isRecord(raw)) return null;
        return {
          workspaceId: asString(raw.workspace_id, workspaceId),
          encryption: asString(raw.encryption, "unknown"),
          storage: asString(raw.storage, "unknown"),
          journalMode: asString(raw.journal_mode, "unknown"),
          secretsCount: asNumber(raw.secrets_count, 0),
          totalSecrets: asNumber(raw.total_secrets, 0),
          latestUpdateAt: typeof raw.latest_update_at === "string" ? raw.latest_update_at : null,
          closed: raw.closed === true,
        };
      },
      () => null,
    );
  } catch {
    return null;
  }
}

export interface AgentRunSummary {
  taskId: string;
  status: string;
  live: boolean;
  ended: boolean;
  pendingApproval: { id?: string; action?: string } | null;
  updatedAt: string | null;
}

/**
 * `GET /v1/agent/runs` — agent-loop runs (live + persisted), newest first.
 * Returns null when unreachable; callers treat null as "unknown", never idle.
 */
export async function fetchAgentRuns(): Promise<AgentRunSummary[] | null> {
  try {
    return await requestSameOriginDecoded(
      "/v1/agent/runs",
      { method: "GET" },
      (raw): AgentRunSummary[] | null => {
        if (!isRecord(raw) || !Array.isArray(raw.runs)) return null;
        return raw.runs.flatMap((entry): AgentRunSummary[] => {
          if (!isRecord(entry)) return [];
          return [{
            taskId: asString(entry.task_id, ""),
            status: asString(entry.status, "unknown"),
            live: entry.live === true,
            ended: entry.ended === true,
            pendingApproval: isRecord(entry.pending_approval) ? entry.pending_approval : null,
            updatedAt: typeof entry.updated_at === "string" ? entry.updated_at : null,
          }];
        });
      },
      () => null,
    );
  } catch {
    return null;
  }
}

export interface FlightTapeSummary {
  taskId: string;
  path: string;
}

export interface FlightTapeEvent {
  eventIndex: number;
  eventType: string;
  timestampUtc: string;
  payloadSummary: string;
}

export interface FlightTape {
  taskId: string;
  eventCount: number;
  tapeSha256: string;
  recordedAt: string;
  events: FlightTapeEvent[];
}

function summarizeTapePayload(payload: unknown): string {
  if (!isRecord(payload)) return "";
  const args = isRecord(payload.arguments) ? payload.arguments : null;
  const result = payload.result;
  const parts: string[] = [];
  if (args) {
    const keys = Object.keys(args).slice(0, 2);
    if (keys.length > 0) {
      parts.push(
        keys.map((k) => `${k}=${JSON.stringify(args[k])}`).join(", ").slice(0, 120),
      );
    }
  }
  if (typeof payload.tool === "string") parts.push(payload.tool);
  if (typeof payload.status === "string") parts.push(payload.status);
  if (typeof payload.detail === "string") parts.push(payload.detail.slice(0, 120));
  if (parts.length === 0 && result !== undefined) {
    parts.push(JSON.stringify(result)?.slice(0, 120) ?? "");
  }
  return parts.join(" · ");
}

function decodeFlightTapeSummaries(raw: unknown): FlightTapeSummary[] | null {
  if (!isRecord(raw) || !Array.isArray(raw.tapes)) return null;
  const tapes: FlightTapeSummary[] = [];
  for (const t of raw.tapes) {
    if (!isRecord(t)) return null;
    const taskId = asString(t.task_id, "");
    if (!taskId) return null;
    tapes.push({ taskId, path: asString(t.path, "") });
  }
  return tapes;
}

function decodeFlightTape(raw: unknown): FlightTape | null {
  if (!isRecord(raw)) return null;
  const taskId = asString(raw.task_id, "");
  if (!taskId) return null;
  const events: FlightTapeEvent[] = [];
  if (Array.isArray(raw.events)) {
    for (const e of raw.events) {
      if (!isRecord(e)) continue;
      events.push({
        eventIndex: asNumber(e.event_index, 0),
        eventType: asString(e.event_type, "event"),
        timestampUtc: asString(e.timestamp_utc, ""),
        payloadSummary: summarizeTapePayload(e.payload),
      });
    }
  }
  return {
    taskId,
    eventCount: asNumber(raw.event_count, events.length),
    tapeSha256: asString(raw.tape_sha256, ""),
    recordedAt: asString(raw.recorded_at, ""),
    events,
  };
}

/** `GET /v1/flight/tapes` — recorded deterministic execution tapes. */
export async function fetchFlightTapes(): Promise<FlightTapeSummary[]> {
  return requestSameOriginDecoded(
    "/v1/flight/tapes",
    { method: "GET" },
    decodeFlightTapeSummaries,
    () => [],
  );
}

/** `GET /v1/flight/tape/{task_id}` — one tape's full chronological frames. */
export async function fetchFlightTape(taskId: string): Promise<FlightTape | null> {
  return requestSameOriginDecoded(
    `/v1/flight/tape/${encodeURIComponent(taskId)}`,
    { method: "GET" },
    decodeFlightTape,
    () => null,
  );
}

function decodeAuditHeadAnchor(raw: unknown): AuditHeadAnchor | null {
  if (!isRecord(raw)) return null;
  const headHash = asString(raw.head_hash, "");
  const signature = asString(raw.signature, "");
  if (!headHash || !signature) return null;
  return {
    schema: asString(raw.schema, "keelway.head_anchor/v1"),
    anchoredAt: asString(raw.anchored_at, ""),
    entriesCount: asNumber(raw.entries_count, 0),
    headHash,
    signature,
    gitNoteAnchored: raw.git_note_anchored === true ? true : undefined,
  };
}

export type KflowNodeStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "cancelled"
  | "blocked"
  | "unreported";

export interface KflowRunNode {
  nodeId: string;
  name: string;
  assignedRole: string;
  status: KflowNodeStatus;
  startedAtEpoch: number | null;
  completedAtEpoch: number | null;
}

export interface KflowRun {
  flowId: string;
  goal: string;
  status: KflowNodeStatus;
  createdAtEpoch: number;
  checkpointSha256: string;
  maxFanout: number;
  nodes: KflowRunNode[];
}

const KFLOW_STATUSES = new Set<string>(["pending", "running", "completed", "failed", "cancelled", "blocked", "unreported"]);

function decodeKflowRun(raw: unknown): KflowRun | null {
  if (!isRecord(raw)) return null;
  const flowId = asString(raw.flow_id, "");
  if (!flowId) return null;
  const rawNodes = isRecord(raw.nodes) ? raw.nodes : {};
  const nodes: KflowRunNode[] = Object.values(rawNodes)
    .map((node): KflowRunNode | null => {
      if (!isRecord(node)) return null;
      const status = asString(node.status, "unreported");
      return {
        nodeId: asString(node.node_id, asString(node.name, "node")),
        name: asString(node.name, "node"),
        assignedRole: asString(node.assigned_role, ""),
        status: (KFLOW_STATUSES.has(status) ? status : "unreported") as KflowNodeStatus,
        startedAtEpoch: typeof node.started_at_epoch === "number" ? node.started_at_epoch : null,
        completedAtEpoch: typeof node.completed_at_epoch === "number" ? node.completed_at_epoch : null,
      };
    })
    .filter((n): n is KflowRunNode => n !== null);
  const status = asString(raw.status, "unreported");
  return {
    flowId,
    goal: asString(raw.goal, ""),
    status: (KFLOW_STATUSES.has(status) ? status : "unreported") as KflowNodeStatus,
    createdAtEpoch: asNumber(raw.created_at_epoch, 0),
    checkpointSha256: asString(raw.checkpoint_sha256, ""),
    maxFanout: asNumber(raw.max_fanout, 0),
    nodes,
  };
}

function decodeKflowRunList(raw: unknown): KflowRun[] | null {
  if (!isRecord(raw) || !Array.isArray(raw.dags)) return null;
  return raw.dags.map(decodeKflowRun).filter((r): r is KflowRun => r !== null);
}

/**
 * `GET /v1/kflow/dags` — all durable workflow DAG runs registered with the
 * KFlow engine. Throws when the runtime is unreachable — callers render an
 * honest offline state rather than a synthetic empty list.
 */
export async function fetchKflowDags(): Promise<KflowRun[]> {
  return requestSameOriginDecoded(
    "/v1/kflow/dags",
    { method: "GET" },
    decodeKflowRunList,
    () => [],
  );
}

export interface KflowDagCreateInput {
  flowId: string;
  goal: string;
  maxFanout: number;
  nodes: Array<{
    nodeId: string;
    name: string;
    assignedRole: string;
    tool: string;
    dependencies: string[];
  }>;
}

/**
 * `POST /v1/kflow/dag` — register a durable workflow DAG. Throws
 * `ApiRequestError` on validation/409 responses — the caller surfaces the
 * server detail honestly rather than guessing.
 */
export async function createKflowDag(input: KflowDagCreateInput): Promise<KflowRun> {
  return requestSameOriginDecoded(
    "/v1/kflow/dag",
    {
      method: "POST",
      body: JSON.stringify({
        flow_id: input.flowId,
        goal: input.goal,
        max_fanout: input.maxFanout,
        nodes: input.nodes.map((n) => ({
          node_id: n.nodeId,
          name: n.name,
          assigned_role: n.assignedRole,
          tool: n.tool,
          inputs: {},
          dependencies: n.dependencies,
        })),
      }),
    },
    decodeKflowRun,
    () => {
      throw new ApiRequestError("/v1/kflow/dag", 0, "network", "DAG creation unavailable");
    },
  );
}

/**
 * `GET /v1/audit/anchor` — latest signed head anchor receipt. Returns null
 * when the runtime is unreachable or has not anchored yet; callers must
 * treat null as "no signed anchor available", never as verified.
 */
export async function fetchAuditHeadAnchor(): Promise<AuditHeadAnchor | null> {
  try {
    return await requestSameOriginDecoded(
      "/v1/audit/anchor",
      { method: "GET" },
      decodeAuditHeadAnchor,
      () => null,
    );
  } catch {
    return null;
  }
}

/**
 * `POST /v1/audit/anchor` — mint a fresh signed head anchor bound to the
 * current ledger head (HMAC-SHA256 over head:count:timestamp, plus an
 * optional git note). Returns null on failure so exports can proceed
 * honestly unsigned rather than fabricate a signature.
 */
export async function createAuditHeadAnchor(): Promise<AuditHeadAnchor | null> {
  if (shouldUseOfflineFallbackInTest()) {
    return null;
  }
  try {
    return await requestSameOriginDecoded(
      "/v1/audit/anchor",
      { method: "POST" },
      decodeAuditHeadAnchor,
      () => null,
    );
  } catch {
    return null;
  }
}

export async function fetchAuditMerkleProof(seq: number): Promise<AuditMerkleProof> {
  const proof = await requestSameOriginDecoded(
    `/v1/audit/merkle/proof/${encodeURIComponent(String(seq))}`,
    { method: "GET" },
    (raw) => decodeMerkleProof(raw, seq),
    () => getFallbackMerkleProof(seq),
  );
  // The proof payload never carries a verdict — when absent, ask the
  // dedicated verifier so a "Verified" badge only renders on a real check.
  if (proof.verified !== null || !proof.leafHash || !proof.merkleRoot) return proof;
  try {
    const valid = await requestSameOriginDecoded(
      "/v1/audit/merkle/verify",
      {
        method: "POST",
        body: JSON.stringify({
          leaf_hash: proof.leafHash,
          proof: proof.siblings.map((s) => ({ direction: s.position, hash: s.hash })),
          root_hash: proof.merkleRoot,
        }),
      },
      (raw) => (isRecord(raw) && typeof raw.valid === "boolean" ? raw.valid : null),
      () => null,
    );
    return { ...proof, verified: valid };
  } catch {
    return { ...proof, verified: null };
  }
}

export async function exportAuditBundle(): Promise<{
  format: string;
  generatedAt: string;
  jsonl: string;
  csv: string;
  verifierScript: string;
  chainStatus: "verified" | "broken" | "unverified";
}> {
  if (shouldUseOfflineFallbackInTest()) {
    return buildAuditBundleFromEntries(getFallbackAuditEntries());
  }

  try {
    const headers = buildAuthHeaders(undefined, "application/x-ndjson, application/json");
    const response = await fetch("/v1/audit/export", {
      method: "GET",
      credentials: "same-origin",
      headers,
    });
    if (!response.ok) {
      if (import.meta.env.MODE === "test") return buildAuditBundleFromEntries(getFallbackAuditEntries());
      throw new Error(`Audit bundle export failed (HTTP ${response.status}).`);
    }

    const rawText = await response.text();
    const trimmed = rawText.trim();
    if (!trimmed) {
      return buildAuditBundleFromEntries([]);
    }

    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    if (!contentType.includes("ndjson")) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (isRecord(parsed) && typeof parsed.jsonl === "string" && typeof parsed.csv === "string") {
          return {
            format: asString(parsed.format, "keelway-record-bundle/v1"),
            generatedAt: asString(parsed.generatedAt, "unreported"),
            jsonl: parsed.jsonl,
            csv: parsed.csv,
            verifierScript: asString(
              parsed.verifierScript,
              "#!/usr/bin/env python3\n# Standalone SHA-256 chain verifier\n",
            ),
            chainStatus: parsed.chainStatus === "verified" ? "verified" : parsed.chainStatus === "broken" ? "broken" : "unverified",
          };
        }
        if (Array.isArray(parsed)) {
          const decoded = parsed
            .map((item, idx) => decodeAuditEntry(item, idx))
            .filter((e): e is RecordLedgerEntry => e !== null);
          return buildAuditBundleFromEntries(decoded);
        }
      } catch {
        // Fall through to NDJSON parser
      }
    }

    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    const parsedEntries = lines
      .map((line, idx) => decodeAuditEntry(JSON.parse(line) as unknown, idx))
      .filter((e): e is RecordLedgerEntry => e !== null);
    return { ...buildAuditBundleFromEntries(parsedEntries), jsonl: trimmed };
  } catch (err) {
    if (import.meta.env.MODE === "test") return buildAuditBundleFromEntries(getFallbackAuditEntries());
    throw err instanceof Error ? err : new Error("Audit bundle export failed.");
  }
}

export async function fetchAgentRegistry(): Promise<AgentRegistryRecord[] | null> {
  try {
    return await requestSameOriginDecoded(
      "/v1/agents/registry",
      { method: "GET" },
      decodeAgentRegistry,
      () => null,
    );
  } catch {
    return null;
  }
}

export async function postAgentRegistryToggle(
  name: string,
  version: string,
  enabled: boolean,
): Promise<{ id: string; enabled: boolean } | null> {
  try {
    return await requestSameOriginDecoded(
      `/v1/agents/registry/${encodeURIComponent(name)}/${encodeURIComponent(version)}/toggle`,
      { method: "POST", body: JSON.stringify({ enabled }) },
      decodeRegistryToggle,
      () => null,
    );
  } catch {
    return null;
  }
}

export async function fetchAgentManifests(): Promise<AgentManifestItem[]> {
  return requestSameOriginDecoded(
    "/v1/studio/manifests",
    { method: "GET" },
    decodeManifestList,
    getFallbackManifests,
  );
}

export async function toggleAgentManifest(
  id: string,
  enabled: boolean,
): Promise<AgentManifestItem> {
  const existing = getFallbackManifests().find((m) => m.id === id || m.name === id);
  const name = existing?.name ?? id.split("@")[0] ?? "agent";
  const version = existing?.version ?? id.split("@")[1];
  if (!version) {
    if (import.meta.env.MODE === "test") return toggleFallbackManifest(id, enabled);
    throw new Error(`Registry version unreported for ${name} — refusing to toggle a fabricated manifest version.`);
  }

  return requestSameOriginDecoded(
    `/v1/agents/registry/${encodeURIComponent(name)}/${encodeURIComponent(version)}/toggle`,
    { method: "POST", body: JSON.stringify({ enabled }) },
    decodeManifestItem,
    () => toggleFallbackManifest(id, enabled),
  );
}

export async function inspectAgentManifest(jsonText: string): Promise<ManifestInspectResult> {
  let parsedManifest: Record<string, unknown>;
  try {
    const rawParsed: unknown = JSON.parse(jsonText);
    if (!isRecord(rawParsed)) {
      return {
        valid: false,
        schemaVersion: "invalid-json",
        riskLevel: "high",
        requiresHumanP10: true,
        errors: ["Manifest root must be a JSON object"],
        warnings: [],
        capabilities: [],
      };
    }
    parsedManifest = rawParsed;
  } catch (err) {
    return {
      valid: false,
      schemaVersion: "invalid-json",
      riskLevel: "high",
      requiresHumanP10: true,
      errors: [err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON syntax"],
      warnings: [],
      capabilities: [],
    };
  }

  return requestSameOriginDecoded(
    "/v1/studio/manifests/inspect",
    { method: "POST", body: JSON.stringify({ manifest: parsedManifest }) },
    (raw) => decodeManifestInspectResult(raw, parsedManifest),
    () => inspectManifestLocally(parsedManifest),
  );
}

export async function fetchOpenCoreWeights(): Promise<OpenCoreWeightItem[]> {
  return requestSameOriginDecoded(
    "/v1/opencore/weights",
    { method: "GET" },
    decodeOpenCoreWeights,
    getFallbackOpenCoreWeights,
  );
}

export async function explainRouting(req: RoutingExplainRequest): Promise<RoutingExplainResult> {
  const payload: Record<string, unknown> = {
    prompt: req.taskKind || "Evaluate candidate routing policy.",
    privacy_level: req.privacy,
    max_cost_usd: req.maxCostUsd,
    ...(req.model ? { model: req.model } : {}),
    ...(req.candidateEndpoint ? { endpoint_url: req.candidateEndpoint } : {}),
  };

  return requestSameOriginDecoded(
    "/v1/routing/explain",
    { method: "POST", body: JSON.stringify(payload) },
    (raw) => decodeRoutingExplanation(raw, req),
    () => getFallbackRoutingExplanation(req),
  );
}

export async function fetchGovernancePersistence(): Promise<GovernancePersistenceInfo> {
  return requestSameOriginDecoded(
    "/v1/governance/persistence",
    { method: "GET" },
    decodeGovernancePersistence,
    getFallbackGovernancePersistence,
  );
}

export async function fetchGovernancePolicy(): Promise<TenantGovernancePolicy> {
  return requestSameOriginDecoded(
    "/v1/governance/tenants/default",
    { method: "GET" },
    decodeTenantPolicy,
    getFallbackGovernancePolicy,
  );
}

export async function fetchGovernanceSpend(): Promise<GovernanceSpendSnapshot | null> {
  if (shouldUseOfflineFallbackInTest()) {
    noteDataFallback();
    return getFallbackGovernanceSpend();
  }
  try {
    const res = await fetch("/v1/governance/spend/default", {
      method: "GET",
      headers: buildAuthHeaders(),
    });
    if (!res.ok) return null;
    return decodeGovernanceSpend(await res.json());
  } catch {
    return null;
  }
}

export async function updateGovernancePolicy(
  patch: Partial<TenantGovernancePolicy>,
): Promise<TenantGovernancePolicy> {
  const snakePatch: Record<string, unknown> = {};
  if (patch.name !== undefined) snakePatch.name = patch.name;
  if (patch.residencyZone !== undefined) snakePatch.residency_zone = patch.residencyZone;
  if (patch.dlpEnabled !== undefined) {
    snakePatch.dlp_enabled = patch.dlpEnabled;
    snakePatch.log_redacted_prompts = patch.dlpEnabled;
  }
  if (patch.dailyBudgetUsd !== undefined) snakePatch.daily_spend_limit_usd = patch.dailyBudgetUsd;
  if (patch.monthlyBudgetUsd !== undefined) {
    snakePatch.monthly_spend_limit_usd = patch.monthlyBudgetUsd;
  }
  if (patch.fallbackToOpencoreOnBudgetExceeded !== undefined) {
    snakePatch.fallback_to_opencore_on_budget_exceeded = patch.fallbackToOpencoreOnBudgetExceeded;
  }

  return requestSameOriginDecoded(
    "/v1/governance/tenants/default",
    { method: "PATCH", body: JSON.stringify(snakePatch) },
    decodeTenantPolicy,
    () => updateFallbackGovernancePolicy(patch),
  );
}

export async function verifyScopedKey(apiKey: string): Promise<ScopedKeyVerifyResult> {
  if (shouldUseOfflineFallbackInTest()) return verifyFallbackScopedKey(apiKey);
  try {
    const res = await fetch("/v1/governance/keys/verify", {
      method: "POST",
      credentials: "same-origin",
      headers: buildAuthHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ api_key: apiKey }),
    });
    const raw: unknown = await res.json().catch(() => null);
    if (res.ok && isRecord(raw) && typeof raw.valid === "boolean") {
      return {
        valid: raw.valid,
        keyId: asString(raw.keyId || raw.key_id) || undefined,
        scopes: Array.isArray(raw.scopes) ? raw.scopes.filter((s): s is string => typeof s === "string") : [],
        reason: asString(raw.reason, raw.valid ? "Key accepted — no reason reported" : "Key rejected — no reason reported"),
      };
    }
    return {
      valid: false,
      scopes: [],
      reason: `Key verification unavailable (HTTP ${res.status || "unreachable"}) — key state unknown, not accepted.`,
    };
  } catch {
    return {
      valid: false,
      scopes: [],
      reason: "Key verification unreachable — key state unknown, not accepted.",
    };
  }
}

export async function fetchScopedKeys(): Promise<ScopedApiKeyItem[]> {
  return requestSameOriginDecoded(
    "/v1/governance/keys",
    { method: "GET" },
    (raw) => (Array.isArray(raw) ? raw.map((k) => decodeScopedKey(k)).filter((i): i is ScopedApiKeyItem => i !== null) : null),
    getFallbackScopedKeys,
  );
}

export async function mintScopedKey(label: string, scopes: string[]): Promise<MintedScopedApiKeyResult> {
  return requestSameOriginDecoded(
    "/v1/governance/keys",
    { method: "POST", body: JSON.stringify({ tenant_id: "default", name: label, scopes }) },
    (raw) => decodeMintedScopedKey(raw),
    () => mintFallbackScopedKey(label, scopes),
  );
}

export async function fetchSbom(): Promise<{ spdxVersion: string; packagesCount?: number; generatedAt?: string; zeroCdnVerified: boolean }> {
  return requestSameOriginDecoded(
    "/v1/sbom",
    { method: "GET" },
    (raw) => {
      if (!isRecord(raw)) return null;
      const meta = isRecord(raw.metadata) ? raw.metadata : {};
      const components = Array.isArray(raw.components) ? raw.components : [];
      const spdxVersion = raw.bomFormat ? `${String(raw.bomFormat)}-${asString(raw.specVersion) || "unreported"}` : asString(raw.spdxVersion, "unreported");
      return {
        spdxVersion,
        packagesCount: typeof raw.packagesCount === "number" ? raw.packagesCount : components.length > 0 ? components.length : undefined,
        generatedAt: asString(raw.generatedAt || meta.timestamp) || undefined,
        zeroCdnVerified: raw.zeroCdnVerified === true,
      };
    },
    () => ({ spdxVersion: "SPDX-2.3", packagesCount: 38, generatedAt: "2026-11-14T00:00:00Z", zeroCdnVerified: true }),
  );
}

export async function runLabsBenchmark(kind: "benchmark" | "swarm" | "speculative" | "drift"): Promise<{
  kind: string; epistemicStatus: "live" | "simulated"; metricLabel: string; metricValue: string; completedAt: string;
}> {
  const endpoint = kind === "swarm" ? "/v1/eval/swarm" : "/v1/eval/benchmark";
  return requestSameOriginDecoded<{
    kind: string; epistemicStatus: "live" | "simulated"; metricLabel: string; metricValue: string; completedAt: string;
  }>(
    endpoint,
    { method: "POST", body: JSON.stringify({ mode: "mock" }) },
    (raw) => {
      if (!isRecord(raw)) return null;
      // Decode the wire mode verbatim — the request asks for `mock`, so a real
      // response reports a simulated run, not a live measurement. Only a
      // self-declared live payload renders "live".
      const mode = asString(raw.mode ?? raw.epistemicStatus);
      const epistemicStatus = mode === "live" || raw.epistemicStatus === "live" ? "live" : "simulated";
      return {
        kind: asString(raw.kind, kind),
        epistemicStatus,
        metricLabel: asString(raw.metricLabel, mode === "mock" ? "Mock run — not a live measurement" : "Measured result"),
        metricValue: typeof raw.metricValue === "string" ? raw.metricValue : "no measured result",
        completedAt: asString(raw.completedAt, "unreported"),
      };
    },
    () => ({ kind, epistemicStatus: "simulated", metricLabel: "Simulated run — backend unreachable", metricValue: "no measured result", completedAt: "unreported" }),
  );
}

/**
 * Mint a single-use 60s ticket for the /v1/ws/studio handshake. Returns null
 * on any failure — the caller then connects with no query credential and the
 * HttpOnly session cookie alone authenticates (or the handshake fails closed).
 */
async function mintWsTicket(): Promise<string | null> {
  try {
    const res = await fetch("/v1/auth/ws-ticket", {
      method: "POST",
      credentials: "same-origin",
      headers: buildAuthHeaders(),
    });
    if (!res.ok) {
      return null;
    }
    const data: unknown = await res.json().catch(() => null);
    if (isRecord(data) && typeof data.ticket === "string" && data.ticket.trim().length > 0) {
      return data.ticket.trim();
    }
  } catch {
    // Network/backend failure — connect without a ticket.
  }
  return null;
}

export function connectStudioWebSocket(
  onEvent: (event: StudioWsEvent) => void,
): { close: () => void } {
  if (typeof window === "undefined" || typeof WebSocket === "undefined") {
    return { close: () => {} };
  }

  const isMockedOrReplacedWs =
    "mock" in (globalThis.WebSocket as unknown as Record<string, unknown>) ||
    globalThis.WebSocket !== INITIAL_WEBSOCKET_CTOR;
  if (import.meta.env.MODE === "test" && !isMockedOrReplacedWs) {
    return { close: () => {} };
  }

  let closedByCaller = false;
  let socket: WebSocket | null = null;

  const connect = () => {
    if (closedByCaller) {
      return;
    }
    // Browsers cannot set headers on a WS handshake, so mint a single-use
    // 60s ticket via POST /v1/auth/ws-ticket (cookie/header-authenticated)
    // instead of placing the session credential in the URL. The HttpOnly
    // session cookie also rides the handshake automatically as a fallback.
    void mintWsTicket().then((ticket) => {
      if (closedByCaller) {
        return;
      }
      try {
        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const qs = ticket ? `?ticket=${encodeURIComponent(ticket)}` : "";
        const url = `${protocol}//${window.location.host}/v1/ws/studio${qs}`;
        socket = new WebSocket(url);

        socket.onmessage = (msg: MessageEvent) => {
          if (closedByCaller) return;
          try {
            const parsed: unknown = JSON.parse(String(msg.data));
            if (!isRecord(parsed)) return;

            const type = typeof parsed.type === "string" ? parsed.type : "studio.event";
            const timestamp =
              typeof parsed.timestamp === "string" ? parsed.timestamp : "unreported";

            let payload: Record<string, unknown>;
            if (isRecord(parsed.payload)) {
              payload = parsed.payload;
            } else {
              payload = {};
              for (const [key, val] of Object.entries(parsed)) {
                if (key !== "type" && key !== "timestamp") {
                  payload[key] = val;
                }
              }
            }

            onEvent({ type, payload, timestamp });
          } catch {
            // Ignore malformed WebSocket frames
          }
        };
      } catch {
        socket = null;
      }
    });
  };

  void studioSessionReady().then(connect);

  return {
    close: () => {
      closedByCaller = true;
      if (socket) {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        const openState = typeof WebSocket.OPEN === "number" ? WebSocket.OPEN : 1;
        const connectingState =
          typeof WebSocket.CONNECTING === "number" ? WebSocket.CONNECTING : 0;
        if (socket.readyState === openState || socket.readyState === connectingState) {
          try {
            socket.close();
          } catch {
            // Ignore close errors
          }
        }
        socket = null;
      }
    },
  };
}

export async function fetchPlatformOverviewStatus(): Promise<{ available: boolean; mode: "api" | "local_offline" }> {
  return requestSameOriginDecoded<{ available: boolean; mode: "api" | "local_offline" }>(
    "/v1/platform/overview",
    { method: "GET" },
    (raw) => (isRecord(raw) ? { available: true, mode: "api" as const } : null),
    () => ({ available: true, mode: "local_offline" as const }),
  );
}

export async function fetchApprovalRules(): Promise<ApprovalRulesListResponse> {
  return requestSameOriginDecoded(
    "/v1/approval-rules",
    { method: "GET" },
    decodeApprovalRuleList,
    getFallbackApprovalRules,
  );
}

export interface CreateApprovalRuleInput {
  toolName: string;
  scope: string;
  modelId?: string;
  promptVersion?: string;
  ttlSeconds?: number;
}

export async function createApprovalRule(input: CreateApprovalRuleInput): Promise<{ created: boolean; rule: ApprovalRuleItem }> {
  return requestSameOriginDecoded(
    "/v1/approval-rules",
    {
      method: "POST",
      body: JSON.stringify({
        tool_name: input.toolName,
        scope: input.scope,
        model_id: input.modelId,
        prompt_version: input.promptVersion,
        ...(input.ttlSeconds ? { ttl_seconds: input.ttlSeconds } : {}),
      }),
    },
    (raw) => {
      if (!isRecord(raw)) return null;
      const rule = decodeApprovalRule(raw.rule);
      return rule ? { created: raw.created === true, rule } : null;
    },
    () => ({
      created: true,
      rule: {
        id: `rule-${Date.now()}`,
        toolName: input.toolName,
        scope: input.scope,
        createdBy: "owner",
        createdAtEpoch: Math.floor(Date.now() / 1000),
        boundModelId: input.modelId ?? null,
        boundPromptVersion: input.promptVersion ?? null,
        expiresAtEpoch: input.ttlSeconds ? Math.floor(Date.now() / 1000) + input.ttlSeconds : null,
        expired: false,
      },
    }),
  );
}

export async function reconfirmApprovalRule(
  ruleId: string,
  binding: { modelId?: string; promptVersion?: string },
): Promise<ApprovalRuleItem> {
  return requestSameOriginDecoded(
    `/v1/approval-rules/${encodeURIComponent(ruleId)}/reconfirm`,
    {
      method: "POST",
      body: JSON.stringify({
        model_id: binding.modelId,
        prompt_version: binding.promptVersion,
      }),
    },
    (raw) => (isRecord(raw) ? decodeApprovalRule(raw.reconfirmed) : null),
    () => {
      const found = getFallbackRevokedRule(ruleId);
      if (found) {
        return {
          ...found,
          boundModelId: binding.modelId ?? found.boundModelId,
          boundPromptVersion: binding.promptVersion ?? found.boundPromptVersion,
        };
      }
      return {
        id: ruleId,
        toolName: "edit_file",
        scope: "src/**",
        createdBy: "owner",
        createdAtEpoch: Math.floor(Date.now() / 1000),
        boundModelId: binding.modelId ?? null,
        boundPromptVersion: binding.promptVersion ?? null,
        expiresAtEpoch: null,
        expired: false,
      };
    },
  );
}

export async function revokeApprovalRule(ruleId: string): Promise<ApprovalRuleItem> {
  return requestSameOriginDecoded(
    `/v1/approval-rules/${encodeURIComponent(ruleId)}`,
    { method: "DELETE" },
    (raw) => (isRecord(raw) ? decodeApprovalRule(raw.revoked) : null),
    () => getFallbackRevokedRule(ruleId) ?? {
      id: ruleId,
      toolName: "edit_file",
      scope: "src/**",
      createdBy: "owner",
      createdAtEpoch: Math.floor(Date.now() / 1000),
      boundModelId: null,
      boundPromptVersion: null,
      expiresAtEpoch: null,
      expired: false,
    },
  );
}

/** Backend-published subscription tiers — canonical plan specs and quota ceilings. */
export async function fetchSubscriptionTiers(): Promise<BackendTierSpec[]> {
  return requestSameOriginDecoded(
    "/v1/platform/subscriptions/tiers",
    { method: "GET" },
    decodeSubscriptionTiers,
    getFallbackSubscriptionTiers,
  );
}

/** Marketplace settlement ledger summary — receipt-signed gross/payout/fee totals. */
export async function fetchSettlementSummary(): Promise<SettlementSummary> {
  return requestSameOriginDecoded(
    "/v1/platform/marketplace/settlements",
    { method: "GET" },
    decodeSettlementSummary,
    getFallbackSettlementSummary,
  );
}

/* ==========================================================================
   Auth Tokens & Phone Pairing — Account · optional surface (Paper 25.24)
   ========================================================================== */

export interface AuthTokenRecord {
  id: string;
  name: string;
  role: string;
  createdAt: string | null;
  lastUsedAt: string | null;
  revokedAt: string | null;
  expiresAt: string | null;
}

export interface PhonePairingCode {
  code: string;
  expiresAt: string | null;
}

function decodeAuthToken(raw: unknown): AuthTokenRecord | null {
  if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.name !== "string") return null;
  return {
    id: raw.id,
    name: raw.name,
    role: typeof raw.role === "string" ? raw.role : "",
    createdAt: typeof raw.created_at === "string" ? raw.created_at : null,
    lastUsedAt: typeof raw.last_used_at === "string" ? raw.last_used_at : null,
    revokedAt: typeof raw.revoked_at === "string" ? raw.revoked_at : null,
    expiresAt: typeof raw.expires_at === "string" ? raw.expires_at : null,
  };
}

function decodeAuthTokenList(raw: unknown): AuthTokenRecord[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.map(decodeAuthToken).filter((t): t is AuthTokenRecord => t !== null);
}

function decodePairingCode(raw: unknown): PhonePairingCode | null {
  if (!isRecord(raw) || typeof raw.code !== "string" || raw.code.length === 0) return null;
  return {
    code: raw.code,
    expiresAt: typeof raw.expires_at === "string" ? raw.expires_at : null,
  };
}

/** Runtime identity fingerprint for the pairing ceremony (whoami). */
export async function fetchRuntimeFingerprint(): Promise<string | null> {
  try {
    return await requestSameOriginDecoded(
      "/v1/auth/whoami",
      { method: "GET" },
      (raw) => (isRecord(raw) && typeof raw.runtime_fingerprint === "string" ? raw.runtime_fingerprint : null),
      () => null,
    );
  } catch {
    return null;
  }
}

/** All API tokens incl. role:"phone" paired devices. Requires MANAGE_KEYS. */
export async function fetchAuthTokens(): Promise<AuthTokenRecord[] | null> {
  try {
    return await requestSameOriginDecoded(
      "/v1/auth/tokens",
      { method: "GET" },
      decodeAuthTokenList,
      () => null,
    );
  } catch {
    return null;
  }
}

/** Mint a single-use phone pairing code (shown once; only its hash is stored). */
export async function createPhonePairingCode(): Promise<PhonePairingCode | null> {
  try {
    return await requestSameOriginDecoded(
      "/v1/auth/pairing-codes",
      { method: "POST", body: JSON.stringify({}) },
      decodePairingCode,
      () => null,
    );
  } catch {
    return null;
  }
}

/** Revoke a token/device. `/v1/auth/tokens/{id}` answers 204 with no body, so this
 *  uses a raw same-origin request rather than the JSON decoder helper. */
export async function revokeAuthToken(tokenId: string): Promise<boolean> {
  if (!tokenId) return false;
  if (shouldUseOfflineFallbackInTest()) return false;
  try {
    const headers = buildAuthHeaders();
    const response = await fetch(`/v1/auth/tokens/${encodeURIComponent(tokenId)}`, {
      method: "DELETE",
      credentials: "same-origin",
      headers,
    });
    return response.ok;
  } catch {
    return false;
  }
}

/* ==========================================================================
   P4 Console — Evidence workspace (`/v1/console/evidence/*` + tape reads)
   --------------------------------------------------------------------------
   The console never verifies bundles client-side: `verifyEvidenceBundle`
   posts the bundle to the server-side `verify_bundle` adapter and renders
   whatever verdict + findings come back, verbatim.
   ========================================================================== */

/** `GET /v1/console/evidence/status` — honest capability probe. Throws
 *  ApiRequestError on transport/authz failure so callers can distinguish
 *  `restricted` (403) from `disconnected` (network/5xx). */
export async function fetchEvidenceVerifierStatus(): Promise<EvidenceVerifierStatus> {
  return requestSameOriginDecoded(
    "/v1/console/evidence/status",
    { method: "GET" },
    decodeEvidenceVerifierStatus,
    () => ({ verifierAvailable: false, trustConfigured: false, pinnedOrgs: [] }),
  );
}

/** `POST /v1/console/evidence/verify` — submit one keelway-evidence/v0 bundle
 *  for server-side verification. The response is verdict-shaped even when
 *  verification fails or the verifier is unavailable (ok:false + findings). */
export async function verifyEvidenceBundle(bundle: EvidenceBundleV0): Promise<EvidenceVerifyVerdict> {
  return requestSameOriginDecoded(
    "/v1/console/evidence/verify",
    { method: "POST", body: JSON.stringify({ bundle }) },
    decodeEvidenceVerifyVerdict,
    () => ({
      ok: false,
      findings: ["verifier_unavailable: console verify surface unreachable"],
    }),
  );
}

/** `GET /v1/auth/whoami` — authenticated principal + verbatim permissions
 *  (drives honest action gating, e.g. hiding Export without export_datasets). */
export async function fetchWhoami(): Promise<WhoamiPrincipal | null> {
  try {
    return await requestSameOriginDecoded(
      "/v1/auth/whoami",
      { method: "GET" },
      decodeWhoami,
      () => null,
    );
  } catch {
    return null;
  }
}

/** `GET /v1/audit/merkle/root` — the tape's current merkle commitment.
 *  Structural evidence only: a valid internal root is NOT an independently
 *  signed bundle and must never be labeled as one. */
export async function fetchAuditMerkleRoot(): Promise<AuditMerkleRoot | null> {
  try {
    return await requestSameOriginDecoded(
      "/v1/audit/merkle/root",
      { method: "GET" },
      decodeAuditMerkleRoot,
      () => null,
    );
  } catch {
    return null;
  }
}
