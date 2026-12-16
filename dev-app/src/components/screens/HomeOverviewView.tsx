import React from "react";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
import type {
  EgressTelemetryState,
  PlatformViewId,
  SidebarTaskItem,
  TaskStatus,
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
  onJumpToApproval: () => void;
  onSelectTask: (taskId: string) => void;
}

interface AttentionItem {
  id: string;
  label: string;
  detail: string;
  actionLabel: string;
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
  onJumpToApproval,
  onSelectTask,
}: HomeOverviewViewProps): React.JSX.Element {
  const runningTasks = tasks.filter((t) => t.status === "running").length;
  const runningAgents = agents.filter((a) => a.status === "running").length;
  const gatedAgents = agents.filter((a) => a.status === "needs_approval");

  const attentionItems: AttentionItem[] = [];
  if (pendingApprovalCount > 0) {
    attentionItems.push({
      id: "pending-approvals",
      label: `${pendingApprovalCount} task${pendingApprovalCount === 1 ? "" : "s"} waiting on a P-10 human gate`,
      detail: "Approval decisions belong to you — agents stay parked until you decide.",
      actionLabel: "Jump to approval",
      tone: "gate",
      onAction: onJumpToApproval,
    });
  }
  for (const task of tasks.filter((t) => t.status === "failed")) {
    attentionItems.push({
      id: `failed-${task.id}`,
      label: task.title,
      detail: `Session failed · ${task.updatedAt}`,
      actionLabel: "Open session",
      tone: "failed",
      onAction: () => onSelectTask(task.id),
    });
  }
  if (driftedRulesCount > 0) {
    attentionItems.push({
      id: "drifted-rules",
      label: `${driftedRulesCount} scoped approval rule${driftedRulesCount === 1 ? "" : "s"} drifted from the active prompt version`,
      detail: "Rules minted against an older prompt no longer auto-approve — re-scoped review required.",
      actionLabel: "Open security",
      tone: "drift",
      onAction: () => onSelectView("security"),
    });
  }
  for (const agent of gatedAgents) {
    attentionItems.push({
      id: `agent-gate-${agent.id}`,
      label: `${agent.name} requires P-10 approval before acting`,
      detail: agent.plainSummary,
      actionLabel: "Open agents",
      tone: "gate",
      onAction: () => onSelectView("agents"),
    });
  }

  const sc7Total = egress.sc7Checks?.length ?? 0;
  const sc7Passed = egress.sc7Checks?.filter((c) => c.passed).length ?? 0;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto" data-home-view="true">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border px-5 py-4">
        <div>
          <h1 className="text-base font-semibold text-fg">Home · Overview</h1>
          <p className="mt-0.5 font-mono text-[11px] text-fg-dim">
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

      <div className="grid gap-3 px-5 py-4 md:grid-cols-2 xl:grid-cols-4">
        <dl className="contents">
          <StatCard
            label="Needs your attention"
            value={attentionItems.length}
            delta={attentionItems.length === 0 ? "Fleet is clear" : "Gates & failures below"}
            emphasis={attentionItems.length > 0}
          />
          <StatCard
            label="Running sessions"
            value={runningTasks}
            delta={`${tasks.length} total in workspace`}
          />
          <StatCard
            label="Agents active"
            value={runningAgents}
            delta={`${agents.length} lifecycle agents registered`}
          />
          <StatCard
            label="Cloud egress calls"
            value={egress.cloudCallsCount}
            delta={egress.airGapLocked ? "Air-gap locked — zero egress" : `${egress.endpoints.length} endpoint(s)`}
          />
        </dl>
      </div>

      <section aria-labelledby="home-attention-heading" className="px-5 pb-4">
        <h2 id="home-attention-heading" className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-dim">
          Needs attention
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
                className="flex flex-wrap items-center gap-3 rounded-sm border border-border bg-canvas px-3 py-2"
              >
                <span
                  className={`shrink-0 rounded-xs border px-1 py-px font-mono text-[9px] uppercase tracking-wide ${ATTENTION_TONE_CLASS[item.tone]}`}
                >
                  {ATTENTION_TONE_LABEL[item.tone]}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-fg">{item.label}</p>
                  <p className="truncate text-[11px] text-fg-dim">{item.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={item.onAction}
                  className="shrink-0 rounded-xs border border-border-strong px-2 py-1 text-[11px] font-medium text-fg-muted transition-colors duration-fast ease-state hover:bg-surface hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                >
                  {item.actionLabel}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-3 border-t border-border px-5 py-4 md:grid-cols-2">
        <section aria-labelledby="home-sovereignty-heading" className="rounded-sm border border-border bg-canvas p-3">
          <h2 id="home-sovereignty-heading" className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-dim">
            Sovereignty
          </h2>
          <p className="mt-2 text-xs text-fg">
            {egress.airGapLocked ? "Air-gap locked — all inference stays local." : egress.mode === "unmeasured" ? "Air-gap posture unmeasured — check the runtime audit." : "Egress open — outbound calls are not metered yet."}
          </p>
          <p className="mt-1 text-[11px] text-fg-muted">
            {sc7Total > 0
              ? `SC-7 boundary checks: ${sc7Passed}/${sc7Total} passing`
              : "SC-7 boundary checks not measured this session."}
          </p>
          <button
            type="button"
            onClick={() => onSelectView("security")}
            className="mt-2 rounded-xs border border-border-strong px-2 py-1 text-[11px] font-medium text-fg-muted transition-colors duration-fast ease-state hover:bg-surface hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
          >
            Open security posture
          </button>
        </section>
        <section aria-labelledby="home-ledger-heading" className="rounded-sm border border-border bg-canvas p-3">
          <h2 id="home-ledger-heading" className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-dim">
            Record ledger
          </h2>
          <p className="mt-2 text-xs text-fg">
            Merkle head at seq <code dir="ltr" className="font-mono">{recordSeqLatest}</code>
          </p>
          <p className="mt-1 text-[11px] text-fg-muted">
            Append-only SHA-256 flight tape — every step receipt, gate decision, and file mutation.
          </p>
          <button
            type="button"
            onClick={() => onSelectView("security")}
            className="mt-2 rounded-xs border border-border-strong px-2 py-1 text-[11px] font-medium text-fg-muted transition-colors duration-fast ease-state hover:bg-surface hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
          >
            Open record ledger
          </button>
        </section>
      </div>
    </div>
  );
}
