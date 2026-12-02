import React, { useEffect, useMemo, useRef, useState } from "react";
import { cancelAgentTask } from "@/lib/agentLoopApi";
import { Button } from "@/components/ui/Button";
import { SemanticBadge, badgeKindForTaskStatus } from "@/components/ui/SemanticBadge";
import type { SidebarTaskItem, TaskQueueFilters, TaskStatus } from "@/lib/types";
import { EMPTY_TASK_QUEUE_FILTERS } from "@/lib/types";

/* ==========================================================================
   Task queue (Paper 25.2 — "TASKS · LEVEL 1 QUEUE")
   --------------------------------------------------------------------------
   Searchable, filterable index of every agent run. Filters are controlled
   by the parent so they can sync to the URL (`status=`, `agent=`, `q=`).
   Rows open the task workspace detail (Paper 25.3).
   ========================================================================== */

export type { TaskQueueFilters };
export { EMPTY_TASK_QUEUE_FILTERS };

export interface TaskQueueViewProps {
  tasks: SidebarTaskItem[];
  activeTaskId?: string;
  filters: TaskQueueFilters;
  onFiltersChange: (next: TaskQueueFilters) => void;
  onSelectTask: (taskId: string) => void;
  onNewTask: () => void;
}

const STATUS_ORDER: readonly TaskStatus[] = [
  "needs_approval",
  "running",
  "queued",
  "ready",
  "failed",
  "done",
];

const STATUS_LABEL: Record<TaskStatus, string> = {
  needs_approval: "Needs approval",
  running: "Running",
  queued: "Queued",
  ready: "Ready",
  failed: "Failed",
  done: "Done",
};

const STATUS_DOT: Record<TaskStatus, string> = {
  needs_approval: "bg-ochre",
  running: "bg-running",
  queued: "bg-fg-dim",
  ready: "bg-fg-muted",
  failed: "bg-danger",
  done: "bg-ok",
};

const STATUS_PRIORITY: Record<TaskStatus, number> = {
  needs_approval: 0,
  running: 1,
  queued: 2,
  ready: 3,
  failed: 4,
  done: 5,
};

function taskAgentLabel(task: SidebarTaskItem): string {
  return task.agentLabel ?? task.modelLabel ?? "local agent";
}

function matchesQuery(task: SidebarTaskItem, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [task.title, task.id, task.branch ?? "", taskAgentLabel(task), task.modelLabel ?? ""]
    .some((field) => field.toLowerCase().includes(needle));
}

function taskSubline(task: SidebarTaskItem): string {
  const parts: string[] = [task.id];
  if (task.branch) parts.push(task.branch);
  if (typeof task.stepsTotal === "number" && task.stepsTotal > 0) {
    parts.push(`${task.stepsDone ?? 0}/${task.stepsTotal} steps`);
  } else if (task.runStatus) {
    parts.push(task.runStatus.replace(/_/g, " "));
  }
  return parts.join(" · ");
}

export function TaskQueueView({
  tasks,
  activeTaskId,
  filters,
  onFiltersChange,
  onSelectTask,
  onNewTask,
}: TaskQueueViewProps): React.JSX.Element {
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());
  const [bulkNotice, setBulkNotice] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  // ⌘F / Ctrl+F focuses queue search while this view is mounted (Paper hint).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== "f") return;
      event.preventDefault();
      searchRef.current?.focus();
      searchRef.current?.select();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const searched = useMemo(
    () => tasks.filter((t) => matchesQuery(t, filters.q)),
    [tasks, filters.q],
  );

  // Facet counts: each dimension counts over the *other* active filters so
  // numbers stay meaningful while narrowing (standard faceted-search rule).
  const statusCounts = useMemo(() => {
    const counts = new Map<TaskStatus, number>();
    for (const t of searched) {
      if (filters.agent && taskAgentLabel(t) !== filters.agent) continue;
      counts.set(t.status, (counts.get(t.status) ?? 0) + 1);
    }
    return counts;
  }, [searched, filters.agent]);

  const agentOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of searched) {
      if (filters.status && t.status !== filters.status) continue;
      const label = taskAgentLabel(t);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [searched, filters.status]);

  const visible = useMemo(() => {
    const filtered = searched.filter(
      (t) =>
        (!filters.status || t.status === filters.status) &&
        (!filters.agent || taskAgentLabel(t) === filters.agent),
    );
    return [...filtered].sort((a, b) => {
      const byStatus = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
      if (byStatus !== 0) return byStatus;
      const ta = a.updatedAtTs ?? 0;
      const tb = b.updatedAtTs ?? 0;
      if (ta !== tb) return tb - ta;
      return a.id.localeCompare(b.id);
    });
  }, [searched, filters.status, filters.agent]);

  const visibleIds = useMemo(() => visible.map((t) => t.id), [visible]);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));

  const cancellableSelected = useMemo(
    () =>
      tasks.filter(
        (t) => selectedIds.has(t.id) && t.ended !== true && t.status !== "done",
      ),
    [tasks, selectedIds],
  );

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      if (allVisibleSelected) {
        const next = new Set(prev);
        for (const id of visibleIds) next.delete(id);
        return next;
      }
      return new Set([...prev, ...visibleIds]);
    });
  };

  const handleBulkCancel = () => {
    if (bulkBusy || cancellableSelected.length === 0) return;
    setBulkBusy(true);
    setBulkNotice("");
    let ok = 0;
    let failed = 0;
    void Promise.all(
      cancellableSelected.map((t) =>
        cancelAgentTask(t.id).then((res) => {
          if (res.ok) ok += 1;
          else failed += 1;
        }),
      ),
    ).then(() => {
      setBulkBusy(false);
      setSelectedIds(new Set());
      setBulkNotice(
        failed === 0
          ? `Cancelled ${ok} task${ok === 1 ? "" : "s"}.`
          : `Cancelled ${ok}; ${failed} cancel request${failed === 1 ? "" : "s"} rejected.`,
      );
    });
  };

  const hasActiveFilters = filters.q.trim() !== "" || filters.status !== "" || filters.agent !== "";
  const clearFilters = () => onFiltersChange(EMPTY_TASK_QUEUE_FILTERS);

  return (
    <section
      aria-label="Task queue"
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-canvas text-fg"
    >
      <div role="status" aria-live="polite" className="sr-only">
        {bulkNotice}
      </div>

      {/* Header — Paper 25.2 */}
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-4 py-3">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-muted">
            Tasks · Level 1 queue
          </p>
          <h1 className="mt-0.5 text-base font-semibold text-fg">
            Everything your agents are doing — and what needs you
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={onNewTask}>
            Describe a task
          </Button>
          <Button size="sm" variant="primary" onClick={onNewTask}>
            + New task
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        {/* Filter rail — Paper 25.2 left column */}
        <aside
          aria-label="Task filters"
          className="flex max-h-[40%] shrink-0 flex-col gap-3 overflow-y-auto border-b border-border bg-chrome px-3 py-3 md:max-h-none md:w-56 md:border-b-0 md:border-e"
        >
          <div>
            <label htmlFor="task-queue-search" className="sr-only">
              Search tasks
            </label>
            <div className="relative">
              <input
                ref={searchRef}
                id="task-queue-search"
                type="search"
                value={filters.q}
                onChange={(e) => onFiltersChange({ ...filters, q: e.target.value })}
                placeholder="Search tasks…"
                className="w-full rounded-sm border border-border-control bg-surface px-2.5 py-1.5 pe-12 text-xs text-fg placeholder:text-fg-muted focus:border-border-focus focus:outline-none"
              />
              <kbd className="pointer-events-none absolute end-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-fg-muted">
                ⌘F
              </kbd>
            </div>
          </div>

          <fieldset>
            <legend className="mb-1 px-1 font-mono text-[10px] uppercase tracking-wide text-fg-muted">
              Status
            </legend>
            <ul className="space-y-0.5">
              {STATUS_ORDER.map((status) => {
                const count = statusCounts.get(status) ?? 0;
                const active = filters.status === status;
                return (
                  <li key={status}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onFiltersChange({
                          ...filters,
                          status: active ? "" : status,
                        })
                      }
                      className={`flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1 text-start text-xs transition-colors duration-fast ease-state ${
                        active
                          ? "bg-surface-elevated text-fg"
                          : "text-fg-muted hover:bg-surface hover:text-fg"
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} />
                        {STATUS_LABEL[status]}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-fg-muted">{count}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </fieldset>

          {agentOptions.length > 0 ? (
            <fieldset>
              <legend className="mb-1 px-1 font-mono text-[10px] uppercase tracking-wide text-fg-muted">
                Agent
              </legend>
              <ul className="space-y-0.5">
                <li>
                  <button
                    type="button"
                    aria-pressed={filters.agent === ""}
                    onClick={() => onFiltersChange({ ...filters, agent: "" })}
                    className={`flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1 text-start text-xs transition-colors duration-fast ease-state ${
                      filters.agent === ""
                        ? "bg-surface-elevated text-fg"
                        : "text-fg-muted hover:bg-surface hover:text-fg"
                    }`}
                  >
                    <span>All agents</span>
                    <span className="font-mono text-[10px] tabular-nums text-fg-muted">{searched.length}</span>
                  </button>
                </li>
                {agentOptions.map(([label, count]) => {
                  const active = filters.agent === label;
                  return (
                    <li key={label}>
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          onFiltersChange({ ...filters, agent: active ? "" : label })
                        }
                        className={`flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1 text-start text-xs transition-colors duration-fast ease-state ${
                          active
                            ? "bg-surface-elevated text-fg"
                            : "text-fg-muted hover:bg-surface hover:text-fg"
                        }`}
                      >
                        <span className="truncate">{label}</span>
                        <span className="font-mono text-[10px] tabular-nums text-fg-muted">{count}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ) : null}

          <p className="mt-auto hidden px-1 font-mono text-[10px] leading-relaxed text-fg-muted md:block">
            Filters sync to the URL — status, agent, q.
          </p>
        </aside>

        {/* Queue list — Paper 25.2 right column */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {selectedIds.size > 0 ? (
            <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-elevated px-3 py-1.5 text-xs">
              <span className="text-fg-muted">
                {selectedIds.size} selected
                {cancellableSelected.length < selectedIds.size
                  ? ` · ${cancellableSelected.length} cancellable`
                  : ""}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="danger-ghost"
                  disabled={bulkBusy || cancellableSelected.length === 0}
                  onClick={handleBulkCancel}
                >
                  {bulkBusy ? "Cancelling…" : "Cancel selected"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>
                  Clear
                </Button>
              </div>
            </div>
          ) : null}

          <div className="min-h-0 flex-1 overflow-y-auto">
            {tasks.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
                <p className="text-sm text-fg-muted">No tasks in this workspace yet.</p>
                <p className="max-w-sm text-xs text-fg-muted">
                  Describe a task and Keelway will run it through the governed agent loop — plan,
                  approvals, receipts, all on the record.
                </p>
                <Button size="sm" variant="primary" onClick={onNewTask} className="mt-1">
                  + New task
                </Button>
              </div>
            ) : visible.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
                <p className="text-sm text-fg-muted">
                  {hasActiveFilters ? "No tasks match the current filters." : "No tasks to show."}
                </p>
                {hasActiveFilters ? (
                  <Button size="sm" variant="secondary" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : null}
              </div>
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-canvas">
                  <tr className="border-b border-border text-start">
                    <th scope="col" className="w-8 px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label="Select all visible tasks"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        className="accent-[var(--color-accent)]"
                      />
                    </th>
                    <th scope="col" className="px-2 py-2 text-start font-mono text-[10px] font-medium uppercase tracking-wide text-fg-muted">
                      Task
                    </th>
                    <th scope="col" className="hidden w-28 px-2 py-2 text-start font-mono text-[10px] font-medium uppercase tracking-wide text-fg-muted md:table-cell">
                      Agent
                    </th>
                    <th scope="col" className="w-32 px-2 py-2 text-start font-mono text-[10px] font-medium uppercase tracking-wide text-fg-muted">
                      Status
                    </th>
                    <th scope="col" className="w-16 px-3 py-2 text-end font-mono text-[10px] font-medium uppercase tracking-wide text-fg-muted">
                      Age
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((task) => {
                    const isSelected = task.id === activeTaskId;
                    const isChecked = selectedIds.has(task.id);
                    const accent =
                      task.status === "needs_approval"
                        ? "border-s-2 border-s-ochre bg-ochre-subtle/30"
                        : task.status === "failed"
                          ? "border-s-2 border-s-danger bg-danger-subtle/40"
                          : isSelected
                            ? "border-s-2 border-s-accent bg-accent-subtle/30"
                            : "";
                    return (
                      <tr
                        key={task.id}
                        className={`border-b border-border/60 transition-colors duration-fast ease-state hover:bg-surface ${accent}`}
                      >
                        <td className="px-3 py-2 align-top">
                          <input
                            type="checkbox"
                            aria-label={`Select ${task.title}`}
                            checked={isChecked}
                            onChange={() => toggleSelected(task.id)}
                            className="accent-[var(--color-accent)]"
                          />
                        </td>
                        <td className="min-w-0 px-2 py-2 align-top">
                          <button
                            type="button"
                            onClick={() => onSelectTask(task.id)}
                            aria-current={isSelected ? "true" : undefined}
                            className="block w-full min-w-0 text-start"
                          >
                            <span className="line-clamp-1 font-medium text-fg">{task.title}</span>
                            <code
                              dir="ltr"
                              className="unicode-bidi-isolate mt-0.5 block truncate font-mono text-[10px] text-fg-muted"
                            >
                              {taskSubline(task)}
                            </code>
                          </button>
                        </td>
                        <td className="hidden px-2 py-2 align-top md:table-cell">
                          <span className="block truncate font-mono text-[11px] text-fg-muted">
                            {taskAgentLabel(task)}
                          </span>
                        </td>
                        <td className="px-2 py-2 align-top">
                          <SemanticBadge kind={badgeKindForTaskStatus(task.status)} />
                        </td>
                        <td className="px-3 py-2 align-top text-end">
                          <span className="font-mono text-[10px] tabular-nums text-fg-muted">
                            {task.updatedAt}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <footer className="border-t border-border px-3 py-1.5 font-mono text-[10px] text-fg-muted">
            {`End of queue — ${visible.length} of ${tasks.length} task${tasks.length === 1 ? "" : "s"} · filters sync to URL`}
          </footer>
        </div>
      </div>
    </section>
  );
}
