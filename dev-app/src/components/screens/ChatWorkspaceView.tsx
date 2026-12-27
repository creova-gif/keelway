import React, { useEffect, useState } from "react";
import type { SidebarTaskItem, TaskStatus } from "@/lib/types";

export interface ChatWorkspaceViewProps {
  tasks: SidebarTaskItem[];
  activeTaskId: string;
  onSelectTask: (taskId: string) => void;
  children: React.ReactNode;
}

const SESSION_STATUS_LABEL: Record<TaskStatus, string> = {
  needs_approval: "P-10 pending",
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

export function ChatWorkspaceView({
  tasks,
  activeTaskId,
  onSelectTask,
  children,
}: ChatWorkspaceViewProps): React.JSX.Element {
  const [activeIndex, setActiveIndex] = useState(0);
  const safeActiveIndex = tasks.length > 0 ? Math.min(activeIndex, tasks.length - 1) : 0;

  // Keep the roving index on the selected session — a click must move
  // aria-activedescendant too, or Enter re-opens a different session.
  useEffect(() => {
    const idx = tasks.findIndex((t) => t.id === activeTaskId);
    if (idx >= 0) setActiveIndex(idx);
  }, [tasks, activeTaskId]);
  return (
    <div className="flex h-full min-h-0 overflow-hidden" data-chat-view="true">
      <nav
        aria-label="Chat sessions"
        className="flex w-56 shrink-0 flex-col overflow-hidden border-e border-border bg-chrome max-md:w-40"
      >
        <p className="border-b border-border px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
          Sessions
        </p>
        <div
          className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5"
          role="listbox"
          aria-label="Agent sessions"
          aria-activedescendant={tasks.length > 0 ? `chat-session-${tasks[safeActiveIndex]!.id}` : undefined}
          tabIndex={0}
          onKeyDown={(event) => {
            if (tasks.length === 0) return;
            const delta =
              event.key === "ArrowDown" || event.key === "j"
                ? 1
                : event.key === "ArrowUp" || event.key === "k"
                  ? -1
                  : 0;
            if (delta !== 0) {
              event.preventDefault();
              setActiveIndex((prev) => (prev + delta + tasks.length) % tasks.length);
            } else if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              const task = tasks[safeActiveIndex];
              if (task) onSelectTask(task.id);
            }
          }}
        >
          {tasks.map((task, taskIndex) => {
            const isActive = task.id === activeTaskId;
            const isFocused = taskIndex === safeActiveIndex;
            return (
              <button
                key={task.id}
                type="button"
                role="option"
                id={`chat-session-${task.id}`}
                aria-selected={isActive}
                title={task.title}
                tabIndex={-1}
                onClick={() => {
                  setActiveIndex(taskIndex);
                  onSelectTask(task.id);
                }}
                className={`flex w-full flex-col gap-1 rounded-xs border-s-2 px-2 py-1.5 text-start transition-colors duration-fast ease-state focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
                  isActive
                    ? "border-s-accent bg-surface text-fg"
                    : "border-s-transparent text-fg-muted hover:bg-surface hover:text-fg"
                } ${isFocused ? "ring-1 ring-accent" : ""}`}
              >
                <span className="w-full truncate text-xs font-medium">{task.title}</span>
                <span className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-xs border px-1 py-px font-mono text-[11px] uppercase tracking-wide ${SESSION_STATUS_CLASS[task.status]}`}
                  >
                    {SESSION_STATUS_LABEL[task.status]}
                  </span>
                  <span className="font-mono text-[11px] text-fg-muted">{task.updatedAt}</span>
                </span>
                <span className="flex items-center justify-between gap-2 text-[11px] text-fg-dim">
                  <span className="truncate">
                    {task.agentLabel ?? task.modelLabel ?? "unassigned"}
                  </span>
                  {task.receiptSealed ? (
                    <span className="shrink-0 font-mono text-ok" title="Receipt chain sealed">
                      chain ✓
                    </span>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
