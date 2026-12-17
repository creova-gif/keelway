import React from "react";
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
  onNewSession: () => void;
  onOpenOnboarding: () => void;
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
  gate: "approval gate",
  failed: "Failed",
  drift: "Drift",
};

const HYDRATION_LABEL: Record<HomeOverviewViewProps["platformHydration"], string> = {
  loading: "Syncing…",
  live: "Live platform",
  example: "Example data",
};

const SESSION_STATUS_LABEL: Record<TaskStatus, string> = {
  needs_approval: "approval pending",
  running: "Running",
  queued: "Queued",
  done: "Done",
  ready: "Ready",
  failed: "Failed",
};

const SESSION_STATUS_CLASS: Record<TaskStatus, string> = {
  needs_approval: "border-ochre/60 text-ochre",
  running: "border-status-running/60 text-status-running",
  queued: "border-border-strong text-fg-muted",
  done: "border-status-ok/60 text-status-ok",
  ready: "border-border-strong text-fg-muted",
  failed: "border-red-danger/60 text-red-danger",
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
  onNewSession,
  onOpenOnboarding,
}: HomeOverviewViewProps): React.JSX.Element {
  const runningTasks = tasks.filter((t) => t.status === "running").length;
  const gatedAgents = agents.filter((a) => a.status === "needs_approval");
  const recentSessions = tasks.slice(0, 5);

  const attentionItems: AttentionItem[] = [];
  if (pendingApprovalCount > 0) {
    attentionItems.push({
      id: "pending-approvals",
      label: `${pendingApprovalCount} task${pendingApprovalCount === 1 ? "" : "s"} waiting on a human approval`,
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
      label: `${agent.name} requires approval before acting`,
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
          <h1 className="text-base font-semibold text-fg">Home</h1>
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

      <section aria-labelledby="home-start-heading" className="border-b border-border px-5 py-4">
        <h2 id="home-start-heading" className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-dim">
          Start work
        </h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onNewSession}
            className="rounded-xs border border-transparent bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink transition-colors duration-fast ease-state hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
          >
            New agent session
          </button>
          <button
            type="button"
            onClick={onOpenOnboarding}
            className="rounded-xs border border-border-strong px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors duration-fast ease-state hover:bg-surface hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
          >
            Open a repository…
          </button>
          <button
            type="button"
            onClick={() => onSelectView("marketplace")}
            className="rounded-xs border border-border-strong px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors duration-fast ease-state hover:bg-surface hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
          >
            Browse extensions
          </button>
        </div>
      </section>

      <div className="grid gap-3 px-5 py-4 lg:grid-cols-2">
        <section aria-labelledby="home-resume-heading" className="rounded-sm border border-border bg-canvas p-3">
          <h2 id="home-resume-heading" className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-dim">
            Resume a session
          </h2>
          {recentSessions.length === 0 ? (
            <p className="mt-2 text-xs text-fg-muted">
              No sessions yet — start one above and it will appear here with its live status.
            </p>
          ) : (
            <ul className="mt-2 space-y-1">
              {recentSessions.map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => onSelectTask(task.id)}
                    className="flex w-full items-center gap-2 rounded-xs px-2 py-1.5 text-start transition-colors duration-fast ease-state hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-fg">{task.title}</span>
                      <span className="block truncate font-mono text-[10px] text-fg-dim">
                        {task.agentLabel ?? task.modelLabel ?? "unassigned"} · {task.updatedAt}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 rounded-xs border px-1 py-px font-mono text-[9px] uppercase tracking-wide ${SESSION_STATUS_CLASS[task.status]}`}
                    >
                      {SESSION_STATUS_LABEL[task.status]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {tasks.length > recentSessions.length ? (
            <button
              type="button"
              onClick={() => onSelectView("chat")}
              className="mt-2 text-[11px] font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
            >
              View all {tasks.length} sessions →
            </button>
          ) : null}
        </section>

        <section aria-labelledby="home-attention-heading" className="rounded-sm border border-border bg-canvas p-3">
          <h2 id="home-attention-heading" className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-dim">
            Needs attention
          </h2>
          {attentionItems.length === 0 ? (
            <p className="mt-2 text-xs text-fg-muted">
              No approval gates, failed sessions, or drifted approval rules right now.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {attentionItems.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center gap-2 rounded-xs border border-border px-2 py-1.5"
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
      </div>

      <section aria-labelledby="home-status-heading" className="border-t border-border px-5 py-3">
        <h2 id="home-status-heading" className="sr-only">
          Platform status
        </h2>
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] text-fg-dim">
          <li>
            <button
              type="button"
              onClick={() => onSelectView("chat")}
              className="hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
            >
              sessions <span className="text-fg">{tasks.length}</span>
              {runningTasks > 0 ? ` · ${runningTasks} running` : ""}
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => onSelectView("agents")}
              className="hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
            >
              agents <span className="text-fg">{agents.length}</span> registered
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => onSelectView("security")}
              className="hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              title="SC-7 boundary status"
            >
              egress{" "}
              <span className="text-fg">
                {egress.airGapLocked
                  ? "air-gap locked"
                  : egress.mode === "unmeasured"
                    ? "unmeasured"
                    : `${egress.cloudCallsCount} calls`}
              </span>
              {sc7Total > 0 ? ` · SC-7 ${sc7Passed}/${sc7Total}` : ""}
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => onSelectView("security")}
              className="hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              title="Append-only SHA-256 audit record"
            >
              ledger seq <code dir="ltr" className="text-fg">{recordSeqLatest}</code>
            </button>
          </li>
        </ul>
      </section>
    </div>
  );
}
