import { getStudioToken } from "@/lib/api";
import { asNumber, asString, isRecord } from "@/lib/apiDecoders";

/* ==========================================================================
   Agent Builder — /v1/agent/builder/* (AgentSpec v1 compiler path)
   ========================================================================== */

export interface AgentBuilderTemplate {
  id: string;
  name: string;
  description: string;
  tools: string[];
  autonomy: string;
  maxBudgetUsd: number | null;
}

export interface AgentSpecInput {
  name: string;
  description: string;
  instructions: string;
  author: string;
  tools: string[];
  routing: "local_first" | "local_only" | "cloud_only";
  autonomy: "confirm_all" | "confirm_mutation" | "autonomous";
  maxUsdPerRun?: number;
  maxSteps?: number;
  testCommand?: string;
  maxLatencyMs: number;
  deploymentTarget: "local" | "worktree" | "container";
}

export type AgentSpecJson = Record<string, unknown>;

export interface AgentScaffoldOutcome {
  registered: boolean;
  /** True when the backend was unreachable — the draft exists locally only. */
  offline: boolean;
  targetDir?: string;
  manifestDigest?: string;
  testsPassed?: boolean;
  error?: string;
}

const BUILTIN_AGENT_TEMPLATES: ReadonlyArray<AgentBuilderTemplate> = [
  { id: "test-fixer", name: "Test Fixer", description: "Finds the root cause of failing tests and proposes minimal code fixes.", tools: ["read_file", "edit_file", "run_command", "search_codebase", "list_dir"], autonomy: "confirm_mutation", maxBudgetUsd: 0.5 },
  { id: "code-reviewer", name: "Code Reviewer", description: "Inspects git diffs and code files for security risks, bugs, and performance regressions.", tools: ["read_file", "list_dir", "search_codebase"], autonomy: "confirm_mutation", maxBudgetUsd: 0.25 },
  { id: "security-auditor", name: "Security Auditor", description: "Audits repository for hardcoded secrets, unsafe deserialization, and path traversals.", tools: ["read_file", "list_dir", "search_codebase"], autonomy: "confirm_mutation", maxBudgetUsd: 0.3 },
  { id: "feature-scaffolder", name: "Feature Scaffolder", description: "Scaffolds new domain models, handlers, and unit tests according to user specification.", tools: ["read_file", "write_file", "edit_file", "run_command", "list_dir"], autonomy: "confirm_mutation", maxBudgetUsd: 0.75 },
  { id: "doc-writer", name: "Doc Writer", description: "Inspects AST diffs and code symbols, then synchronizes READMEs, OpenAPI specs, and docs.", tools: ["read_file", "write_file", "edit_file", "list_dir", "search_codebase"], autonomy: "confirm_mutation", maxBudgetUsd: 0.25 },
];

const INITIAL_FETCH_FN = typeof globalThis.fetch === "function" ? globalThis.fetch : undefined;

function shouldUseOfflineFallback(): boolean {
  if (import.meta.env.MODE !== "test") return false;
  if (typeof globalThis.fetch !== "function") return true;
  return !("mock" in (globalThis.fetch as unknown as Record<string, unknown>)) && globalThis.fetch === INITIAL_FETCH_FN;
}

function builderHeaders(hasBody: boolean): Headers {
  const headers = new Headers({ Accept: "application/json" });
  if (hasBody) headers.set("Content-Type", "application/json");
  const token = getStudioToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("X-Studio-Token", token);
    headers.set("X-Keelway-Token", token);
  }
  return headers;
}

export function slugifyAgentName(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").replace(/^(\d)/, "a$1").slice(0, 63);
}

export function buildAgentSpec(input: AgentSpecInput): AgentSpecJson {
  return {
    schema: "keelway.spec/v1",
    name: slugifyAgentName(input.name),
    version: "0.1.0",
    author: input.author,
    description: input.description,
    instructions: input.instructions,
    inputs: [],
    outputs: [],
    model: {
      routing: input.routing,
      preferred_provider: input.routing === "cloud_only" ? undefined : "local",
    },
    tools: input.tools,
    permissions: {
      autonomy: input.autonomy,
      read_paths: ["**"],
      write_paths: input.autonomy === "autonomous" || input.autonomy === "confirm_mutation" ? ["**"] : [],
      commands: [],
      network: "none",
      network_allow: [],
    },
    budget: {
      ...(input.maxUsdPerRun != null ? { max_usd_per_run: input.maxUsdPerRun } : {}),
      ...(input.maxSteps != null ? { max_steps: input.maxSteps } : {}),
    },
    state_contract: {
      initial_state: "CREATED",
      terminal_states: ["COMPLETED", "FAILED", "CANCELLED"],
      allowed_states: ["CREATED", "CONTEXT_LOADING", "PLANNING", "PLAN_READY", "AWAITING_APPROVAL", "EXECUTING", "VERIFYING", "COMPLETED", "PAUSED", "BLOCKED", "FAILED", "CANCELLED"],
    },
    evaluation: {
      ...(input.testCommand ? { test_command: input.testCommand } : {}),
      max_latency_ms: input.maxLatencyMs,
      ...(input.maxUsdPerRun != null ? { max_usd_budget: input.maxUsdPerRun } : {}),
      pass_condition: "exit_code == 0",
    },
    deployment_target: input.deploymentTarget,
  };
}

export async function fetchAgentBuilderTemplates(): Promise<AgentBuilderTemplate[]> {
  if (shouldUseOfflineFallback()) return [...BUILTIN_AGENT_TEMPLATES];
  try {
    const res = await fetch("/v1/agent/builder/templates", {
      credentials: "same-origin",
      headers: builderHeaders(false),
    });
    if (!res.ok) return [];
    const raw: unknown = await res.json();
    if (!isRecord(raw) || !Array.isArray(raw.templates)) return [];
    const templates = raw.templates.flatMap((t): AgentBuilderTemplate[] => {
      if (!isRecord(t)) return [];
      return [{
        id: asString(t.id),
        name: asString(t.name),
        description: asString(t.description),
        tools: Array.isArray(t.tools) ? t.tools.filter((x): x is string => typeof x === "string") : [],
        autonomy: asString(t.autonomy, "unreported"),
        maxBudgetUsd: typeof t.max_budget_usd === "number" ? t.max_budget_usd : null,
      }];
    }).filter((t) => t.id.length > 0);
    return templates;
  } catch {
    return [];
  }
}

export async function scaffoldAgentSpec(spec: AgentSpecJson): Promise<AgentScaffoldOutcome> {
  if (shouldUseOfflineFallback()) return { registered: false, offline: true };
  let res: Response;
  try {
    res = await fetch("/v1/agent/builder/scaffold", {
      method: "POST",
      credentials: "same-origin",
      headers: builderHeaders(true),
      body: JSON.stringify({ name: asString(spec.name), spec }),
    });
  } catch {
    return { registered: false, offline: true };
  }
  const raw: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = isRecord(raw) ? asString(raw.detail ?? raw.error ?? raw.message) : "";
    return { registered: false, offline: false, error: detail || `HTTP ${res.status}` };
  }
  if (!isRecord(raw) || asString(raw.status) !== "created" || !isRecord(raw.receipt)) {
    return { registered: false, offline: false, error: "Unexpected scaffold response shape" };
  }
  return {
    registered: true,
    offline: false,
    targetDir: asString(raw.target_dir),
    manifestDigest: asString(raw.receipt.manifest_digest),
    testsPassed: typeof raw.receipt.tests_passed === "boolean" ? raw.receipt.tests_passed : undefined,
  };
}
