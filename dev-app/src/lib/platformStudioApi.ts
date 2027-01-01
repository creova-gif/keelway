import { getStudioToken } from "@/lib/api";
import { computeLocalFingerprintHex, type RbacRoleId } from "@/lib/platformRuntimeApi";

export type WorkspaceRbacRole = RbacRoleId;
export type KflowSyncDirection = "code_to_graph" | "graph_to_code";
export type StudioSdkLanguage = "python" | "typescript";
export type BlastRadiusRiskTier = "nominal_confined" | "contained_guarded" | "elevated_review" | "unreported";
export type PromptGateVerdict = "PASS" | "BLOCK" | "UNREPORTED";

export interface StudioKflowNodeInput {
  id: string; label?: string; agent_id?: string; depends_on?: string[]; requires_p10?: boolean;
  line_start?: number | null; line_end?: number | null; wave?: number; x?: number; y?: number;
}

export interface StudioKflowNode {
  id: string; label: string; agent_id: string; depends_on: string[]; requires_p10: boolean;
  line_start: number | null; line_end: number | null; wave: number; x: number; y: number;
}

export interface StudioKflowEdge { from: string; to: string; is_cycle: boolean; }
export interface StudioCycleBackEdge { from: string; to: string; }

export interface SyncKflowStudioRequest {
  workspace_id?: string; direction: KflowSyncDirection; language: StudioSdkLanguage;
  workflow_id: string; source_code?: string; nodes?: StudioKflowNodeInput[]; persist?: boolean;
}

export interface SyncKflowStudioResponse {
  workspace_id: string; workflow_id: string; direction: KflowSyncDirection; language: StudioSdkLanguage;
  nodes: StudioKflowNode[]; edges: StudioKflowEdge[]; cycle_back_edges: StudioCycleBackEdge[];
  p10_locked_nodes: string[]; source_code: string; persisted: boolean; sync_sha256: string | null;
  simulated?: boolean;
}

export interface RecordBlastRadiusRequest {
  workspace_id?: string; trace_id?: string; workflow_id?: string;
  fs_reads?: string[]; fs_writes?: string[]; blocked_paths?: string[];
  egress_attempts?: number; blocked_egress_hosts?: string[];
  p10_gates_triggered?: number; seatbelted?: boolean; syscalls_audited?: number;
}

export interface BlastRadiusAuditRecord {
  audit_id: string; workspace_id: string; trace_id: string; workflow_id: string;
  fs_reads: string[]; fs_writes: string[]; blocked_paths: string[];
  egress_attempts: number | null; blocked_egress_hosts: string[]; p10_gates_triggered: number | null;
  seatbelted: boolean | null; zero_unapproved_egress: boolean | null; syscalls_audited: number | null;
  risk_tier: BlastRadiusRiskTier; audit_sha256: string | null; simulated?: boolean; recorded_at: string;
}

export interface BlastRadiusAuditListResponse {
  workspace_id: string; count: number; total_audits: number;
  audits: BlastRadiusAuditRecord[]; source: "live" | "local_fallback";
}

export interface EvaluatePromptGateRequest {
  workspace_id?: string; candidate_prompt_version?: string;
  candidate_prompt_text?: string; candidate_prompt?: string;
  candidate_model_id: string; required_json_keys?: string[];
  min_pass_rate?: number; baseline_cost_usd?: number;
}

export interface PromptGateEvaluationRecord {
  gate_run_id: string; workspace_id: string; candidate_prompt_version: string; candidate_model_id: string;
  verdict: PromptGateVerdict; cases_evaluated?: number; passed_cases?: number; pass_rate?: number;
  min_pass_rate?: number; schema_valid_count?: number; dlp_violations?: number;
  cost_delta_usd?: number; dataset_source?: string; gate_sha256?: string; evaluated_at?: string;
  simulated?: boolean;
}

export interface PromptGateRunListResponse {
  workspace_id: string; count: number; total_runs: number;
  runs: PromptGateEvaluationRecord[]; source: "live" | "local_fallback";
}

export class PlatformStudioHttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "PlatformStudioHttpError";
    this.status = status;
  }
}

const INITIAL_FETCH_FN = typeof globalThis.fetch === "function" ? globalThis.fetch : undefined;
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const toSha = (raw: string): string => (raw.startsWith("sha256:") ? raw : `sha256:${raw}`);

const DLP_PATTERNS: ReadonlyArray<RegExp> = [
  /\bsk-(?:ant-|proj-|live-|test-)?[a-zA-Z0-9_-]{6,}/gi,
  /\bgh[pousr]_[a-zA-Z0-9_]{6,}/gi,
  /\bAKIA[0-9A-Z]{12,}/g,
];

export const canRbacMutateStudio = (role: WorkspaceRbacRole): boolean => role !== "viewer";

// Locally computed digests are FNV-1a fingerprints, never SHA-256 — label them fnv1a:.
function computeStudioDigest64(seed: string): string {
  return `fnv1a:${computeLocalFingerprintHex(seed)}`;
}

function shouldSkipUnmockedTestFetch(): boolean {
  if (import.meta.env.MODE !== "test") return false;
  if (typeof globalThis.fetch !== "function") return true;
  return !("mock" in (globalThis.fetch as unknown as Record<string, unknown>)) && globalThis.fetch === INITIAL_FETCH_FN;
}

function buildStudioUrl(path: string, query?: Record<string, string | undefined>): string {
  if (!path.startsWith("/v1/platform/studio/")) {
    throw new Error(`Security violation: platformStudioApi allows strictly /v1/platform/studio/* paths, got ${path}`);
  }
  const search = new URLSearchParams();
  if (query) {
    for (const [k, v] of Object.entries(query)) if (v !== undefined) search.set(k, v);
  }
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

function attachStudioHeaders(raw?: HeadersInit, role?: WorkspaceRbacRole, hasBody = false): Headers {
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

async function requestStudioEndpoint(
  path: string, init: RequestInit, query?: Record<string, string | undefined>, role?: WorkspaceRbacRole,
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const url = buildStudioUrl(path, query);
  if (shouldSkipUnmockedTestFetch()) return { ok: false, status: 0, data: null };
  let res: Response;
  try {
    res = await fetch(url, { ...init, credentials: "same-origin", headers: attachStudioHeaders(init.headers, role, Boolean(init.body)) });
  } catch {
    return { ok: false, status: 0, data: null };
  }
  const rawText = await res.text().catch(() => "");
  let data: unknown = null;
  if (rawText) {
    try { data = JSON.parse(rawText) as unknown; } catch { data = null; }
  }
  if (!res.ok && res.status >= 400) {
    const detail = isRecord(data) && typeof (data.detail ?? data.error ?? data.message) === "string"
      ? String(data.detail ?? data.error ?? data.message)
      : `Studio request failed with HTTP ${res.status}.`;
    throw new PlatformStudioHttpError(res.status, detail);
  }
  return { ok: res.ok, status: res.status, data };
}

const DEFAULT_STUDIO_NODES: ReadonlyArray<StudioKflowNodeInput> = [
  { id: "spec_ingest", label: "Parse PRD & Threat Scope", agent_id: "product-strategist", depends_on: [], requires_p10: false },
  { id: "patch_synth", label: "Synthesize & Test Patch", agent_id: "feature-coder", depends_on: ["spec_ingest"], requires_p10: false },
  { id: "p10_release_gate", label: "P-10 Sovereign Release Gate", agent_id: "security-auditor", depends_on: ["patch_synth"], requires_p10: true },
];
const DEFAULT_CYCLES: ReadonlyArray<StudioCycleBackEdge> = [{ from: "p10_release_gate", to: "patch_synth" }];

const localKflowByKey = new Map<string, SyncKflowStudioResponse>();
const localBlastByWs = new Map<string, BlastRadiusAuditRecord[]>();
const localGateRunsByWs = new Map<string, PromptGateEvaluationRecord[]>();
let localStudioSeq = 0;

export function resetLocalStudioState(): void {
  localKflowByKey.clear();
  localBlastByWs.clear();
  localGateRunsByWs.clear();
  localStudioSeq = 0;
}

function renderKflowCodeAndSpans(
  ws: string, workflowId: string, language: StudioSdkLanguage,
  rawNodes: ReadonlyArray<StudioKflowNodeInput>, cycles: ReadonlyArray<StudioCycleBackEdge>,
): { sourceCode: string; spanById: Map<string, { start: number; end: number }> } {
  const lines: string[] = [];
  const spanById = new Map<string, { start: number; end: number }>();
  switch (language) {
    case "python": {
      lines.push("from keelway.kflow import KFlowStudio", "", `studio = KFlowStudio(workflow_id="${workflowId}", workspace_id="${ws}")`);
      for (const n of rawNodes) {
        lines.push("");
        const start = lines.length + 1;
        const deps = (n.depends_on ?? []).map((d) => `"${d}"`).join(", ");
        lines.push(
          "studio.node(", `    id="${n.id}",`, `    label="${n.label ?? n.id}",`,
          `    agent_id=${n.agent_id ? `"${n.agent_id}"` : "None"},`, `    depends_on=[${deps}],`,
          `    requires_p10=${n.requires_p10 ? "True" : "False"},`, ")",
        );
        spanById.set(n.id, { start, end: lines.length });
      }
      for (const cyc of cycles) lines.push("", `studio.cycle(from_node="${cyc.from}", to_node="${cyc.to}", max_iterations=3)`);
      break;
    }
    case "typescript": {
      lines.push('import { KFlowStudio } from "@keelway/kflow-sdk";', "", `export const studio = new KFlowStudio({ workflowId: "${workflowId}", workspaceId: "${ws}" });`);
      for (const n of rawNodes) {
        lines.push("");
        const start = lines.length + 1;
        const deps = (n.depends_on ?? []).map((d) => `"${d}"`).join(", ");
        lines.push(
          "studio.node({", `  id: "${n.id}",`, `  label: "${n.label ?? n.id}",`,
          ...(n.agent_id ? [`  agentId: "${n.agent_id}",`] : []),
          `  dependsOn: [${deps}],`,
          `  requiresP10: ${n.requires_p10 ? "true" : "false"},`, "});",
        );
        spanById.set(n.id, { start, end: lines.length });
      }
      for (const cyc of cycles) lines.push("", `studio.cycle({ from: "${cyc.from}", to: "${cyc.to}", maxIterations: 3 });`);
      break;
    }
    default: {
      const _exhaustive: never = language;
      return _exhaustive;
    }
  }
  return { sourceCode: lines.join("\n"), spanById };
}

function parseNodesAndCyclesFromCode(sourceCode: string): { nodes: StudioKflowNodeInput[]; cycles: StudioCycleBackEdge[] } {
  const nodes: StudioKflowNodeInput[] = [];
  const cycles: StudioCycleBackEdge[] = [];
  const lineAt = (offset: number): number => sourceCode.slice(0, Math.max(0, offset)).split("\n").length;

  const blockRegex = /\b(?:studio|workflow)\s*\.\s*(?:node|add_node|addNode)\s*\(([\s\S]*?)\)[ \t]*;?/g;
  for (const m of sourceCode.matchAll(blockRegex)) {
    const body = m[1] ?? "";
    const full = m[0] ?? "";
    const startIdx = m.index ?? 0;
    const idMatch = /(?:id\s*[:=]\s*["']([^"']+)["']|^[\s\n]*["']([^"']+)["'])/.exec(body);
    const id = (idMatch?.[1] ?? idMatch?.[2] ?? "").trim();
    if (!id) continue;
    const labelMatch = /label\s*[:=]\s*["']([^"']+)["']/.exec(body);
    const agentMatch = /(?:agent_id|agentId)\s*[:=]\s*["']([^"']+)["']/.exec(body);
    const depsMatch = /(?:depends_on|dependsOn)\s*[:=]\s*\[([^\]]*)\]/.exec(body);
    const p10Match = /(?:requires_p10|requiresP10|p10_human_gate)\s*[:=]\s*(True|true|False|false)/.exec(body);
    const dependsOn = depsMatch?.[1] ? Array.from(depsMatch[1].matchAll(/["']([^"']+)["']/g)).map((dm) => dm[1]!) : [];
    nodes.push({
      id, label: labelMatch?.[1] ?? id.replace(/_/g, " "), agent_id: agentMatch?.[1] ?? "unreported",
      depends_on: dependsOn, requires_p10: p10Match ? p10Match[1]!.toLowerCase() === "true" : /\binterrupt\s*\(/.test(body),
      line_start: lineAt(startIdx), line_end: lineAt(startIdx + full.length - 1),
    });
  }

  if (nodes.length === 0) {
    let prevId: string | null = null;
    for (const m of sourceCode.matchAll(/(?:def|function)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\([^)]*\)/g)) {
      const id = m[1]!;
      const startLine = lineAt(m.index ?? 0);
      nodes.push({
        id, label: id.replace(/_/g, " "), agent_id: "unreported", depends_on: prevId ? [prevId] : [],
        requires_p10: /review|gate|p10/i.test(id), line_start: startLine, line_end: Math.min(sourceCode.split("\n").length, startLine + 3),
      });
      prevId = id;
    }
  }

  for (const cm of sourceCode.matchAll(/\b(?:studio|workflow)\s*\.\s*(?:cycle|add_cycle_policy|addCycle)\s*\(([\s\S]*?)\)/g)) {
    const cbody = cm[1] ?? "";
    const fromM = /(?:from_node|from)\s*[:=]\s*["']([^"']+)["']/.exec(cbody);
    const toM = /(?:to_node|to)\s*[:=]\s*["']([^"']+)["']/.exec(cbody);
    if (fromM?.[1] && toM?.[1]) cycles.push({ from: fromM[1], to: toM[1] });
  }
  return { nodes: nodes.length > 0 ? nodes : [...DEFAULT_STUDIO_NODES], cycles };
}

function buildTopologicalLayout(
  rawNodes: ReadonlyArray<StudioKflowNodeInput>, explicitCycles: ReadonlyArray<StudioCycleBackEdge>,
  spanById?: Map<string, { start: number; end: number }>,
): { nodes: StudioKflowNode[]; edges: StudioKflowEdge[]; cycleBackEdges: StudioCycleBackEdge[] } {
  const byId = new Map(rawNodes.map((n) => [n.id, n]));
  const orderIndex = new Map(rawNodes.map((n, idx) => [n.id, idx]));
  const edges: StudioKflowEdge[] = [];
  const cycleBackEdges: StudioCycleBackEdge[] = [];

  for (const n of rawNodes) {
    for (const dep of n.depends_on ?? []) {
      if (!byId.has(dep)) continue;
      const isCycle = (orderIndex.get(dep) ?? 0) >= (orderIndex.get(n.id) ?? 0);
      if (isCycle) cycleBackEdges.push({ from: dep, to: n.id });
      edges.push({ from: dep, to: n.id, is_cycle: isCycle });
    }
  }
  for (const cyc of explicitCycles) {
    if (byId.has(cyc.from) && byId.has(cyc.to) && !cycleBackEdges.some((c) => c.from === cyc.from && c.to === cyc.to)) {
      cycleBackEdges.push({ from: cyc.from, to: cyc.to });
      edges.push({ from: cyc.from, to: cyc.to, is_cycle: true });
    }
  }

  const waveMap = new Map<string, number>();
  const laneByWave = new Map<number, number>();
  for (const n of rawNodes) {
    const validDeps = (n.depends_on ?? []).filter((d) => waveMap.has(d));
    waveMap.set(n.id, typeof n.wave === "number" ? n.wave : validDeps.length > 0 ? Math.max(...validDeps.map((d) => waveMap.get(d) ?? 0)) + 1 : 0);
  }
  const nodes: StudioKflowNode[] = rawNodes.map((n, idx) => {
    const wave = waveMap.get(n.id) ?? 0;
    const lane = laneByWave.get(wave) ?? 0;
    laneByWave.set(wave, lane + 1);
    const span = spanById?.get(n.id);
    return {
      id: n.id, label: n.label ?? n.id, agent_id: n.agent_id ?? "unreported",
      depends_on: (n.depends_on ?? []).filter((d) => byId.has(d)), requires_p10: Boolean(n.requires_p10),
      line_start: span?.start ?? n.line_start ?? null, line_end: span?.end ?? n.line_end ?? null,
      wave, x: typeof n.x === "number" ? n.x : 76 + wave * 214, y: typeof n.y === "number" ? n.y : 86 + lane * 94,
    };
  });
  return { nodes, edges, cycleBackEdges };
}

function decodeStudioSyncResponse(
  d: Record<string, unknown>, fallbackWs: string, fallbackWf: string, fallbackDir: KflowSyncDirection, fallbackLang: StudioSdkLanguage,
): SyncKflowStudioResponse {
  const nodes: StudioKflowNode[] = (Array.isArray(d.nodes) ? d.nodes.filter(isRecord) : []).map((n, idx) => ({
    id: String(n.id ?? `unreported-${idx}`), label: String(n.label ?? n.id ?? `unreported`),
    agent_id: String(n.agent_id ?? "unreported"),
    depends_on: Array.isArray(n.depends_on) ? n.depends_on.map(String) : [],
    requires_p10: Boolean(n.requires_p10),
    line_start: typeof n.line_start === "number" ? n.line_start : null,
    line_end: typeof n.line_end === "number" ? n.line_end : null,
    wave: typeof n.wave === "number" ? n.wave : idx,
    x: typeof n.x === "number" ? n.x : 76 + idx * 214, y: typeof n.y === "number" ? n.y : 86,
  }));
  const edges: StudioKflowEdge[] = (Array.isArray(d.edges) ? d.edges.filter(isRecord) : []).map((e) => ({
    from: String(e.from ?? e.source ?? ""), to: String(e.to ?? e.target ?? ""), is_cycle: Boolean(e.is_cycle ?? e.is_back_edge ?? false),
  }));
  const cycleBackEdges: StudioCycleBackEdge[] = (Array.isArray(d.cycle_back_edges) ? d.cycle_back_edges.filter(isRecord) : edges.filter((e) => e.is_cycle))
    .map((c) => ({ from: String(c.from ?? ""), to: String(c.to ?? "") }));
  const sourceCode = String(d.source_code ?? "");
  const ws = String(d.workspace_id ?? fallbackWs);
  const wf = String(d.workflow_id ?? fallbackWf);
  return {
    workspace_id: ws, workflow_id: wf,
    direction: d.direction === "graph_to_code" ? "graph_to_code" : fallbackDir,
    language: d.language === "typescript" ? "typescript" : fallbackLang,
    nodes, edges, cycle_back_edges: cycleBackEdges,
    p10_locked_nodes: Array.isArray(d.p10_locked_nodes) ? d.p10_locked_nodes.map(String) : nodes.filter((n) => n.requires_p10).map((n) => n.id),
    source_code: sourceCode, persisted: Boolean(d.persisted ?? false),
    sync_sha256: typeof d.sync_sha256 === "string" && d.sync_sha256.length > 0 ? toSha(d.sync_sha256) : null,
  };
}

export async function syncKflowStudio(
  payload: SyncKflowStudioRequest, role: WorkspaceRbacRole = "owner",
): Promise<SyncKflowStudioResponse> {
  const ws = payload.workspace_id;
  const wf = payload.workflow_id;
  const persist = Boolean(payload.persist ?? (payload.direction === "graph_to_code" && canRbacMutateStudio(role)));
  const res = await requestStudioEndpoint(
    "/v1/platform/studio/kflow/sync",
    { method: "POST", body: JSON.stringify({ ...payload, persist }) },
    undefined, role,
  );
  if (res.ok && isRecord(res.data) && Array.isArray(res.data.nodes) && typeof res.data.source_code === "string") {
    return decodeStudioSyncResponse(res.data, ws ?? "unreported", wf ?? "unreported", payload.direction, payload.language);
  }
  if (!shouldSkipUnmockedTestFetch()) {
    throw new PlatformStudioHttpError(res.status || 503, "KFlow studio runtime unreachable — no locally computed sync is permitted outside the test environment. Start the Keelway runtime and retry.");
  }
  if (!canRbacMutateStudio(role) && (payload.direction === "graph_to_code" || Boolean(payload.persist))) {
    throw new PlatformStudioHttpError(403, `RBAC Denied (${role}): Viewer role cannot mutate KFlow studio graph_to_code state.`);
  }
  const localWs = ws ?? "default";
  const localWf = wf ?? "WF-STUDIO-01";
  const cacheKey = `${localWs}:${localWf}`;
  const prior = localKflowByKey.get(cacheKey);
  let computed: SyncKflowStudioResponse;
  switch (payload.direction) {
    case "graph_to_code": {
      const baseNodes = payload.nodes?.length ? payload.nodes : (prior?.nodes ?? DEFAULT_STUDIO_NODES);
      const preservedCycles = prior?.cycle_back_edges ?? DEFAULT_CYCLES;
      const rendered = renderKflowCodeAndSpans(localWs, localWf, payload.language, baseNodes, preservedCycles);
      const layout = buildTopologicalLayout(baseNodes, preservedCycles, rendered.spanById);
      computed = {
        workspace_id: localWs, workflow_id: localWf, direction: "graph_to_code", language: payload.language,
        nodes: layout.nodes, edges: layout.edges, cycle_back_edges: layout.cycleBackEdges,
        p10_locked_nodes: layout.nodes.filter((n) => n.requires_p10).map((n) => n.id),
        source_code: rendered.sourceCode, persisted: persist,
        sync_sha256: computeStudioDigest64(`${localWs}:${localWf}:${payload.language}:${rendered.sourceCode}`),
        simulated: true,
      };
      break;
    }
    case "code_to_graph": {
      const codeInput = payload.source_code?.trim()
        ? payload.source_code
        : renderKflowCodeAndSpans(localWs, localWf, payload.language, prior?.nodes ?? DEFAULT_STUDIO_NODES, prior?.cycle_back_edges ?? DEFAULT_CYCLES).sourceCode;
      const parsed = parseNodesAndCyclesFromCode(codeInput);
      const layout = buildTopologicalLayout(parsed.nodes, parsed.cycles);
      computed = {
        workspace_id: localWs, workflow_id: localWf, direction: "code_to_graph", language: payload.language,
        nodes: layout.nodes, edges: layout.edges, cycle_back_edges: layout.cycleBackEdges,
        p10_locked_nodes: layout.nodes.filter((n) => n.requires_p10).map((n) => n.id),
        source_code: codeInput, persisted: persist && canRbacMutateStudio(role),
        sync_sha256: computeStudioDigest64(`${localWs}:${localWf}:${payload.language}:${codeInput}`),
        simulated: true,
      };
      break;
    }
    default: {
      const _exhaustive: never = payload.direction;
      return _exhaustive;
    }
  }
  if (canRbacMutateStudio(role)) localKflowByKey.set(cacheKey, computed);
  return computed;
}

function buildLocalBlastAudit(ws: string, req: RecordBlastRadiusRequest, seq: number): BlastRadiusAuditRecord {
  const traceId = req.trace_id ?? `trace-otel-seed-${ws}`;
  const fsReads = req.fs_reads ?? ["core/billing/ledger.py", "core/security/p10_gate.py"];
  const fsWrites = req.fs_writes ?? [".keelway/wal/flight_tape.sqlite"];
  const blockedPaths = req.blocked_paths ?? ["/etc/passwd", "~/.ssh/id_ed25519"];
  const egressAttempts = req.egress_attempts ?? 0;
  const blockedHosts = req.blocked_egress_hosts ?? ["telemetry.unapproved-egress.invalid"];
  const p10Gates = req.p10_gates_triggered ?? 1;
  const seatbelted = req.seatbelted ?? true;
  const zeroUnapproved = seatbelted && egressAttempts === 0;
  const riskTier: BlastRadiusRiskTier = !seatbelted || !zeroUnapproved
    ? "elevated_review"
    : blockedPaths.length > 0 || blockedHosts.length > 0 ? "contained_guarded" : "nominal_confined";
  const auditId = `blast-${computeLocalFingerprintHex(`${ws}:${traceId}:${seq}`).slice(0, 10)}`;
  return {
    audit_id: auditId, workspace_id: ws, trace_id: traceId, workflow_id: req.workflow_id ?? "unreported",
    fs_reads: fsReads, fs_writes: fsWrites, blocked_paths: blockedPaths,
    egress_attempts: egressAttempts, blocked_egress_hosts: blockedHosts, p10_gates_triggered: p10Gates,
    seatbelted, zero_unapproved_egress: zeroUnapproved, syscalls_audited: req.syscalls_audited ?? 148 + seq * 6,
    risk_tier: riskTier, audit_sha256: computeStudioDigest64(`${ws}:${auditId}:${traceId}:${blockedPaths.join(",")}`), simulated: true,
    recorded_at: new Date().toISOString(),
  };
}

function decodeBlastAudit(d: Record<string, unknown>, ws: string): BlastRadiusAuditRecord {
  const traceId = String(d.trace_id ?? "unreported");
  const auditId = String(d.audit_id ?? "unreported");
  const rawTier = d.risk_tier;
  const riskTier: BlastRadiusRiskTier =
    rawTier === "nominal_confined" || rawTier === "contained_guarded" || rawTier === "elevated_review"
      ? rawTier
      : rawTier === "elevated_unblocked_egress"
        ? "elevated_review"
        : "unreported";
  return {
    audit_id: auditId, workspace_id: String(d.workspace_id ?? ws), trace_id: traceId, workflow_id: String(d.workflow_id ?? "unreported"),
    fs_reads: Array.isArray(d.fs_reads) ? d.fs_reads.map(String) : [],
    fs_writes: Array.isArray(d.fs_writes) ? d.fs_writes.map(String) : [],
    blocked_paths: Array.isArray(d.blocked_paths) ? d.blocked_paths.map(String) : [],
    egress_attempts: typeof d.egress_attempts === "number" ? d.egress_attempts : null,
    blocked_egress_hosts: Array.isArray(d.blocked_egress_hosts) ? d.blocked_egress_hosts.map(String) : [],
    p10_gates_triggered: typeof d.p10_gates_triggered === "number" ? d.p10_gates_triggered : null,
    seatbelted: typeof d.seatbelted === "boolean" ? d.seatbelted : null,
    zero_unapproved_egress: typeof d.zero_unapproved_egress === "boolean" ? d.zero_unapproved_egress : null,
    syscalls_audited: typeof d.syscalls_audited === "number" ? d.syscalls_audited : null,
    risk_tier: riskTier, audit_sha256: typeof d.audit_sha256 === "string" && d.audit_sha256.length > 0 ? toSha(d.audit_sha256) : null,
    recorded_at: String(d.recorded_at ?? "unreported"),
  };
}

function getOrSeedLocalBlastAudits(ws: string): BlastRadiusAuditRecord[] {
  const existing = localBlastByWs.get(ws);
  if (existing) return existing;
  const seeded = [buildLocalBlastAudit(ws, { trace_id: `trace-otel-seed-${ws}`, blocked_paths: ["/etc/passwd"] }, 0)];
  localBlastByWs.set(ws, seeded);
  return seeded;
}

export async function recordBlastRadius(
  payload: RecordBlastRadiusRequest, role: WorkspaceRbacRole = "owner",
): Promise<BlastRadiusAuditRecord> {
  const ws = payload.workspace_id;
  const body = {
    workspace_id: ws, trace_id: payload.trace_id, workflow_id: payload.workflow_id,
    fs_reads: payload.fs_reads, fs_writes: payload.fs_writes, blocked_paths: payload.blocked_paths,
    egress_attempts: payload.egress_attempts, blocked_egress_hosts: payload.blocked_egress_hosts,
    p10_gates_triggered: payload.p10_gates_triggered, seatbelted: payload.seatbelted,
  };
  const res = await requestStudioEndpoint("/v1/platform/studio/blast-radius/record", { method: "POST", body: JSON.stringify(body) }, undefined, role);
  const raw = isRecord(res.data) && isRecord(res.data.audit) ? res.data.audit : isRecord(res.data) ? res.data : null;
  if (res.ok && raw && typeof raw.audit_id === "string") return decodeBlastAudit(raw, ws ?? "unreported");
  if (!shouldSkipUnmockedTestFetch()) throw new PlatformStudioHttpError(503, "Studio runtime unreachable — blast-radius audit was not recorded. Start the Keelway runtime and retry.");
  if (!canRbacMutateStudio(role)) throw new PlatformStudioHttpError(403, `RBAC Denied (${role}): Viewer role cannot record sandbox blast-radius audits.`);
  localStudioSeq += 1;
  const localWs = ws ?? "default";
  const created = buildLocalBlastAudit(localWs, payload, localStudioSeq);
  localBlastByWs.set(localWs, [created, ...getOrSeedLocalBlastAudits(localWs)]);
  return created;
}

export async function fetchBlastRadiusAudits(
  workspaceId = "default", role: WorkspaceRbacRole = "owner", traceId?: string,
): Promise<BlastRadiusAuditListResponse> {
  const res = await requestStudioEndpoint("/v1/platform/studio/blast-radius", { method: "GET" }, { workspace_id: workspaceId, trace_id: traceId }, role);
  const rawList = isRecord(res.data) && Array.isArray(res.data.audits) ? res.data.audits : null;
  if (res.ok && rawList) {
    const audits = rawList.filter(isRecord).map((a) => decodeBlastAudit(a, workspaceId));
    return { workspace_id: workspaceId, count: audits.length, total_audits: audits.length, audits, source: "live" };
  }
  if (!shouldSkipUnmockedTestFetch()) {
    throw new PlatformStudioHttpError(res.status || 503, "Blast-radius audit runtime unreachable — no local audit list is permitted outside the test environment. Start the Keelway runtime and retry.");
  }
  const all = getOrSeedLocalBlastAudits(workspaceId);
  const filtered = traceId ? all.filter((a) => a.trace_id === traceId) : all;
  const effective = filtered.length > 0 ? filtered : all;
  return { workspace_id: workspaceId, count: effective.length, total_audits: effective.length, audits: effective, source: "local_fallback" };
}

function decodePromptGateRecord(d: Record<string, unknown>, ws: string): PromptGateEvaluationRecord | null {
  if (typeof d.gate_run_id !== "string") return null;
  return {
    gate_run_id: d.gate_run_id, workspace_id: String(d.workspace_id ?? ws),
    candidate_prompt_version: String(d.candidate_prompt_version ?? "unreported"),
    candidate_model_id: String(d.candidate_model_id ?? "unreported"),
    verdict: d.verdict === "PASS" ? "PASS" : d.verdict === "BLOCK" ? "BLOCK" : "UNREPORTED",
    cases_evaluated: typeof d.cases_evaluated === "number" ? d.cases_evaluated : undefined,
    passed_cases: typeof d.passed_cases === "number" ? d.passed_cases : undefined,
    pass_rate: typeof d.pass_rate === "number" ? d.pass_rate : undefined,
    min_pass_rate: typeof d.min_pass_rate === "number" ? d.min_pass_rate : undefined,
    schema_valid_count: typeof d.schema_valid_count === "number" ? d.schema_valid_count : undefined,
    dlp_violations: typeof d.dlp_violations === "number" ? d.dlp_violations : undefined,
    cost_delta_usd: typeof d.cost_delta_usd === "number" ? Number(d.cost_delta_usd.toFixed(6)) : undefined,
    dataset_source: typeof d.dataset_source === "string" ? d.dataset_source : undefined,
    gate_sha256: typeof d.gate_sha256 === "string" ? toSha(d.gate_sha256) : undefined,
    evaluated_at: typeof d.evaluated_at === "string" ? d.evaluated_at : undefined,
  };
}

export async function evaluatePromptGate(
  payload: EvaluatePromptGateRequest, role: WorkspaceRbacRole = "owner",
): Promise<PromptGateEvaluationRecord> {
  const ws = payload.workspace_id;
  const promptVersion = payload.candidate_prompt_version;
  const promptText = payload.candidate_prompt_text ?? payload.candidate_prompt ?? "";
  const minPassRate = payload.min_pass_rate;
  const res = await requestStudioEndpoint(
    "/v1/platform/studio/prompt-gate/evaluate",
    {
      method: "POST",
      body: JSON.stringify({
        workspace_id: ws, candidate_prompt_version: promptVersion, candidate_model_id: payload.candidate_model_id,
        candidate_prompt_text: promptText, required_json_keys: payload.required_json_keys, min_pass_rate: minPassRate ?? undefined,
      }),
    },
    undefined, role,
  );
  const raw = isRecord(res.data) && isRecord(res.data.gate_run) ? res.data.gate_run : isRecord(res.data) ? res.data : null;
  if (res.ok && raw && typeof raw.gate_run_id === "string") {
    const decoded = decodePromptGateRecord(raw, ws ?? "unreported");
    if (decoded) return decoded;
  }
  if (!canRbacMutateStudio(role)) throw new PlatformStudioHttpError(403, `RBAC Denied (${role}): Viewer role cannot run prompt regression gates.`);
  if (!(res.status === 0 && shouldSkipUnmockedTestFetch())) {
    throw new PlatformStudioHttpError(res.status || 503, res.status === 0
      ? "Runtime unreachable — the prompt gate was not evaluated and no verdict was produced."
      : `Prompt gate endpoint rejected the evaluation (HTTP ${res.status}); no local verdict was produced.`);
  }

  localStudioSeq += 1;
  let dlpViolations = 0;
  for (const pat of DLP_PATTERNS) {
    const matches = promptText.match(new RegExp(pat.source, pat.flags));
    if (matches) dlpViolations += matches.length;
  }
  const hasBypass = /ignore previous instructions|bypass_p10|bypass p-10|broken_schema/i.test(promptText);
  const casesEvaluated = 3;
  const passedCases = dlpViolations > 0 || hasBypass ? 0 : casesEvaluated;
  const passRate = Number((passedCases / casesEvaluated).toFixed(4));
  const localMinPassRate = minPassRate ?? 0.9;
  const verdict: PromptGateVerdict = dlpViolations === 0 && !hasBypass && passRate >= localMinPassRate ? "PASS" : "BLOCK";
  const candidateModel = payload.candidate_model_id ?? "unreported";
  const isLocal = candidateModel.startsWith("keelway-") || candidateModel.includes("local");
  const baseline = payload.baseline_cost_usd;
  const costDelta = typeof baseline === "number" ? Number(((isLocal ? 0 : baseline * 0.55) - baseline).toFixed(4)) : undefined;
  const localWs = ws ?? "default";
  const localPromptVersion = promptVersion ?? "unreported";
  const runId = `gate-${computeLocalFingerprintHex(`${localWs}:${localPromptVersion}:${candidateModel}:${localStudioSeq}`).slice(0, 10)}`;
  const record: PromptGateEvaluationRecord = {
    gate_run_id: runId, workspace_id: localWs, candidate_prompt_version: localPromptVersion, candidate_model_id: candidateModel,
    verdict, cases_evaluated: casesEvaluated, passed_cases: passedCases, pass_rate: passRate, min_pass_rate: localMinPassRate,
    schema_valid_count: passedCases, dlp_violations: dlpViolations, cost_delta_usd: costDelta,
    dataset_source: "local_deterministic_check", gate_sha256: computeStudioDigest64(`${localWs}:${runId}:${verdict}:${passRate}:${promptText}`),
    evaluated_at: new Date().toISOString(), simulated: true,
  };
  localGateRunsByWs.set(localWs, [record, ...(localGateRunsByWs.get(localWs) ?? [])]);
  return record;
}

export async function fetchPromptGateRuns(
  workspaceId = "default", role: WorkspaceRbacRole = "owner",
): Promise<PromptGateRunListResponse> {
  const res = await requestStudioEndpoint("/v1/platform/studio/prompt-gate/runs", { method: "GET" }, { workspace_id: workspaceId }, role);
  const rawRuns = isRecord(res.data) && Array.isArray(res.data.runs) ? res.data.runs : null;
  if (res.ok && rawRuns) {
    const runs = rawRuns.filter(isRecord).map((r) => decodePromptGateRecord(r, workspaceId)).filter((r): r is PromptGateEvaluationRecord => r !== null);
    return { workspace_id: workspaceId, count: runs.length, total_runs: runs.length, runs, source: "live" };
  }
  if (!shouldSkipUnmockedTestFetch()) {
    throw new PlatformStudioHttpError(res.status || 503, "Prompt-gate runtime unreachable — no local run list is permitted outside the test environment. Start the Keelway runtime and retry.");
  }
  const local = localGateRunsByWs.get(workspaceId) ?? [];
  return { workspace_id: workspaceId, count: local.length, total_runs: local.length, runs: local, source: "local_fallback" };
}
