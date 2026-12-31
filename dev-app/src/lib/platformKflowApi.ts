import { getStudioToken } from "@/lib/api";
import { buildRuntimeUrl, computeLocalFingerprintHex, type RbacRoleId } from "@/lib/platformRuntimeApi";

export type KflowRunStatus = "completed" | "awaiting_p10" | "failed" | "unreported";
export type CrdtOpKind = "set" | "remove";

export interface KflowNodeInput { id: string; label: string; agent_id: string; depends_on: string[]; requires_p10: boolean; }
export interface KflowExecutedNode extends KflowNodeInput { status: string; wave: number | null; output_digest: string | null; }
export interface KflowDagRunResult {
  run_id: string; workspace_id: string; workflow_id: string; status: KflowRunStatus; held_node_id: string | null;
  topological_order: string[]; waves: string[][]; tokens_used: number | null; token_budget: number | null;
  nodes: KflowExecutedNode[]; receipt_sha256: string | null; created_at?: string;
  /** True when the run was simulated locally — never presented as ledger truth. */
  simulated?: boolean;
}
export interface KspacesCrdtOperation { op: CrdtOpKind; namespace?: string; key: string; value?: string | number | boolean | null; lamport_ts?: number; }
export interface KspacesCrdtEntry { namespace: string; key: string; value: unknown; lamport_ts: number | null; peer_id: string; tombstone: boolean; }
export interface KspacesCrdtState {
  workspace_id: string; peer_id: string; applied_count: number | null; active_keys_count: number | null;
  vector_clock: Record<string, number>; state_digest_sha256: string | null; entries: KspacesCrdtEntry[];
  /** True when the snapshot was built locally — never presented as server state. */
  simulated?: boolean;
}
export interface PlatformSbomSummary {
  workspace_id: string; verified: boolean; verification_status: string; bom_format: string | null; spec_version: string | null;
  serial_number: string | null; component_count: number | null; root_digest_sha256: string | null; provenance_signature: string | null;
}

export class PlatformKflowHttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.name = "PlatformKflowHttpError"; this.status = status; }
}

const INITIAL_FETCH_FN = typeof globalThis.fetch === "function" ? globalThis.fetch : undefined;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const toSha = (raw: string): string => (raw.startsWith("sha256:") ? raw : `sha256:${raw}`);

function shouldSkipUnmockedTestFetch(): boolean {
  if (import.meta.env.MODE !== "test") return false;
  if (typeof globalThis.fetch !== "function") return true;
  return !("mock" in (globalThis.fetch as unknown as Record<string, unknown>)) && globalThis.fetch === INITIAL_FETCH_FN;
}

function attachRuntimeHeaders(raw?: HeadersInit, role?: RbacRoleId, hasBody = false): Headers {
  const headers = new Headers(raw);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (hasBody && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (role) headers.set("X-Keelway-Role", role);
  const token = getStudioToken();
  if (token) { headers.set("Authorization", `Bearer ${token}`); headers.set("X-Studio-Token", token); headers.set("X-Keelway-Token", token); }
  return headers;
}

async function requestKflowJson(path: string, init: RequestInit, query?: Record<string, string | undefined>, role?: RbacRoleId) {
  const url = buildRuntimeUrl(path, query);
  if (shouldSkipUnmockedTestFetch()) return { ok: false, status: 0, data: null as unknown };
  let res: Response;
  try {
    res = await fetch(url, { ...init, credentials: "same-origin", headers: attachRuntimeHeaders(init.headers, role, Boolean(init.body)) });
  } catch { return { ok: false, status: 0, data: null as unknown }; }
  const data = (await res.json().catch(() => null)) as unknown;
  if (!res.ok && res.status >= 400) {
    const detail = isRecord(data) && typeof (data.detail ?? data.error) === "string" ? String(data.detail ?? data.error) : `Request failed with HTTP ${res.status}.`;
    throw new PlatformKflowHttpError(res.status, detail);
  }
  return { ok: res.ok, status: res.status, data };
}

export const canRbacRunKflowOrCrdt = (role: RbacRoleId): boolean => role !== "viewer";
export const canRbacApproveP10Dag = (role: RbacRoleId): boolean => role === "owner" || role === "operator";

const localRunsStore = new Map<string, KflowDagRunResult[]>();
const localCrdtStore = new Map<string, { clock: Record<string, number>; entries: Map<string, KspacesCrdtEntry> }>();
export function resetLocalKflowCrdtState(): void { localRunsStore.clear(); localCrdtStore.clear(); }

function decodeDagRun(raw: Record<string, unknown>, ws: string, wfId?: string, budget?: number): KflowDagRunResult {
  const status: KflowRunStatus = raw.status === "completed" || raw.status === "awaiting_p10" || raw.status === "failed" ? raw.status : "unreported";
  const nodes = (Array.isArray(raw.nodes) ? raw.nodes.filter(isRecord) : []).map((n, idx): KflowExecutedNode => ({
    id: typeof n.id === "string" && n.id ? n.id : `unreported-${idx + 1}`, label: String(n.label ?? n.name ?? "unreported"), agent_id: String(n.agent_id ?? n.agentId ?? "unreported"),
    depends_on: Array.isArray(n.depends_on) ? n.depends_on.map(String) : [], requires_p10: Boolean(n.requires_p10),
    status: String(n.status ?? "unreported"), wave: typeof n.wave === "number" ? n.wave : null,
    output_digest: typeof n.output_digest === "string" && n.output_digest.length > 0 ? toSha(n.output_digest) : null,
  }));
  const topo = Array.isArray(raw.topological_order) ? raw.topological_order.map(String) : nodes.map((n) => n.id);
  const waves = Array.isArray(raw.waves) ? raw.waves.map((w) => (Array.isArray(w) ? w.map(String) : [])) : (topo.length ? [topo] : []);
  return {
    run_id: String(raw.run_id ?? "unreported"),
    workspace_id: String(raw.workspace_id ?? ws), workflow_id: String(raw.workflow_id ?? wfId ?? "unreported"),
    status, held_node_id: typeof raw.held_node_id === "string" ? raw.held_node_id : null,
    topological_order: topo, waves, tokens_used: typeof raw.tokens_used === "number" ? raw.tokens_used : null,
    token_budget: typeof raw.token_budget === "number" ? raw.token_budget : budget ?? null, nodes,
    receipt_sha256: typeof raw.receipt_sha256 === "string" && raw.receipt_sha256.length > 0 ? toSha(raw.receipt_sha256) : null,
    created_at: typeof raw.created_at === "string" ? raw.created_at : undefined,
  };
}

export async function postExecuteKflowDag(params: {
  workspaceId?: string; workflowId: string; nodes: KflowNodeInput[];
  trigger?: string; tokenBudget?: number; approvedNodeIds?: string[]; role?: RbacRoleId;
}): Promise<KflowDagRunResult> {
  const ws = params.workspaceId ?? "default", role = params.role, budget = params.tokenBudget, approved = params.approvedNodeIds ?? [];
  const res = await requestKflowJson("/v1/platform/automation/workflows/execute", {
    method: "POST", body: JSON.stringify({ workspace_id: ws, workflow_id: params.workflowId, nodes: params.nodes, ...(params.trigger != null ? { trigger: params.trigger } : {}), ...(budget != null ? { token_budget: budget } : {}), ...(params.approvedNodeIds != null ? { approved_node_ids: approved } : {}) }),
  }, undefined, role);
  if (res.ok && isRecord(res.data)) return decodeDagRun(res.data, ws, params.workflowId, budget);
  if (role !== undefined && !canRbacRunKflowOrCrdt(role)) throw new PlatformKflowHttpError(403, `Role "${role}" cannot execute KFlow DAGs.`);
  if (approved.length > 0 && role !== undefined && !canRbacApproveP10Dag(role)) throw new PlatformKflowHttpError(403, `Role "${role}" cannot approve P-10 DAG checkpoints.`);
  if (!shouldSkipUnmockedTestFetch()) {
    throw new PlatformKflowHttpError(res.status, "Runtime unreachable — DAG execution was not committed. Start the Keelway runtime and retry.");
  }
  // Test environment only: simulated local wave execution, labeled simulated —
  // no ledger receipt is minted and no digests are fabricated.
  const byId = new Map(params.nodes.map((n) => [n.id, n]));
  const inDeg = new Map(params.nodes.map((n) => [n.id, n.depends_on.filter((d) => byId.has(d)).length]));
  const waves: string[][] = [], topo: string[] = [];
  let frontier = params.nodes.filter((n) => (inDeg.get(n.id) ?? 0) === 0).map((n) => n.id);
  while (frontier.length > 0) {
    waves.push(frontier);
    const next: string[] = [];
    for (const id of frontier) {
      topo.push(id);
      for (const cand of params.nodes) if (cand.depends_on.includes(id)) {
        const deg = (inDeg.get(cand.id) ?? 1) - 1;
        inDeg.set(cand.id, deg);
        if (deg === 0) next.push(cand.id);
      }
    }
    frontier = next;
  }
  if (topo.length !== params.nodes.length) throw new PlatformKflowHttpError(400, "Cycle detected in KFlow DAG.");
  const approvedSet = new Set(approved), waveByNode = new Map<string, number>();
  waves.forEach((w, idx) => w.forEach((id) => waveByNode.set(id, idx)));
  let heldNodeId: string | null = null;
  const execNodes: KflowExecutedNode[] = topo.map((id) => {
    const spec = byId.get(id)!;
    let nodeStatus = "completed";
    if (heldNodeId) nodeStatus = "queued";
    else if (spec.requires_p10 && !approvedSet.has(id)) { heldNodeId = id; nodeStatus = "awaiting_p10"; }
    return { ...spec, status: nodeStatus, wave: waveByNode.get(id) ?? 0, output_digest: null };
  });
  const status: KflowRunStatus = heldNodeId ? "awaiting_p10" : "completed";
  const run: KflowDagRunResult = {
    run_id: `kflow_sim_${computeLocalFingerprintHex(`${ws}:${params.workflowId}:${approved.join(",")}`).slice(0, 10)}`,
    workspace_id: ws, workflow_id: params.workflowId, status, held_node_id: heldNodeId,
    topological_order: topo, waves, tokens_used: null, token_budget: budget ?? null,
    nodes: execNodes, receipt_sha256: null,
    simulated: true,
  };
  localRunsStore.set(ws, [run, ...(localRunsStore.get(ws) ?? []).slice(0, 9)]);
  return run;
}

export async function fetchKflowRuns(workspaceId = "default", workflowId?: string, role?: RbacRoleId): Promise<KflowDagRunResult[]> {
  const res = await requestKflowJson("/v1/platform/automation/runs", { method: "GET" }, { workspace_id: workspaceId, workflow_id: workflowId }, role);
  const rawList = isRecord(res.data) && Array.isArray(res.data.runs) ? res.data.runs : Array.isArray(res.data) ? res.data : null;
  if (res.ok && rawList) return rawList.filter(isRecord).map((r) => decodeDagRun(r, workspaceId, workflowId));
  if (!shouldSkipUnmockedTestFetch()) {
    throw new PlatformKflowHttpError(res.status || 503, "KFlow runs registry unreachable — no local run list is permitted outside the test environment. Start the Keelway runtime and retry.");
  }
  const local = localRunsStore.get(workspaceId) ?? [];
  return workflowId ? local.filter((r) => r.workflow_id === workflowId) : local;
}

function decodeCrdtState(raw: Record<string, unknown>, ws: string, fallbackPeer = "unreported"): KspacesCrdtState {
  const entries = (Array.isArray(raw.entries) ? raw.entries.filter(isRecord) : []).map((e): KspacesCrdtEntry => ({
    namespace: String(e.namespace ?? "unreported"), key: String(e.key ?? ""), value: e.value ?? null,
    lamport_ts: typeof e.lamport_ts === "number" ? e.lamport_ts : null, peer_id: String(e.peer_id ?? "unreported"), tombstone: Boolean(e.tombstone),
  }));
  const vcRaw = isRecord(raw.vector_clock) ? raw.vector_clock : {}, vector_clock: Record<string, number> = {};
  for (const [k, v] of Object.entries(vcRaw)) if (typeof v === "number") vector_clock[k] = v;
  return {
    workspace_id: String(raw.workspace_id ?? ws), peer_id: String(raw.peer_id ?? fallbackPeer),
    applied_count: typeof raw.applied_count === "number" ? raw.applied_count : null,
    active_keys_count: typeof raw.active_keys_count === "number" ? raw.active_keys_count : null,
    vector_clock, state_digest_sha256: typeof raw.state_digest_sha256 === "string" && raw.state_digest_sha256.length > 0 ? toSha(raw.state_digest_sha256) : null, entries,
  };
}

function buildLocalCrdtSnapshot(ws: string, peerId: string, appliedCount: number): KspacesCrdtState {
  const bucket = localCrdtStore.get(ws) ?? { clock: {}, entries: new Map<string, KspacesCrdtEntry>() };
  const entries = Array.from(bucket.entries.values()).sort((a, b) => `${a.namespace}:${a.key}`.localeCompare(`${b.namespace}:${b.key}`));
  const canonical = JSON.stringify([entries.map((e) => [e.namespace, e.key, e.value, e.lamport_ts, e.peer_id, e.tombstone]), bucket.clock]);
  return {
    workspace_id: ws, peer_id: peerId, applied_count: appliedCount, active_keys_count: entries.filter((e) => !e.tombstone).length,
    vector_clock: { ...bucket.clock }, state_digest_sha256: `fnv1a:${computeLocalFingerprintHex(canonical)}`, entries, simulated: true,
  };
}

export async function postSyncKspacesCrdt(params: {
  workspaceId?: string; peerId: string; operations: KspacesCrdtOperation[]; role?: RbacRoleId;
}): Promise<KspacesCrdtState> {
  const ws = params.workspaceId ?? "default", role = params.role, peer = params.peerId.trim();
  const ops = params.operations.map((o) => ({ op: o.op, ...(o.namespace ? { namespace: o.namespace } : {}), key: o.key, value: o.value ?? null, ...(o.lamport_ts !== undefined ? { lamport_ts: o.lamport_ts } : {}) }));
  const res = await requestKflowJson("/v1/platform/kspaces/sync", { method: "POST", body: JSON.stringify({ workspace_id: ws, ...(peer ? { peer_id: peer } : {}), operations: ops }) }, undefined, role);
  if (res.ok && isRecord(res.data)) return decodeCrdtState(res.data, ws);
  if (role !== undefined && !canRbacRunKflowOrCrdt(role)) throw new PlatformKflowHttpError(403, `Role "${role}" cannot mutate KSpaces CRDT state.`);
  if (!shouldSkipUnmockedTestFetch()) {
    throw new PlatformKflowHttpError(res.status, "Runtime unreachable — CRDT sync was not committed. Start the Keelway runtime and retry.");
  }
  let bucket = localCrdtStore.get(ws);
  if (!bucket) { bucket = { clock: {}, entries: new Map() }; localCrdtStore.set(ws, bucket); }
  let maxTs = Object.values(bucket.clock).reduce((m, v) => Math.max(m, v), 0);
  for (const op of ops) {
    maxTs = Math.max(maxTs + 1, op.lamport_ts ?? 0);
    bucket.clock[peer] = maxTs;
    const composite = `${op.namespace}:${op.key}`, cur = bucket.entries.get(composite);
    if (!cur || cur.lamport_ts == null || maxTs > cur.lamport_ts || (maxTs === cur.lamport_ts && peer >= cur.peer_id)) {
      bucket.entries.set(composite, { namespace: op.namespace ?? "unreported", key: op.key, value: op.op === "remove" ? null : op.value, lamport_ts: maxTs, peer_id: peer, tombstone: op.op === "remove" });
    }
  }
  return buildLocalCrdtSnapshot(ws, peer, ops.length);
}

export async function fetchKspacesState(workspaceId = "default", role?: RbacRoleId): Promise<KspacesCrdtState> {
  const res = await requestKflowJson("/v1/platform/kspaces/state", { method: "GET" }, { workspace_id: workspaceId }, role);
  if (res.ok && isRecord(res.data)) return decodeCrdtState(res.data, workspaceId);
  if (shouldSkipUnmockedTestFetch()) return buildLocalCrdtSnapshot(workspaceId, "peer-local-ide", 0);
  throw new PlatformKflowHttpError(res.status, "Runtime unreachable — KSpaces CRDT state could not be read.");
}

export async function fetchPlatformSbom(workspaceId = "default", role?: RbacRoleId): Promise<PlatformSbomSummary> {
  const res = await requestKflowJson("/v1/platform/security/sbom", { method: "GET" }, { workspace_id: workspaceId }, role);
  if (res.ok && isRecord(res.data)) {
    const d = res.data;
    const verified = d.verified === true;
    return {
      workspace_id: String(d.workspace_id ?? workspaceId), verified,
      verification_status: String(d.verification_status ?? (verified ? "VERIFIED" : "UNVERIFIED")),
      bom_format: typeof d.bom_format === "string" ? d.bom_format : null, spec_version: typeof d.spec_version === "string" ? d.spec_version : null,
      serial_number: typeof d.serial_number === "string" && d.serial_number.length > 0 ? d.serial_number : null,
      component_count: typeof d.component_count === "number" ? d.component_count : (Array.isArray(d.components) ? d.components.length : null),
      root_digest_sha256: typeof d.root_digest_sha256 === "string" && d.root_digest_sha256.length > 0 ? toSha(d.root_digest_sha256) : null,
      provenance_signature: typeof d.provenance_signature === "string" && d.provenance_signature.length > 0 ? d.provenance_signature : null,
    };
  }
  if (shouldSkipUnmockedTestFetch()) {
    // Test environment: honest negative attestation — nothing was verified.
    return {
      workspace_id: workspaceId, verified: false, verification_status: "UNVERIFIED", bom_format: null, spec_version: null,
      serial_number: null, component_count: null, root_digest_sha256: null, provenance_signature: null,
    };
  }
  throw new PlatformKflowHttpError(res.status, "SBOM service unreachable — provenance could not be verified. No attestation was made.");
}
