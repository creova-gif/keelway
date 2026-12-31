import { getStudioToken } from "@/lib/api";
import type { RbacRoleId } from "@/lib/platformRuntimeApi";

export interface FlowScheduleItem {
  schedule_id: string;
  flow_id: string;
  interval_seconds: number | null;
  created_at_epoch: number | null;
  seeded?: boolean;
  next_run_epoch: number | null;
  runs_completed: number | null;
  last_run_epoch: number | null;
  last_status: string | null;
  last_error: string | null;
  enabled: boolean | null;
}

export interface KflowDagItem {
  id: string;
  name?: string;
  [key: string]: unknown;
}

function shouldSkipUnmockedTestFetch(): boolean {
  return typeof process !== "undefined" && process.env?.VITEST === "true";
}

async function requestSchedulesJson(path: string, init: RequestInit = {}, role?: RbacRoleId) {
  if (shouldSkipUnmockedTestFetch()) return { ok: false, status: 0, data: null as unknown };
  const headers = new Headers({ Accept: "application/json" });
  if (init.body) headers.set("Content-Type", "application/json");
  if (role) headers.set("X-Keelway-Role", role);
  const token = getStudioToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
    headers.set("X-Studio-Token", token);
    headers.set("X-Keelway-Token", token);
  }
  try {
    const res = await fetch(path, { ...init, credentials: "same-origin", headers });
    return { ok: res.ok, status: res.status, data: (await res.json().catch(() => null)) as unknown };
  } catch {
    return { ok: false, status: 0, data: null as unknown };
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}


export async function fetchFlowSchedules(role?: RbacRoleId): Promise<{ schedules: FlowScheduleItem[]; persistent: boolean } | null> {
  const res = await requestSchedulesJson("/v1/schedules", { method: "GET" }, role);
  const raw = res.data;
  if (!res.ok || !isRecord(raw) || !Array.isArray(raw.schedules)) return null;
  return {
    persistent: Boolean(raw.persistent),
    schedules: raw.schedules.filter(isRecord).map((s) => ({
      schedule_id: String(s.schedule_id ?? ""),
      flow_id: String(s.flow_id ?? ""),
      interval_seconds: typeof s.interval_seconds === "number" ? s.interval_seconds : null,
      created_at_epoch: typeof s.created_at_epoch === "number" ? s.created_at_epoch : null,
      next_run_epoch: typeof s.next_run_epoch === "number" ? s.next_run_epoch : null,
      runs_completed: typeof s.runs_completed === "number" ? s.runs_completed : null,
      last_run_epoch: typeof s.last_run_epoch === "number" ? s.last_run_epoch : null,
      last_status: typeof s.last_status === "string" ? s.last_status : null,
      last_error: typeof s.last_error === "string" ? s.last_error : null,
      enabled: typeof s.enabled === "boolean" ? s.enabled : null,
    })),
  };
}

export async function fetchKflowDags(role?: RbacRoleId): Promise<KflowDagItem[] | null> {
  const res = await requestSchedulesJson("/v1/kflow/dags", { method: "GET" }, role);
  const raw = res.data;
  if (!res.ok || !isRecord(raw) || !Array.isArray(raw.dags)) return null;
  return raw.dags.filter(isRecord).map((d) => ({
    id: String(d.id ?? d.flow_id ?? d.name ?? ""),
    name: typeof d.name === "string" ? d.name : undefined,
    ...d,
  }));
}

export async function postCreateSchedule(payload: { flow_id: string; interval_seconds: number }, role?: RbacRoleId): Promise<{ ok: boolean; error?: string; schedule?: FlowScheduleItem }> {
  const res = await requestSchedulesJson("/v1/schedules", {
    method: "POST",
    body: JSON.stringify({ flow_id: payload.flow_id, interval_seconds: payload.interval_seconds }),
  }, role);
  const raw = res.data;
  if (!res.ok || !isRecord(raw)) {
    const detail = isRecord(raw) && typeof raw.detail === "string" ? raw.detail : `HTTP ${res.status}`;
    return { ok: false, error: detail };
  }
  const wireId = typeof raw.schedule_id === "string" ? raw.schedule_id : null;
  const wireFlow = typeof raw.flow_id === "string" ? raw.flow_id : null;
  return {
    ok: true,
    schedule: {
      schedule_id: wireId ?? "",
      flow_id: wireFlow ?? payload.flow_id,
      interval_seconds: typeof raw.interval_seconds === "number" ? raw.interval_seconds : payload.interval_seconds,
      seeded: wireId === null || wireFlow === null,
      created_at_epoch: typeof raw.created_at_epoch === "number" ? raw.created_at_epoch : null,
      next_run_epoch: typeof raw.next_run_epoch === "number" ? raw.next_run_epoch : null,
      runs_completed: typeof raw.runs_completed === "number" ? raw.runs_completed : null,
      last_run_epoch: typeof raw.last_run_epoch === "number" ? raw.last_run_epoch : null,
      last_status: typeof raw.last_status === "string" ? raw.last_status : null,
      last_error: typeof raw.last_error === "string" ? raw.last_error : null,
      enabled: typeof raw.enabled === "boolean" ? raw.enabled : null,
    },
  };
}

export async function deleteFlowSchedule(scheduleId: string, role?: RbacRoleId): Promise<{ ok: boolean; error?: string }> {
  const res = await requestSchedulesJson(`/v1/schedules/${encodeURIComponent(scheduleId)}`, { method: "DELETE" }, role);
  if (res.ok) return { ok: true };
  const raw = res.data;
  const detail = isRecord(raw) && typeof raw.detail === "string" ? raw.detail : `HTTP ${res.status}`;
  return { ok: false, error: detail };
}

export const canManageSchedules = (role: RbacRoleId): boolean => role !== "viewer";
