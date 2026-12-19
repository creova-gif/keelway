import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { fetchAuditMerkleProof } from "@/lib/api";
import type {
  EgressTelemetryState,
  PlatformViewId,
  SidebarTaskItem,
} from "@/lib/types";
import type { LifecycleAgentItem } from "@/lib/platformData";

export interface HomeOverviewViewProps {
  tasks: SidebarTaskItem[];
  agents: LifecycleAgentItem[];
  egress: EgressTelemetryState;
  driftedRulesCount: number;
  pendingApprovalCount: number;
  recordSeqLatest: number;
  platformHydration: "loading" | "live" | "example";
  workspaceBranch: string;
  activeModelLabel: string;
  onSelectView: (view: PlatformViewId) => void;
  onNewTask: () => void;
  onSetupWorkspace: () => void;
  onOpenSession: (taskId: string) => void;
}

interface AttentionItem {
  id: string;
  source: string;
  label: string;
  detail: string;
  tone: "gate" | "failed" | "drift";
  onAction: () => void;
}

const ATTENTION_TONE_CLASS: Record<AttentionItem["tone"], string> = {
  gate: "border-ochre/60 text-ochre",
  failed: "border-red-danger/60 text-red-danger",
  drift: "border-accent/50 text-accent",
};

const ATTENTION_TONE_LABEL: Record<AttentionItem["tone"], string> = {
  gate: "P-10 gate",
  failed: "Failed",
  drift: "Drift",
};

const HYDRATION_LABEL: Record<HomeOverviewViewProps["platformHydration"], string> = {
  loading: "Syncing…",
  live: "Live platform",
  example: "Example data",
};

const IN_FLIGHT_STATUSES = new Set<SidebarTaskItem["status"]>([
  "running",
  "needs_approval",
  "queued",
]);

function sessionStatusDetail(task: SidebarTaskItem): string {
  const step =
    typeof task.stepsDone === "number" && typeof task.stepsTotal === "number"
      ? `step ${task.stepsDone} of ${task.stepsTotal}`
      : typeof task.stepsDone === "number"
        ? `step ${task.stepsDone}`
        : undefined;
  switch (task.status) {
    case "needs_approval":
      return step ? `held at P-10 · ${step}` : "held at P-10";
    case "running":
      return step ? `running · ${step}` : "running";
    case "queued":
      return "queued";
    default:
      return task.runStatus ?? task.status;
  }
}

function sessionSource(task: SidebarTaskItem): string {
  return `agents · ${task.agentLabel ?? "session"}`;
}

function egressPostureLabel(egress: EgressTelemetryState): string {
  if (egress.airGapLocked) return "air-gap locked";
  switch (egress.mode) {
    case "unmeasured":
      return "unmeasured";
    case "unknown_probe_failed":
      return "probe failed";
    case "air_gapped_verified":
      return "air-gap locked";
    case "measured_offline":
      return `${egress.cloudCallsCount} cloud calls`;
    default:
      return "unmeasured";
  }
}

export function HomeOverviewView({
  tasks,
  agents,
  egress,
  driftedRulesCount,
  pendingApprovalCount,
  recordSeqLatest,
  platformHydration,
  workspaceBranch,
  activeModelLabel,
  onSelectView,
  onNewTask,
  onSetupWorkspace,
  onOpenSession,
}: HomeOverviewViewProps): React.JSX.Element {
  const [ledgerState, setLedgerState] = useState<"checking" | "verified" | "unverified">(
    recordSeqLatest > 0 ? "checking" : "unverified",
  );

  useEffect(() => {
    if (recordSeqLatest <= 0) {
      setLedgerState("unverified");
      return;
    }
    let cancelled = false;
    setLedgerState("checking");
    fetchAuditMerkleProof(recordSeqLatest)
      .then((proof) => {
        if (!cancelled) setLedgerState(proof.verified ? "verified" : "unverified");
      })
      .catch(() => {
        if (!cancelled) setLedgerState("unverified");
      });
    return () => {
      cancelled = true;
    };
  }, [recordSeqLatest]);

  const inFlightTasks = tasks.filter((t) => IN_FLIGHT_STATUSES.has(t.status));
  const gatedAgents = agents.filter((a) => a.status === "needs_approval");

  const attentionItems: AttentionItem[] = [];
  for (const task of tasks.filter((t) => t.status === "needs_approval")) {
    attentionItems.push({
      id: `gate-${task.id}`,
      source: sessionSource(task),
      label: task.title,
      detail:
        typeof task.stepsDone === "number"
          ? `step ${task.stepsDone} · pending approval → P-10`
          : "pending approval → P-10",
      tone: "gate",
      onAction: () => onOpenSession(task.id),
    });
  }
  for (const task of tasks.filter((t) => t.status === "failed")) {
    attentionItems.push({
      id: `failed-${task.id}`,
      source: sessionSource(task),
      label: task.title,
      detail: `Session failed · ${task.updatedAt}`,
      tone: "failed",
      onAction: () => onOpenSession(task.id),
    });
  }
  if (driftedRulesCount > 0) {
    attentionItems.push({
      id: "drifted-rules",
      source: "security · approvals",
      label: `${driftedRulesCount} scoped approval rule${driftedRulesCount === 1 ? "" : "s"} drifted from the active prompt version`,
      detail: "Rules minted against an older prompt no longer auto-approve — re-scoped review required.",
      tone: "drift",
      onAction: () => onSelectView("security"),
    });
  }
  for (const agent of gatedAgents) {
    attentionItems.push({
      id: `agent-gate-${agent.id}`,
      source: `agents · ${agent.name}`,
      label: `${agent.name} is holding at a P-10 checkpoint`,
      detail: agent.plainSummary,
      tone: "gate",
      onAction: () => onSelectView("agents"),
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto" data-home-view="true">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-5 py-4">
        <div>
          <h1 className="text-base font-semibold text-fg">Home · Start work</h1>
          <p className="mt-0.5 font-mono text-[11px] text-fg-muted">
            {workspaceBranch} · {activeModelLabel}
          </p>
        </div>
        <span
          className={`rounded-xs border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide ${
            platformHydration === "live"
              ? "border-status-ok/60 text-status-ok"
              : "border-border-strong text-fg-muted"
          }`}
        >
          {HYDRATION_LABEL[platformHydration]}
        </span>
      </header>

      <section aria-labelledby="home-start-work-heading" className="px-5 pt-4">
        <h2
          id="home-start-work-heading"
          className="font-mono text-[10px] font-semibold uppercase tracking-wider text-accent"
        >
          Start work
        </h2>
        <div className="mt-2 rounded-md border border-border bg-surface p-4">
          <p className="text-lg font-semibold text-fg">What should the agent work on?</p>
          <p className="mt-1 text-xs text-fg-muted">
            Describe the task — Keelway plans it, runs the tools, and holds at your gates.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" onClick={onNewTask}>
              New agent session
            </Button>
            <Button size="sm" variant="secondary" onClick={onSetupWorkspace}>
              Set up workspace &amp; model →
            </Button>
          </div>
        </div>
      </section>

      {inFlightTasks.length > 0 ? (
        <section aria-labelledby="home-sessions-heading" className="px-5 pt-4">
          <h2
            id="home-sessions-heading"
            className="sr-only"
          >
            In-flight sessions
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {inFlightTasks.map((task) => (
              <li key={task.id} className="rounded-md border border-border bg-surface px-3 py-2.5">
                <p className="text-xs font-semibold text-fg">{sessionSource(task)}</p>
                <p className="mt-0.5 truncate text-[11px] text-fg-muted">
                  {task.title} — {sessionStatusDetail(task)}
                </p>
                <button
                  type="button"
                  onClick={() => onOpenSession(task.id)}
                  className="mt-1 font-mono text-[11px] text-accent transition-colors duration-fast ease-state hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                >
                  resume →
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-label="Needs attention" className="px-5 pb-2 pt-4">
        <h2 className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
          Attention required · {attentionItems.length}
        </h2>
        {attentionItems.length === 0 ? (
          <EmptyState
            title="Nothing needs your attention"
            body="No P-10 gates, failed sessions, or drifted approval rules right now. New gates and failures surface here first."
          />
        ) : (
          <ul className="mt-2 space-y-1.5">
            {attentionItems.map((item) => (
              <li
                key={item.id}
                className={`flex flex-wrap items-center gap-3 rounded-sm border px-3 py-2 ${
                  item.tone === "gate"
                    ? "border-border border-s-2 border-s-accent bg-accent-subtle"
                    : "border-border bg-canvas"
                }`}
              >
                <span
                  className={`shrink-0 rounded-xs border px-1 py-px font-mono text-[9px] uppercase tracking-wide ${ATTENTION_TONE_CLASS[item.tone]}`}
                >
                  {ATTENTION_TONE_LABEL[item.tone]}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-fg">
                    <span className="text-fg-muted">{item.source}</span> · {item.label}
                  </p>
                  <p className="truncate text-[11px] text-fg-muted">{item.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={item.onAction}
                  className="shrink-0 rounded-xs border border-border-strong px-2 py-1 text-[11px] font-medium text-fg-muted transition-colors duration-fast ease-state hover:bg-surface hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                >
                  Review →
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <dl className="grid grid-cols-2 gap-x-4 border-t border-border px-5 pb-4 pt-3 md:grid-cols-4">
        <div className="border-t border-border-strong pt-2">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
            Gates awaiting
          </dt>
          <dd
            className={`mt-1 text-lg font-semibold ${pendingApprovalCount > 0 ? "text-ochre" : "text-fg"}`}
          >
            {pendingApprovalCount}
          </dd>
        </div>
        <div className="border-t border-border-strong pt-2">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
            Record ledger
          </dt>
          <dd
            className={`mt-1 text-lg font-semibold ${
              ledgerState === "verified"
                ? "text-status-ok"
                : "text-fg"
            }`}
          >
            {recordSeqLatest <= 0 ? "empty" : ledgerState === "checking" ? `seq ${recordSeqLatest}` : ledgerState}
          </dd>
        </div>
        <div className="border-t border-border-strong pt-2">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
            Egress posture
          </dt>
          <dd className="mt-1 text-lg font-semibold text-fg">{egressPostureLabel(egress)}</dd>
        </div>
        <div className="border-t border-border-strong pt-2">
          <dt className="font-mono text-[10px] uppercase tracking-wider text-fg-muted">
            Agents registered
          </dt>
          <dd className="mt-1 text-lg font-semibold text-fg">{agents.length}</dd>
        </div>
      </dl>
    </div>
  );
}
