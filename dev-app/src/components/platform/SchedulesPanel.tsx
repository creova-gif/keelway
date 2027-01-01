import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import {
  canManageSchedules,
  deleteFlowSchedule,
  fetchFlowSchedules,
  fetchKflowDags,
  postCreateSchedule,
  type FlowScheduleItem,
  type KflowDagItem,
} from "@/lib/platformSchedulesApi";
import type { RbacRoleId } from "@/lib/platformRuntimeApi";

export interface SchedulesPanelProps {
  activeRbacRole?: RbacRoleId;
  fetchSchedulesFn?: typeof fetchFlowSchedules;
  fetchDagsFn?: typeof fetchKflowDags;
  createScheduleFn?: typeof postCreateSchedule;
  deleteScheduleFn?: typeof deleteFlowSchedule;
}

const fmtEpoch = (epoch: number | null): string =>
  epoch == null ? "—" : new Date(epoch * 1000).toLocaleString();

const fmtInterval = (seconds: number): string => {
  if (seconds % 3600 === 0) return `every ${seconds / 3600}h`;
  if (seconds % 60 === 0) return `every ${seconds / 60}m`;
  return `every ${seconds}s`;
};

export function SchedulesPanel({
  activeRbacRole = "owner",
  fetchSchedulesFn = fetchFlowSchedules,
  fetchDagsFn = fetchKflowDags,
  createScheduleFn = postCreateSchedule,
  deleteScheduleFn = deleteFlowSchedule,
}: SchedulesPanelProps): React.JSX.Element {
  const canManage = canManageSchedules(activeRbacRole);
  const [schedules, setSchedules] = useState<FlowScheduleItem[] | null>(null);
  const [persistent, setPersistent] = useState<boolean | null>(null);
  const [dags, setDags] = useState<KflowDagItem[]>([]);
  const [unreachable, setUnreachable] = useState(false);
  const [flowId, setFlowId] = useState("");
  const [intervalMin, setIntervalMin] = useState("60");
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const schedRef = React.useRef(fetchSchedulesFn);
  const dagsRef = React.useRef(fetchDagsFn);
  schedRef.current = fetchSchedulesFn;
  dagsRef.current = fetchDagsFn;

  const reload = React.useCallback(() => {
    void schedRef.current(activeRbacRole).then((res) => {
      setSchedules(res?.schedules ?? null);
      setPersistent(res?.persistent ?? null);
      setUnreachable(res === null);
    });
  }, [activeRbacRole]);

  useEffect(() => {
    reload();
    void dagsRef.current(activeRbacRole).then((list) => {
      if (list) setDags(list.filter((d) => d.id));
    });
  }, [activeRbacRole, reload]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || busy) return;
    const intervalSeconds = Math.floor(Number(intervalMin));
    if (!flowId.trim()) {
      setAlert("Schedule target required: pick a registered KFlow DAG.");
      return;
    }
    if (!Number.isFinite(intervalSeconds) || intervalSeconds < 60) {
      setAlert("Interval must be at least 60 seconds.");
      return;
    }
    setBusy(true);
    setAlert(null);
    try {
      const res = await createScheduleFn({ flow_id: flowId.trim(), interval_seconds: intervalSeconds }, activeRbacRole);
      if (!res.ok) {
        setAlert(res.error ?? "Schedule rejected by runtime.");
        return;
      }
      setFlowId("");
      reload();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (sched: FlowScheduleItem) => {
    if (!canManage) return;
    const res = await deleteScheduleFn(sched.schedule_id, activeRbacRole);
    if (!res.ok) {
      setAlert(res.error ?? "Delete failed.");
      return;
    }
    reload();
  };

  return (
    <section aria-label="KFlow interval schedules" className="space-y-3 rounded-md border border-border-strong bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div>
          <h2 className="text-sm font-semibold text-fg">Scheduled Workflows</h2>
          <p className="text-xs text-fg-muted">
            {persistent === true
              ? "Interval schedules persisted under .keelway/ — survive restarts."
              : persistent === false
                ? "In-memory schedules — lost on runtime restart."
                : "Interval schedules for registered KFlow DAGs (minimum 60s)."}
          </p>
        </div>
        {schedules ? <SemanticBadge kind="live" labelOverride={`${schedules.filter((s) => s.enabled === true).length} active · ${schedules.length} registered`} /> : null}
      </div>

      {!canManage ? (
        <div role="status" className="rounded-xs border border-warning/45 bg-warning-subtle px-3 py-1.5 font-mono text-xs text-fg">
          {`Schedules read-only (${activeRbacRole}): create/delete requires operator role or higher.`}
        </div>
      ) : null}

      {unreachable ? (
        <div role="status" className="rounded-xs border border-warning/45 bg-warning-subtle px-3 py-2 font-mono text-xs text-fg">
          Schedule registry unreachable — no schedules are assumed to exist.
        </div>
      ) : null}

      {alert ? (
        <div role="alert" className="rounded-xs border border-danger/50 bg-danger-subtle px-3 py-2 font-mono text-xs text-fg">
          {alert}
        </div>
      ) : null}

      {schedules && schedules.length > 0 ? (
        <ul className="space-y-2 text-xs">
          {schedules.map((sched) => (
            <li key={sched.schedule_id} className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border bg-canvas px-3 py-2">
              <div className="space-y-0.5 font-mono">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-fg">{sched.flow_id}</span>
                  {sched.seeded ? <SemanticBadge kind="seeded" /> : null}
                  <span className="rounded-xs border border-accent/40 bg-accent-subtle px-1.5 py-0.5 text-[11px] text-accent">
                    {sched.interval_seconds != null ? fmtInterval(sched.interval_seconds) : "interval unreported"}
                  </span>
                  {sched.enabled == null ? (
                    <span className="rounded-xs border border-border px-1.5 py-0.5 text-[11px] text-fg-dim">status unreported</span>
                  ) : sched.enabled ? (
                    <SemanticBadge kind="live" labelOverride="enabled" />
                  ) : (
                    <span className="rounded-xs border border-border px-1.5 py-0.5 text-[11px] text-fg-dim">disabled</span>
                  )}
                </div>
                <div className="text-[11px] text-fg-muted">
                  {`next ${fmtEpoch(sched.next_run_epoch)} · ${sched.runs_completed != null ? `${sched.runs_completed} run(s)` : "runs unreported"} · last ${sched.last_status ?? "never"}${sched.last_error ? ` · ${sched.last_error}` : ""}`}
                </div>
              </div>
              {canManage ? (
                <Button size="sm" variant="ghost" disabled={!sched.schedule_id} aria-label={`Delete schedule for ${sched.flow_id}`} onClick={() => { void handleDelete(sched); }}>
                  Delete
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : schedules ? (
        <p className="font-mono text-xs text-fg-muted">No interval schedules registered.</p>
      ) : null}

      {canManage ? (
        <form noValidate onSubmit={(e) => { void handleCreate(e); }} className="grid gap-2.5 rounded-sm border border-border bg-chrome p-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs text-fg-muted">
            <span>KFlow DAG</span>
            <select
              aria-label="Schedule target DAG"
              value={flowId}
              onChange={(e) => setFlowId(e.target.value)}
              disabled={busy}
              className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2 py-1 font-mono text-xs text-fg"
            >
              <option value="">select registered DAG…</option>
              {dags.map((d) => (
                <option key={d.id} value={d.id}>{d.name ? `${d.id} — ${d.name}` : d.id}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-fg-muted">
            <span>Interval (seconds, min 60)</span>
            <input
              type="number"
              aria-label="Schedule interval seconds"
              min={60}
              value={intervalMin}
              onChange={(e) => setIntervalMin(e.target.value)}
              disabled={busy}
              className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 font-mono text-xs text-fg"
            />
          </label>
          <div className="flex items-end">
            <Button type="submit" size="sm" variant="primary" loading={busy} disabled={busy || dags.length === 0}>
              Create schedule
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
