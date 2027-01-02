import { getStudioToken } from "@/lib/api";
import type { RbacRoleId } from "@/lib/platformRuntimeApi";

export interface EconomicsByBucket {
  inferences: number | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  total_tokens: number | null;
  cost_usd: number | null;
  savings_usd: number | null;
  latency_p50_ms?: number | null;
  latency_p95_ms?: number | null;
}

export interface EconomicsByModel extends EconomicsByBucket {
  provider: string;
  model: string;
}

export interface ModelEconomicsReport {
  price_source_version: string;
  savings_baseline_model: string;
  total_inferences: number | null;
  local_inferences: number | null;
  cloud_inferences: number | null;
  local_inference_ratio: number | null;
  total_tokens: number | null;
  billed_cloud_expenditure_usd: number | null;
  quantified_local_savings_usd: number | null;
  net_economic_benefit_usd: number | null;
  sovereign_roi_percent: number | null;
  sovereign_efficiency_index: number | null;
  latency_percentiles: { p50_ms: number | null; p90_ms: number | null; p95_ms: number | null; p99_ms: number | null };
  by_provider: Record<string, EconomicsByBucket>;
  by_model: Record<string, EconomicsByModel>;
  projections: {
    run_rate_basis: string;
    projected_monthly_savings_usd: number | null;
    projected_annual_savings_usd: number | null;
  };
}

export interface ModelLedgerEntry {
  id: string;
  timestamp: string;
  provider: string;
  model: string;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  total_tokens: number | null;
  latency_ms: number | null;
  estimated_external_cost_usd: number | null;
  estimated_cloud_savings_usd: number | null;
  billing_label?: string;
  routing_reason?: string;
}

export interface ModelLedgerResponse {
  summary: Record<string, unknown> | null;
  entries: ModelLedgerEntry[];
}

function shouldSkipUnmockedTestFetch(): boolean {
  return typeof process !== "undefined" && process.env?.VITEST === "true";
}

async function requestModelsJson(path: string, role?: RbacRoleId) {
  if (shouldSkipUnmockedTestFetch()) return { ok: false, status: 0, data: null as unknown };
  const headers = new Headers({ Accept: "application/json" });
  if (role) headers.set("X-Keelway-Role", role);
  const token = getStudioToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("X-Studio-Token", token);
    headers.set("X-Keelway-Token", token);
  }
  try {
    const res = await fetch(path, { credentials: "same-origin", headers });
    return { ok: res.ok, status: res.status, data: (await res.json().catch(() => null)) as unknown };
  } catch {
    return { ok: false, status: 0, data: null as unknown };
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const asNum = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
// Unreported measurements decode to null, never a fabricated zero.
const asNumOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function decodeBucket(raw: unknown): EconomicsByBucket | null {
  if (!isRecord(raw)) return null;
  return {
    inferences: asNumOrNull(raw.inferences),
    prompt_tokens: asNumOrNull(raw.prompt_tokens),
    completion_tokens: asNumOrNull(raw.completion_tokens),
    total_tokens: asNumOrNull(raw.total_tokens),
    cost_usd: asNumOrNull(raw.cost_usd),
    savings_usd: asNumOrNull(raw.savings_usd),
    latency_p50_ms: typeof raw.latency_p50_ms === "number" ? raw.latency_p50_ms : null,
    latency_p95_ms: typeof raw.latency_p95_ms === "number" ? raw.latency_p95_ms : null,
  };
}

export async function fetchModelEconomics(role?: RbacRoleId): Promise<ModelEconomicsReport | null> {
  const res = await requestModelsJson("/v1/models/economics", role);
  const raw = res.data;
  if (!res.ok || !isRecord(raw)) return null;
  const byProvider: Record<string, EconomicsByBucket> = {};
  if (isRecord(raw.by_provider)) {
    for (const [k, v] of Object.entries(raw.by_provider)) {
      const b = decodeBucket(v);
      if (b) byProvider[k] = b;
    }
  }
  const byModel: Record<string, EconomicsByModel> = {};
  if (isRecord(raw.by_model)) {
    for (const [k, v] of Object.entries(raw.by_model)) {
      if (!isRecord(v)) continue;
      const b = decodeBucket(v);
      if (!b) continue;
      byModel[k] = { ...b, provider: String(v.provider ?? k.split("/")[0] ?? ""), model: String(v.model ?? k.split("/").slice(1).join("/") ?? k) };
    }
  }
  const lp = isRecord(raw.latency_percentiles) ? raw.latency_percentiles : {};
  const proj = isRecord(raw.projections) ? raw.projections : {};
  return {
    price_source_version: String(raw.price_source_version ?? ""),
    savings_baseline_model: String(raw.savings_baseline_model ?? ""),
    total_inferences: asNumOrNull(raw.total_inferences),
    local_inferences: asNumOrNull(raw.local_inferences),
    cloud_inferences: asNumOrNull(raw.cloud_inferences),
    local_inference_ratio: asNumOrNull(raw.local_inference_ratio),
    total_tokens: asNumOrNull(raw.total_tokens),
    billed_cloud_expenditure_usd: asNumOrNull(raw.billed_cloud_expenditure_usd),
    quantified_local_savings_usd: asNumOrNull(raw.quantified_local_savings_usd),
    net_economic_benefit_usd: asNumOrNull(raw.net_economic_benefit_usd),
    sovereign_roi_percent: asNumOrNull(raw.sovereign_roi_percent),
    sovereign_efficiency_index: asNumOrNull(raw.sovereign_efficiency_index),
    latency_percentiles: {
      p50_ms: asNumOrNull(lp.p50_ms), p90_ms: asNumOrNull(lp.p90_ms), p95_ms: asNumOrNull(lp.p95_ms), p99_ms: asNumOrNull(lp.p99_ms),
    },
    by_provider: byProvider,
    by_model: byModel,
    projections: {
      run_rate_basis: String(proj.run_rate_basis ?? ""),
      projected_monthly_savings_usd: asNumOrNull(proj.projected_monthly_savings_usd),
      projected_annual_savings_usd: asNumOrNull(proj.projected_annual_savings_usd),
    },
  };
}

export async function fetchModelLedger(limit = 50, role?: RbacRoleId): Promise<ModelLedgerResponse | null> {
  const res = await requestModelsJson(`/v1/models/ledger?limit=${limit}`, role);
  const raw = res.data;
  if (!res.ok || !isRecord(raw) || !Array.isArray(raw.entries)) return null;
  const entries: ModelLedgerEntry[] = raw.entries.filter(isRecord).map((e) => ({
    id: String(e.id ?? ""),
    timestamp: String(e.timestamp ?? ""),
    provider: String(e.provider ?? ""),
    model: String(e.model ?? ""),
    prompt_tokens: asNumOrNull(e.prompt_tokens),
    completion_tokens: asNumOrNull(e.completion_tokens),
    total_tokens: asNumOrNull(e.total_tokens),
    latency_ms: asNumOrNull(e.latency_ms),
    estimated_external_cost_usd: asNumOrNull(e.estimated_external_cost_usd),
    estimated_cloud_savings_usd: asNumOrNull(e.estimated_cloud_savings_usd),
    billing_label: typeof e.billing_label === "string" ? e.billing_label : undefined,
    routing_reason: typeof e.routing_reason === "string" ? e.routing_reason : undefined,
  }));
  return { summary: isRecord(raw.summary) ? raw.summary : null, entries };
}
