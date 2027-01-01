import { getStudioToken } from "@/lib/api";
import type {
  AutomationWorkflowItem, DocGuideItem, ExperienceMode, GeneratedProjectBlueprint, MarketplaceCategoryId,
  MarketplacePackageItem, PmIssueItem, PmIssuePriority, PmIssueStatus, ProductPrdItem, UserFeedbackItem,
} from "@/lib/platformData";

export type EnterpriseRetentionMode = "ephemeral_0d" | "standard_30d" | "regulated_365d" | "worm_7y";

export interface PlatformHydrationSnapshot {
  hydrated: boolean; packages: MarketplacePackageItem[]; installedPackageIds: string[];
  issues: PmIssueItem[]; prds: ProductPrdItem[]; workflows: AutomationWorkflowItem[];
  docs?: DocGuideItem[]; feedback?: UserFeedbackItem[];
  retentionMode?: EnterpriseRetentionMode;
}

export interface MarketplacePublishPayload {
  id: string; name: string; kind: MarketplaceCategoryId; version?: string; publisher?: string;
  publisher_tier?: "first_party" | "verified_third_party" | "enterprise_partner";
  pricing_model?: string; price_usd?: number; description: string;
  permissions: {
    read_paths: string[]; write_paths: string[];
    network: "none" | "scoped" | "full"; requires_p10_approval: boolean;
  };
}

export interface ClusterNodeItem {
  nodeId: string; runtime: "ollama_metal" | "vllm" | "ray_serve" | "unreported"; runtimeLabel: string;
  region?: "airgap_local" | "us" | "eu" | "africa"; gpuModel: string;
  totalVramGb?: number; freeVramGb?: number;
  status: "healthy" | "drained" | "unhealthy" | "unreported"; loadedModels: string[];
  seeded?: boolean;
}

export interface ModelCanaryItem {
  modelId: string; stage: "stable" | "canary" | "deprecated" | "retired" | "shadow" | "unreported"; trafficWeightPct?: number;
  seeded?: boolean;
}

export interface MarketplaceSettlementSummary {
  count: number | null; grossUsd: number | null; creatorPayoutUsd: number | null; platformFeeUsd: number | null;
  /** Split label derived from the ledger's publisher tiers — null when no records exist. */
  splitLabel: string | null;
  seeded?: boolean;
}

export interface ClusterAndSettlementSnapshot {
  nodes: ClusterNodeItem[]; canaries: ModelCanaryItem[]; settlement: MarketplaceSettlementSummary | null;
}

const INITIAL_FETCH_FN = typeof globalThis.fetch === "function" ? globalThis.fetch : undefined;
const VALID_CATEGORIES = new Set<MarketplaceCategoryId>([
  "ai_agent", "multi_agent_system", "agent_skill", "plugin_extension",
  "automation_template", "dev_tool", "industry_enterprise_solution",
]);
const VALID_RETENTION = new Set<EnterpriseRetentionMode>([
  "ephemeral_0d", "standard_30d", "regulated_365d", "worm_7y",
]);

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function shouldSkipUnmockedTestFetch(): boolean {
  if (import.meta.env.MODE !== "test") return false;
  if (typeof globalThis.fetch !== "function") return true;
  const hasMockProp = "mock" in (globalThis.fetch as unknown as Record<string, unknown>);
  return !hasMockProp && globalThis.fetch === INITIAL_FETCH_FN;
}

function buildPlatformUrl(path: string, query?: Record<string, string | undefined>): string {
  if (!path.startsWith("/v1/platform/") && !path.startsWith("/v1/cluster/")) {
    throw new Error(`Security violation: platformApi allows only /v1/platform/* or /v1/cluster/* paths, got ${path}`);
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

async function requestPlatformJson(
  path: string,
  init: RequestInit,
  query?: Record<string, string | undefined>,
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const url = buildPlatformUrl(path, query);
  if (shouldSkipUnmockedTestFetch()) return { ok: false, status: 0, data: null };
  try {
    const headers = new Headers(init.headers);
    if (!headers.has("Accept")) headers.set("Accept", "application/json");
    if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    const token = getStudioToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
      headers.set("X-Studio-Token", token);
      headers.set("X-Keelway-Token", token);
    }
    const res = await fetch(url, { ...init, credentials: "same-origin", headers });
    if (!res.ok) return { ok: false, status: res.status, data: null };
    return { ok: true, status: res.status, data: await res.json() };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

function decodeServerPackage(raw: unknown): MarketplacePackageItem | null {
  if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.name !== "string") return null;
  const rawKind = String(raw.category ?? raw.kind ?? "") as MarketplaceCategoryId;
  const category: MarketplaceCategoryId = VALID_CATEGORIES.has(rawKind) ? rawKind : "uncategorized";
  const tierRaw = String(raw.publisherTier ?? raw.publisher_tier ?? "");
  const publisherTier: MarketplacePackageItem["publisherTier"] =
    tierRaw === "first_party" || tierRaw === "enterprise_partner" || tierRaw === "verified_third_party" ? tierRaw : undefined;
  const priceUsd = typeof raw.price_usd === "number" ? raw.price_usd : null;
  const priceLabel = typeof raw.priceLabel === "string"
    ? raw.priceLabel
    : raw.pricing_model === "enterprise" ? "Enterprise" : priceUsd !== null ? (priceUsd <= 0 ? "Included" : `$${priceUsd} / mo`) : "price unreported";
  const revenueSplitLabel = typeof raw.revenueSplitLabel === "string"
    ? raw.revenueSplitLabel
    : typeof raw.revenue_split_label === "string" ? raw.revenue_split_label : "split unreported";
  const rawSha = typeof raw.manifestSha256 === "string" ? raw.manifestSha256 : String(raw.manifest_sha256 ?? "");
  return {
    id: raw.id,
    name: raw.name,
    category,
    publisher: typeof raw.publisher === "string" ? raw.publisher : "publisher unreported",
    publisherTier,
    revenueSplitLabel,
    priceLabel,
    summary: typeof raw.summary === "string" ? raw.summary : String(raw.description ?? ""),
    manifestSha256: rawSha,
    securityVerified: raw.securityVerified === true || raw.security_verified === true,
  };
}

function decodeServerIssue(raw: unknown): PmIssueItem | null {
  if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.title !== "string") return null;
  const st = String(raw.status ?? "");
  const status: PmIssueStatus | undefined = st === "backlog" || st === "in_progress" || st === "in_review" || st === "done" || st === "todo" ? st : undefined;
  const pr = String(raw.priority ?? "");
  const priority: PmIssuePriority | undefined = pr === "urgent" || pr === "high" || pr === "low" || pr === "medium" ? pr : undefined;
  return {
    id: raw.id, title: raw.title, status, priority,
    description: typeof raw.description === "string" ? raw.description : undefined,
    sprint: typeof raw.sprint === "string" ? raw.sprint : typeof raw.sprint_id === "string" ? raw.sprint_id : undefined,
    milestone: typeof raw.milestone === "string" ? raw.milestone : undefined,
    dependencies: Array.isArray(raw.dependencies) ? raw.dependencies.filter((d): d is string => typeof d === "string") : [],
    assignedAgentId: typeof raw.assignedAgentId === "string" ? raw.assignedAgentId : typeof raw.assignee_agent === "string" ? raw.assignee_agent : undefined,
    linkedPrdId: typeof raw.linkedPrdId === "string" ? raw.linkedPrdId : typeof raw.prd_id === "string" ? raw.prd_id : undefined,
    seeded: raw.seeded === true || undefined,
  };
}

function decodeServerPrd(raw: unknown): ProductPrdItem | null {
  if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.title !== "string") return null;
  const rawCriteria = Array.isArray(raw.acceptanceCriteria) ? raw.acceptanceCriteria : Array.isArray(raw.acceptance_criteria) ? raw.acceptance_criteria : [];
  const criteriaMet = isRecord(raw.criteria_met) ? raw.criteria_met : isRecord(raw.criteriaMet) ? raw.criteriaMet : {};
  return {
    id: raw.id,
    title: raw.title,
    problemStatement: typeof raw.problemStatement === "string" ? raw.problemStatement : String(raw.summary ?? ""),
    riceScore: typeof raw.riceScore === "number" ? raw.riceScore : undefined,
    releaseStage: raw.status === "approved" ? "in_delivery" : raw.status === "beta" || raw.status === "ga" || raw.status === "discovery" || raw.status === "in_delivery" ? raw.status : "unreported",
    linkedIssueIds: Array.isArray(raw.linkedIssueIds) ? raw.linkedIssueIds.filter((i): i is string => typeof i === "string") : [],
    acceptanceCriteria: rawCriteria.map((ac, i) =>
      isRecord(ac) && typeof ac.text === "string"
        ? { id: String(ac.id ?? `unreported-${i}`), text: ac.text, met: Boolean(ac.met ?? criteriaMet[String(i)]) }
        : { id: `unreported-${i}`, text: String(ac), met: Boolean(criteriaMet[String(i)]) },
    ),
    seeded: raw.seeded === true || undefined,
  };
}

function decodeServerWorkflow(raw: unknown): AutomationWorkflowItem | null {
  if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.name !== "string") return null;
  const trig = String(raw.triggerSpec ?? raw.trigger ?? "");
  const triggerKind: AutomationWorkflowItem["triggerKind"] =
    trig.includes("cron") || trig.includes("*") ? "cron" : trig.includes("webhook") ? "webhook" : trig.includes("manual") ? "manual" : trig ? "event" : "unreported";
  return {
    id: raw.id,
    name: raw.name,
    triggerKind,
    triggerSpec: trig,
    lastRunStatus: raw.status === "failed" || raw.status === "passed" || raw.status === "running" || raw.status === "ready" ? raw.status : "unreported",
    tokenBudget: typeof raw.tokenBudget === "number" ? raw.tokenBudget : typeof raw.token_budget === "number" ? raw.token_budget : undefined,
    nodes: (Array.isArray(raw.nodes) ? raw.nodes : []).filter(isRecord).map((n, i) => ({
      id: String(n.id ?? `unreported-${i}`),
      label: String(n.label ?? "unreported"),
      agentId: String(n.agentId ?? n.agent ?? "unreported"),
      dependsOn: Array.isArray(n.dependsOn) ? n.dependsOn.filter((d): d is string => typeof d === "string") : [],
      status: n.status === "failed" || n.status === "passed" || n.status === "running" || n.status === "ready" ? n.status : "unreported",
      requiresP10: typeof n.requiresP10 === "boolean" ? n.requiresP10 : typeof n.requires_p10 === "boolean" ? n.requires_p10 : undefined,
      lastOutput: typeof n.lastOutput === "string" ? n.lastOutput : typeof n.last_output === "string" ? n.last_output : undefined,
    })),
    seeded: raw.seeded === true || undefined,
  };
}

export function decodeNoCodeBlueprint(
  data: unknown, fallbackIdea: string, templateLabel: string,
): GeneratedProjectBlueprint | null {
  if (!isRecord(data)) return null;
  const prd = decodeServerPrd(data.prd);
  const workflow = decodeServerWorkflow(data.workflow);
  if (!prd || !workflow) return null;
  const issues = (Array.isArray(data.sprint_issues) ? data.sprint_issues : [])
    .map(decodeServerIssue)
    .filter((i): i is PmIssueItem => i !== null);
  const teamRun = isRecord(data.team_run) ? data.team_run : null;
  return {
    idea: typeof data.idea === "string" && data.idea.trim() ? data.idea : fallbackIdea,
    templateLabel,
    prd: { ...prd, acceptanceCriteria: prd.acceptanceCriteria.map((c) => ({ ...c, met: false })) },
    issues,
    workflow,
    assignedTeamId: typeof teamRun?.team_id === "string" ? teamRun.team_id : "",
    assignedTeamName: typeof teamRun?.team_name === "string" ? teamRun.team_name : "team unassigned",
    teamRunStatus: typeof teamRun?.status === "string" ? teamRun.status : undefined,
    generatedAt: typeof data.generatedAt === "string" ? data.generatedAt : typeof data.generated_at === "string" ? data.generated_at : "unreported",
  };
}

async function safeGetJson(path: string, query?: Record<string, string | undefined>): Promise<unknown> {
  const res = await requestPlatformJson(path, { method: "GET" }, query);
  return res.ok ? res.data : null;
}

function decodeServerDoc(raw: unknown): DocGuideItem | null {
  if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.title !== "string") return null;
  const kindRaw = String(raw.quadrant ?? raw.diataxis_kind ?? "").toLowerCase();
  const quadrant: DocGuideItem["quadrant"] =
    kindRaw === "tutorial" ? "Tutorial" : kindRaw === "how-to" || kindRaw === "how_to" ? "How-To"
      : kindRaw === "explanation" ? "Explanation" : kindRaw === "reference" ? "Reference" : "unreported";
  const audRaw = String(raw.audience ?? "");
  return {
    id: raw.id, quadrant, title: raw.title,
    summary: typeof raw.summary === "string" ? raw.summary : "",
    audience: audRaw === "builder" || audRaw === "non_coder" ? audRaw : audRaw === "all" ? "all" : "unreported",
    body: typeof raw.body === "string" ? raw.body : undefined,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : typeof raw.updated_at === "string" ? raw.updated_at : undefined,
    linkedPrdId: typeof raw.linkedPrdId === "string" ? raw.linkedPrdId : typeof raw.linked_prd_id === "string" ? raw.linked_prd_id : undefined,
    seeded: raw.seeded === true || undefined,
  };
}

function decodeServerFeedback(raw: unknown): UserFeedbackItem | null {
  if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.quote !== "string") return null;
  return {
    id: raw.id,
    persona: typeof raw.persona === "string" ? raw.persona : undefined,
    quote: raw.quote,
    impactScore: Number.isFinite(raw.impactScore) ? Number(raw.impactScore) : Number.isFinite(raw.impact_score) ? Number(raw.impact_score) : undefined,
    linkedPrdId: typeof raw.linkedPrdId === "string" ? raw.linkedPrdId : typeof raw.linked_prd_id === "string" ? raw.linked_prd_id : undefined,
    seeded: raw.seeded === true || undefined,
  };
}

export async function fetchPlatformHydration(workspaceId = "default"): Promise<PlatformHydrationSnapshot> {
  const q = { workspace_id: workspaceId };
  const [overviewRes, mpRes, issuesRes, prdsRes, wfRes, docsData, fbData] = await Promise.all([
    requestPlatformJson("/v1/platform/overview", { method: "GET" }, q),
    requestPlatformJson("/v1/platform/marketplace/packages", { method: "GET" }, q),
    requestPlatformJson("/v1/platform/pm/issues", { method: "GET" }, q),
    requestPlatformJson("/v1/platform/product/prds", { method: "GET" }, q),
    requestPlatformJson("/v1/platform/automation/workflows", { method: "GET" }, q),
    safeGetJson("/v1/platform/docs", q),
    safeGetJson("/v1/platform/product/feedback", q),
  ]);
  if (!(overviewRes.ok || mpRes.ok || issuesRes.ok || prdsRes.ok || wfRes.ok)) {
    return { hydrated: false, packages: [], installedPackageIds: [], issues: [], prds: [], workflows: [], docs: [], feedback: [] };
  }
  const ov = isRecord(overviewRes.data) ? overviewRes.data : {};
  const mp = isRecord(mpRes.data) ? mpRes.data : {};
  const rawInstalled = [
    ...(Array.isArray(mp.installed) ? mp.installed : []),
    ...(Array.isArray(ov.installed_packages) ? ov.installed_packages : []),
  ];
  const installedPackageIds = Array.from(
    new Set(
      rawInstalled
        .map((it) => (typeof it === "string" ? it : isRecord(it) ? String(it.package_id ?? it.id ?? "") : ""))
        .filter(Boolean),
    ),
  );
  const rawIssues = isRecord(issuesRes.data) && Array.isArray(issuesRes.data.issues) ? issuesRes.data.issues : Array.isArray(ov.issues) ? ov.issues : [];
  const rawPrds = isRecord(prdsRes.data) && Array.isArray(prdsRes.data.prds) ? prdsRes.data.prds : Array.isArray(ov.prds) ? ov.prds : [];
  const rawWfs = isRecord(wfRes.data) && Array.isArray(wfRes.data.workflows) ? wfRes.data.workflows : Array.isArray(ov.workflows) ? ov.workflows : [];
  const rawDocs = isRecord(docsData) && Array.isArray(docsData.docs) ? docsData.docs : Array.isArray(docsData) ? docsData : Array.isArray(ov.docs) ? ov.docs : [];
  const rawFb = isRecord(fbData) && Array.isArray(fbData.feedback) ? fbData.feedback : Array.isArray(fbData) ? fbData : [];
  const ent = isRecord(ov.enterprise) ? ov.enterprise : {};
  const retCandidate = String(ov.retention_mode ?? ent.retention_mode ?? "") as EnterpriseRetentionMode;
  return {
    hydrated: true,
    packages: (Array.isArray(mp.packages) ? mp.packages : []).map(decodeServerPackage).filter((p): p is MarketplacePackageItem => p !== null),
    installedPackageIds,
    issues: rawIssues.map(decodeServerIssue).filter((i): i is PmIssueItem => i !== null),
    prds: rawPrds.map(decodeServerPrd).filter((p): p is ProductPrdItem => p !== null),
    workflows: rawWfs.map(decodeServerWorkflow).filter((w): w is AutomationWorkflowItem => w !== null),
    docs: rawDocs.map(decodeServerDoc).filter((d): d is DocGuideItem => d !== null),
    feedback: rawFb.map(decodeServerFeedback).filter((f): f is UserFeedbackItem => f !== null),
    retentionMode: VALID_RETENTION.has(retCandidate) ? retCandidate : undefined,
  };
}

export async function postPlatformIssue(payload: {
  title: string; priority: PmIssuePriority; assignedAgentId?: string;
  workspaceId?: string; status?: PmIssueStatus; prdId?: string; sprintId?: string;
}): Promise<{ ok: boolean; data: unknown }> {
  const res = await requestPlatformJson("/v1/platform/pm/issues", {
    method: "POST",
    body: JSON.stringify({
      title: payload.title,
      ...(payload.workspaceId ? { workspace_id: payload.workspaceId } : {}),
      priority: payload.priority,
      ...(payload.status ? { status: payload.status } : {}),
      ...(payload.assignedAgentId ? { assignee_agent: payload.assignedAgentId } : {}),
      ...(payload.prdId ? { prd_id: payload.prdId } : {}),
      ...(payload.sprintId ? { sprint_id: payload.sprintId } : {}),
    }),
  });
  return { ok: res.ok, data: res.data };
}

export async function postMarketplaceInstall(packageId: string, workspaceId = "default"): Promise<{ ok: boolean; status: number }> {
  const res = await requestPlatformJson("/v1/platform/marketplace/install", {
    method: "POST", body: JSON.stringify({ package_id: packageId, workspace_id: workspaceId }),
  });
  return { ok: res.ok, status: res.status };
}

export async function postMarketplaceUninstall(packageId: string, workspaceId = "default"): Promise<{ ok: boolean; status: number }> {
  const res = await requestPlatformJson("/v1/platform/marketplace/uninstall", {
    method: "POST", body: JSON.stringify({ package_id: packageId, workspace_id: workspaceId }),
  });
  return { ok: res.ok, status: res.status };
}

export async function postMarketplacePublish(payload: MarketplacePublishPayload): Promise<{ ok: boolean; status: number; data: unknown }> {
  const res = await requestPlatformJson("/v1/platform/marketplace/publish", {
    method: "POST", body: JSON.stringify(payload),
  });
  return { ok: res.ok, status: res.status, data: res.data };
}

export async function postTeamDispatch(
  teamId: string, goal: string, sensitiveMutation = true, workspaceId = "default",
): Promise<{ ok: boolean; data: unknown }> {
  const res = await requestPlatformJson("/v1/platform/agents/teams/dispatch", {
    method: "POST",
    body: JSON.stringify({ team_id: teamId, objective: goal, workspace_id: workspaceId, sensitive_mutation: sensitiveMutation }),
  });
  return { ok: res.ok, data: res.data };
}

export async function postNoCodeBlueprint(
  idea: string, experienceMode: ExperienceMode, targetStack = "fastapi_react_sqlite", workspaceId = "default",
): Promise<{ ok: boolean; data: unknown }> {
  const res = await requestPlatformJson("/v1/platform/nocode/blueprint", {
    method: "POST",
    body: JSON.stringify({ idea, workspace_id: workspaceId, experience_mode: experienceMode, target_stack: targetStack }),
  });
  return { ok: res.ok, data: res.data };
}

function decodeClusterNode(raw: unknown): ClusterNodeItem | null {
  if (!isRecord(raw) || typeof (raw.node_id ?? raw.nodeId) !== "string") return null;
  const runtime: ClusterNodeItem["runtime"] =
    raw.runtime === "ollama_metal" || raw.runtime === "vllm" || raw.runtime === "ray_serve" ? raw.runtime : "unreported";
  const runtimeLabel = runtime === "ollama_metal" ? "Apple Metal" : runtime === "ray_serve" ? "Ray Serve" : runtime === "vllm" ? "vLLM" : "Runtime unreported";
  const regRaw = typeof raw.region === "string" ? raw.region : "";
  const region: ClusterNodeItem["region"] =
    regRaw === "airgap_local" || regRaw === "eu" || regRaw === "africa" || regRaw === "us" ? regRaw : undefined;
  const totalVramGb = typeof raw.total_vram_gb === "number" ? raw.total_vram_gb : typeof raw.totalVramGb === "number" ? raw.totalVramGb : undefined;
  const freeVramGb = typeof raw.free_vram_gb === "number" ? raw.free_vram_gb : typeof raw.freeVramGb === "number" ? raw.freeVramGb : undefined;
  const stRaw = String(raw.status ?? "");
  return {
    nodeId: String(raw.node_id ?? raw.nodeId), runtime, runtimeLabel, region,
    gpuModel: String(raw.gpu_model ?? raw.gpuModel ?? "unreported"), totalVramGb, freeVramGb,
    status: stRaw === "drained" || stRaw === "unhealthy" || stRaw === "healthy" ? stRaw : "unreported",
    loadedModels: Array.isArray(raw.loaded_models ?? raw.loadedModels) ? ((raw.loaded_models ?? raw.loadedModels) as unknown[]).map(String) : [],
  };
}

export async function fetchClusterAndSettlementSnapshot(): Promise<ClusterAndSettlementSnapshot | null> {
  const [nodesRes, lcRes, setRes] = await Promise.all([
    requestPlatformJson("/v1/cluster/nodes", { method: "GET" }),
    requestPlatformJson("/v1/cluster/lifecycle", { method: "GET" }),
    requestPlatformJson("/v1/platform/marketplace/settlements", { method: "GET" }),
  ]);
  if (!(nodesRes.ok || lcRes.ok || setRes.ok)) return null;
  const rawNodes = Array.isArray(nodesRes.data) ? nodesRes.data : isRecord(nodesRes.data) && Array.isArray(nodesRes.data.nodes) ? nodesRes.data.nodes : [];
  const lcObj = isRecord(lcRes.data) ? lcRes.data : {};
  const rawLc = Array.isArray(lcRes.data) ? lcRes.data : Array.isArray(lcObj.entries) ? lcObj.entries : Array.isArray(lcObj.models) ? lcObj.models : Array.isArray(lcObj.canaries) ? lcObj.canaries : [];
  const canaries: ModelCanaryItem[] = rawLc.filter(isRecord).flatMap((m) => {
    const weightRaw = m.traffic_weight_pct ?? m.trafficWeightPct ?? m.canary_weight_pct ?? m.weight_pct;
    const weight = Number(weightRaw);
    const modelId = String(m.model_id ?? m.modelId ?? m.id ?? "");
    if (!modelId) return [];
    return [{
      modelId,
      stage: m.stage === "stable" || m.stage === "canary" || m.stage === "deprecated" || m.stage === "retired" || m.stage === "shadow" ? m.stage : "unreported",
      trafficWeightPct: weightRaw === undefined || weightRaw === null || !Number.isFinite(weight) ? undefined : weight,
    }];
  });
  const stRoot = isRecord(setRes.data) ? setRes.data : {};
  const stTotals = isRecord(stRoot.totals) ? stRoot.totals : stRoot;
  const hasSettlement = isRecord(stRoot.totals) || typeof stTotals.gross_usd === "number" || typeof stTotals.grossUsd === "number";
  const rawSettlements = Array.isArray(stRoot.settlements) ? stRoot.settlements : [];
  const SETTLEMENT_TIER_LABELS: Record<string, string> = {
    verified_third_party: "85% Creator / 15% Platform",
    enterprise_partner: "80% Partner / 20% Platform",
    first_party: "100% First-Party",
  };
  const labels = new Set(
    rawSettlements
      .map((r) => {
        if (!isRecord(r)) return null;
        if (typeof r.split_label === "string") return r.split_label;
        const tier = typeof r.publisher_tier === "string" ? r.publisher_tier : null;
        return tier ? (SETTLEMENT_TIER_LABELS[tier] ?? tier) : null;
      })
      .filter((l): l is string => l !== null),
  );
  const splitLabel =
    labels.size === 0 ? null : labels.size === 1 ? [...labels][0]! : "Mixed splits — see ledger";
  return {
    nodes: rawNodes.map(decodeClusterNode).filter((n): n is ClusterNodeItem => n !== null),
    canaries,
    settlement: hasSettlement ? {
      count: typeof stTotals.count === "number" ? stTotals.count : null,
      grossUsd: typeof stTotals.gross_usd === "number" ? stTotals.gross_usd
        : typeof stTotals.grossUsd === "number" ? stTotals.grossUsd : null,
      creatorPayoutUsd: typeof stTotals.creator_payout_usd === "number" ? stTotals.creator_payout_usd
        : typeof stTotals.creatorPayoutUsd === "number" ? stTotals.creatorPayoutUsd : null,
      platformFeeUsd: typeof stTotals.platform_fee_usd === "number" ? stTotals.platform_fee_usd
        : typeof stTotals.platformFeeUsd === "number" ? stTotals.platformFeeUsd : null,
      splitLabel,
    } : null,
  };
}

export async function postClusterNodeAction(nodeId: string, action: "drain" | "restore"): Promise<{ ok: boolean; data: unknown }> {
  const res = await requestPlatformJson(`/v1/cluster/nodes/${encodeURIComponent(nodeId)}/${action}`, {
    method: "POST", body: JSON.stringify({ node_id: nodeId, action }),
  });
  return { ok: res.ok, data: res.data };
}

async function safeMutateRecord(path: string, method: "POST" | "PUT" | "PATCH", body: unknown): Promise<Record<string, unknown> | null> {
  const res = await requestPlatformJson(path, { method, body: JSON.stringify(body) });
  if (!res.ok) return null;
  return isRecord(res.data) ? res.data : { ok: true };
}

export interface PlatformDocPayload {
  title: string; diataxis_kind: string; summary: string; body: string; linked_prd_id?: string; workspace_id?: string;
}

export async function postPlatformDoc(payload: PlatformDocPayload): Promise<Record<string, unknown> | null> {
  return safeMutateRecord("/v1/platform/docs", "POST", { workspace_id: "default", ...payload });
}

export async function putPlatformDoc(docId: string, payload: PlatformDocPayload): Promise<Record<string, unknown> | null> {
  return safeMutateRecord(`/v1/platform/docs/${encodeURIComponent(docId)}`, "PUT", { workspace_id: "default", ...payload });
}

export async function postPlatformPrd(payload: {
  title: string; summary: string; acceptance_criteria: string[]; workspace_id?: string;
}): Promise<Record<string, unknown> | null> {
  return safeMutateRecord("/v1/platform/product/prds", "POST", { workspace_id: "default", ...payload });
}

export async function patchPlatformPrdCriterion(
  prdId: string, criterionIndex: number, met: boolean,
): Promise<Record<string, unknown> | null> {
  return safeMutateRecord(`/v1/platform/product/prds/${encodeURIComponent(prdId)}`, "PATCH", {
    workspace_id: "default", criterion_index: criterionIndex, met,
  });
}

export async function patchPlatformIssue(issueId: string, patch: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  return safeMutateRecord(`/v1/platform/pm/issues/${encodeURIComponent(issueId)}`, "PATCH", { workspace_id: "default", ...patch });
}

export async function postProductFeedback(payload: {
  persona?: string; quote: string; impact_score?: number; linked_prd_id?: string; workspace_id?: string;
}): Promise<Record<string, unknown> | null> {
  return safeMutateRecord("/v1/platform/product/feedback", "POST", { workspace_id: "default", ...payload });
}

export async function postPlatformWorkflow(payload: {
  name: string; trigger: string; nodes?: Array<Record<string, unknown>>; workspace_id?: string;
}): Promise<Record<string, unknown> | null> {
  return safeMutateRecord("/v1/platform/automation/workflows", "POST", { workspace_id: "default", ...payload });
}

export async function postMarketplacePurchase(packageId: string, buyerTenantId = "default"): Promise<Record<string, unknown> | null> {
  return safeMutateRecord("/v1/platform/marketplace/purchase", "POST", {
    package_id: packageId, buyer_tenant_id: buyerTenantId, workspace_id: "default",
  });
}

export async function postSecurityScan(payload: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  return safeMutateRecord("/v1/platform/security/scan", "POST", { workspace_id: "default", ...payload });
}

export async function postEnterpriseComplianceCheck(payload: {
  tenant_id: string; framework: string;
}): Promise<Record<string, unknown> | null> {
  return safeMutateRecord("/v1/platform/enterprise/compliance-check", "POST", payload);
}

export async function postClusterSchedule(payload: {
  model_id: string; required_vram_gb: number; region?: string; privacy_tier?: string;
}): Promise<Record<string, unknown> | null> {
  const rawPrivacy = payload.privacy_tier ?? (payload.region === "airgap_local" ? "air_gap" : undefined);
  return safeMutateRecord("/v1/cluster/schedule", "POST", {
    model_id: payload.model_id,
    required_vram_gb: payload.required_vram_gb,
    ...(payload.region ? { region_residency: payload.region } : {}),
    ...(rawPrivacy ? { privacy_level: rawPrivacy === "airgap_local" ? "air_gap" : rawPrivacy } : {}),
  });
}

export async function postModelLifecycleAction(
  action: "promote" | "rollback",
  payload: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  return safeMutateRecord(`/v1/cluster/lifecycle/${action}`, "POST", payload);
}
