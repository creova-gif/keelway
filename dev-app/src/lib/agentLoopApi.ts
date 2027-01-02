/**
 * Typed client for the Autonomous Agent Loop (`/v1/agent/*`).
 *
 * Backend contract (core/api/routes.py + core/orchestration/agent_loop.py):
 * every mutating call returns the full `agent_state` synchronously — the loop
 * is operator-stepped, not self-driving — so this client performs no polling.
 * State hydrates plan steps, recent tool events, and pending approvals.
 */
import { getStudioToken } from "@/lib/api";
import type {
  P10ApprovalKind,
  P10ApprovalProposal,
  SidebarTaskItem,
  StepReceiptItem,
  StepReceiptKind,
  TaskStatus,
} from "@/lib/types";

/* ============================== State shapes ============================= */

export interface AgentPlanStep {
  id: string;
  description: string;
  status: string;
  observation?: string | null;
}

export interface AgentLoopEvent {
  timestamp: number;
  event_type: string;
  data: Record<string, unknown>;
}

export interface AgentPendingApproval {
  task_id: string;
  tool_name: string;
  arguments: Record<string, unknown>;
  is_mutation: boolean;
  step_id?: string | null;
  requires_quorum?: boolean;
  quorum_id?: string;
  required_roles?: string[];
}

export interface AgentRunState {
  task_id: string;
  goal: string;
  status: string;
  policy: string;
  plan: AgentPlanStep[];
  pending_approval: AgentPendingApproval | null;
  events_count: number;
  recent_events: AgentLoopEvent[];
  /** Present on `/v1/agent/status/{id}` for sessions persisted across restarts. */
  persisted?: boolean;
  live?: boolean;
  ended?: boolean;
  resumable?: boolean;
  /** Model the loop is bound to — absent when the run never bound one. */
  model_id?: string | null;
  prompt_version?: string | null;
}

export interface AgentRunSummary {
  task_id: string;
  goal: string;
  status: string;
  policy?: string | null;
  steps_total: number;
  steps_done: number;
  pending_approval: AgentPendingApproval | null;
  live: boolean;
  ended: boolean;
  resumable: boolean;
  updated_at?: number | null;
}

export interface AgentRunResponse {
  task_id: string;
  goal: string;
  policy: string;
  state?: AgentRunState;
}

export interface AgentStepResponse {
  step_result: Record<string, unknown>;
  agent_state: AgentRunState;
}

export interface AgentApproveResponse {
  approval_result: Record<string, unknown>;
  rule?: Record<string, unknown> | null;
  agent_state?: AgentRunState;
  /** Committed audit-ledger seq for the decision row, when the runtime recorded one. */
  audit_seq?: number;
}

export interface AgentApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  detail?: string;
}

/* ============================== Request plumbing ========================= */

const INITIAL_FETCH_FN = typeof globalThis.fetch === "function" ? globalThis.fetch : undefined;
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function shouldSkipUnmockedTestFetch(): boolean {
  if (import.meta.env.MODE !== "test") return false;
  if (typeof globalThis.fetch !== "function") return true;
  return !("mock" in (globalThis.fetch as unknown as Record<string, unknown>)) && globalThis.fetch === INITIAL_FETCH_FN;
}

function buildUrl(path: string): string {
  if (!path.startsWith("/v1/agent")) {
    throw new Error(`Security violation: agentLoopApi allows strictly /v1/agent/* paths, got ${path}`);
  }
  // Auth travels via Authorization/X-Studio-Token headers (attachHeaders) and
  // the session cookie — never in the URL, so it cannot leak into history or logs.
  return path;
}

function attachHeaders(raw?: HeadersInit, hasBody = false): Headers {
  const headers = new Headers(raw);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (hasBody && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const token = getStudioToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("X-Studio-Token", token);
  }
  return headers;
}

async function requestAgentJson<T>(path: string, init: RequestInit): Promise<AgentApiResult<T>> {
  if (shouldSkipUnmockedTestFetch()) return { ok: false, status: 0, data: null };
  try {
    const res = await fetch(buildUrl(path), {
      ...init,
      credentials: "same-origin",
      headers: attachHeaders(init.headers, Boolean(init.body)),
    });
    const data = (await res.json().catch(() => null)) as T | null;
    const detail = isRecord(data) && typeof data.detail === "string" ? data.detail : undefined;
    return { ok: res.ok, status: res.status, data, detail };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

/* ============================== Endpoint calls =========================== */

export type AutonomyPolicyId = "confirm_all" | "confirm_mutation" | "autonomous";

/* Persisted-session snapshots (`/v1/agent/status`, `/v1/agent/resume`) can
   omit `plan`/`recent_events`; hydrate missing arrays so renderers never
   read undefined wire state. */
function normalizeRunState<S extends AgentRunState | null | undefined>(state: S): S {
  if (!state || (Array.isArray(state.plan) && Array.isArray(state.recent_events))) return state;
  return {
    ...state,
    plan: Array.isArray(state.plan) ? state.plan : [],
    recent_events: Array.isArray(state.recent_events) ? state.recent_events : [],
  };
}

export async function runAgentTask(input: {
  goal: string;
  policy?: AutonomyPolicyId;
  modelId?: string;
  promptVersion?: string;
}): Promise<AgentApiResult<AgentRunResponse>> {
  const body: Record<string, unknown> = { goal: input.goal };
  if (input.policy) body.policy = input.policy;
  if (input.modelId) body.model_id = input.modelId;
  if (input.promptVersion) body.prompt_version = input.promptVersion;
  const res = await requestAgentJson<AgentRunResponse>("/v1/agent/run", { method: "POST", body: JSON.stringify(body) });
  if (res.data) res.data.state = normalizeRunState(res.data.state);
  return res;
}

export async function getAgentStatus(taskId: string): Promise<AgentApiResult<AgentRunState>> {
  const res = await requestAgentJson<AgentRunState>(`/v1/agent/status/${encodeURIComponent(taskId)}`, { method: "GET" });
  res.data = normalizeRunState(res.data);
  return res;
}

export async function stepAgentTool(
  taskId: string,
  step: { toolName: string; arguments: Record<string, unknown>; stepId?: string },
): Promise<AgentApiResult<AgentStepResponse>> {
  const body: Record<string, unknown> = { tool_name: step.toolName, arguments: step.arguments };
  if (step.stepId) body.step_id = step.stepId;
  const res = await requestAgentJson<AgentStepResponse>(`/v1/agent/step/${encodeURIComponent(taskId)}`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (res.data) res.data.agent_state = normalizeRunState(res.data.agent_state);
  return res;
}

export async function approveAgentStep(
  taskId: string,
  decision: {
    approved: boolean;
    remember?: { scope?: string; model_id?: string; prompt_version?: string };
    /** Reviewer-edited tool arguments (edit-then-approve). Re-checked server-side. */
    arguments?: Record<string, unknown>;
    /** Human deny reason, recorded verbatim on the approval_denied event. */
    reason?: string;
  },
): Promise<AgentApiResult<AgentApproveResponse>> {
  const body: Record<string, unknown> = { approved: decision.approved };
  if (decision.remember) body.remember = decision.remember;
  if (decision.arguments) body.arguments = decision.arguments;
  if (decision.reason) body.reason = decision.reason;
  const res = await requestAgentJson<AgentApproveResponse>(`/v1/agent/approve/${encodeURIComponent(taskId)}`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (res.data) res.data.agent_state = normalizeRunState(res.data.agent_state);
  return res;
}

export async function cancelAgentTask(taskId: string): Promise<AgentApiResult<{ agent_state?: AgentRunState }>> {
  const res = await requestAgentJson<{ agent_state?: AgentRunState }>(`/v1/agent/cancel/${encodeURIComponent(taskId)}`, { method: "POST", body: "{}" });
  if (res.data) res.data.agent_state = normalizeRunState(res.data.agent_state);
  return res;
}

export async function listAgentRuns(): Promise<AgentApiResult<{ runs: AgentRunSummary[] }>> {
  return requestAgentJson<{ runs: AgentRunSummary[] }>("/v1/agent/runs", { method: "GET" });
}

export async function resumeAgentRun(
  taskId: string,
): Promise<AgentApiResult<{ task_id?: string; state?: AgentRunState; agent_state?: AgentRunState }>> {
  const res = await requestAgentJson<{ task_id?: string; state?: AgentRunState; agent_state?: AgentRunState }>(`/v1/agent/resume/${encodeURIComponent(taskId)}`, { method: "POST", body: "{}" });
  if (res.data) {
    res.data.state = normalizeRunState(res.data.state);
    res.data.agent_state = normalizeRunState(res.data.agent_state);
  }
  return res;
}

/* ============================== UI mappers =============================== */

const TOOL_RECEIPT_KIND: Record<string, StepReceiptKind> = {
  read_file: "read",
  list_dir: "read",
  search_codebase: "searched",
  edit_file: "edited",
  write_file: "edited",
  run_command: "command",
};

function receiptTarget(args: Record<string, unknown>): string {
  const target = args.path ?? args.command ?? args.query ?? args.pattern;
  return typeof target === "string" && target.trim() ? target.trim() : "unreported";
}

/** Maps one agent-loop event to a receipts row. Returns null for non-tool events. */
export function mapEventToReceipt(ev: AgentLoopEvent, index: number): StepReceiptItem | null {
  const tool = typeof ev.data.tool === "string" ? ev.data.tool : undefined;
  const args = isRecord(ev.data.arguments) ? ev.data.arguments : {};
  if (ev.event_type === "tool_call" && tool) {
    return {
      id: `live-ev-${index}`,
      kind: TOOL_RECEIPT_KIND[tool] ?? "unreported",
      title: `Called ${tool}`,
      target: receiptTarget(args),
      status: "running",
      timestamp: new Date(ev.timestamp * 1000).toISOString(),
    };
  }
  if (ev.event_type === "tool_success" && tool) {
    const dur = typeof ev.data.duration_ms === "number" ? ev.data.duration_ms : undefined;
    const result = isRecord(ev.data.result) ? ev.data.result : {};
    const exitCode = typeof result.exit_code === "number" ? result.exit_code : undefined;
    const stdout = typeof result.stdout === "string" ? result.stdout : undefined;
    return {
      id: `live-ev-${index}`,
      kind: TOOL_RECEIPT_KIND[tool] ?? "unreported",
      title: `${tool} succeeded`,
      target: receiptTarget(args),
      status: exitCode === undefined ? "unreported" : exitCode !== 0 ? "failed" : "passed",
      durationMs: dur,
      exitCode,
      output: stdout ? stdout.slice(0, 400) : undefined,
      timestamp: new Date(ev.timestamp * 1000).toISOString(),
    };
  }
  if (ev.event_type === "tool_error" && tool) {
    return {
      id: `live-ev-${index}`,
      kind: TOOL_RECEIPT_KIND[tool] ?? "unreported",
      title: `${tool} failed`,
      target: receiptTarget(args),
      status: "failed",
      detail: typeof ev.data.error === "string" ? ev.data.error.slice(0, 300) : undefined,
      timestamp: new Date(ev.timestamp * 1000).toISOString(),
    };
  }
  return null;
}

export function mapEventsToReceipts(events: AgentLoopEvent[]): StepReceiptItem[] {
  return events.map(mapEventToReceipt).filter((r): r is StepReceiptItem => r !== null).slice(-20);
}

const LIVE_TOOL_P10_KIND: Record<string, P10ApprovalKind> = {
  run_command: "command",
  edit_file: "file_edit",
  write_file: "file_edit",
};

/**
 * Maps a live pending_approval to the P-10 proposal shape so it flows through
 * the existing approval card UX (keyboard shortcuts, scoped-rule grants).
 */
export function pendingToProposal(
  pending: AgentPendingApproval,
  meta: { modelId?: string; promptVersion?: string },
): P10ApprovalProposal {
  const args = pending.arguments;
  const target = receiptTarget(args);
  const kind = LIVE_TOOL_P10_KIND[pending.tool_name] ?? "unreported";
  return {
    id: `live-${pending.task_id}-${pending.tool_name}`,
    taskId: pending.task_id,
    kind,
    title: `${pending.tool_name} requires approval`,
    summary: kind === "command"
      ? `Sandboxed command: ${String(args.command ?? "")}`
      : `Workspace file: ${target}`,
    whyReason: `Autonomy policy gates ${pending.is_mutation ? "mutating" : "this"} tool calls; a human must grant or deny.`,
    targetPath: typeof args.path === "string" ? args.path : undefined,
    command: typeof args.command === "string" ? args.command : undefined,
    previewStatus: "ready",
    modelId: meta.modelId ?? "unreported",
    modelVersion: undefined,
    promptVersion: meta.promptVersion ?? "unreported",
    createdAt: "unreported",
  };
}

/** Default per-tool step arguments, mirroring Studio's operator-driven stepping. */
export function defaultStepArgs(tool: string, goal: string): Record<string, unknown> {
  switch (tool) {
    case "list_dir": return { path: "." };
    case "search_codebase": return { query: goal };
    case "read_file": return { path: "README.md" };
    case "edit_file": return { path: "README.md", target: "", replacement: "" };
    case "write_file": return { path: "notes.md", content: "" };
    case "run_command": return { command: "pytest -q" };
    default: return {};
  }
}

export const STEPABLE_TOOLS = [
  "list_dir",
  "read_file",
  "search_codebase",
  "edit_file",
  "write_file",
  "run_command",
] as const;

/* ========================= Run list → sidebar ============================ */

function mapRunStatus(run: AgentRunSummary): TaskStatus {
  if (run.pending_approval) return "needs_approval";
  if (run.ended) {
    if (run.status === "failed") return "failed";
    // completed and cancelled are both terminal; the sidebar has no
    // "cancelled" state, so terminal non-failures read as done.
    return "done";
  }
  if (run.live) {
    return run.status === "running" || run.status === "planning" ? "running" : "queued";
  }
  // Persisted but not live: resumable paused work reads as queued, not running.
  return "queued";
}

function formatRunAge(updatedAt: number | null | undefined): string {
  if (typeof updatedAt !== "number" || !Number.isFinite(updatedAt)) return "";
  const secs = Math.max(0, Math.floor(Date.now() / 1000 - updatedAt));
  if (secs < 60) return "just now";
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)}h ago`;
  return `${Math.floor(secs / 86400)}d ago`;
}

/** Map a `/v1/agent/runs` summary to the sidebar task row shape. */
export function runSummaryToTaskItem(run: AgentRunSummary): SidebarTaskItem {
  const title = run.goal.trim() || run.task_id;
  return {
    id: run.task_id,
    title: title.length > 90 ? `${title.slice(0, 87)}…` : title,
    status: mapRunStatus(run),
    updatedAt: run.live ? "now" : formatRunAge(run.updated_at),
    pendingApprovalId: run.pending_approval ? run.task_id : undefined,
    agentLabel: "local agent",
    stepsDone: run.steps_done,
    stepsTotal: run.steps_total,
    runStatus: run.status,
    updatedAtTs: typeof run.updated_at === "number" ? run.updated_at : undefined,
    live: run.live,
    ended: run.ended,
    resumable: run.resumable,
  };
}
