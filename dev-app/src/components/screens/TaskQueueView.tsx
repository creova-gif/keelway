import React, { useMemo, useRef, useState } from "react";
import { CalloutBanner } from "@/components/ui/CalloutBanner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar, SearchField } from "@/components/ui/FilterBar";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import type { SidebarTaskItem, TaskStatus } from "@/lib/types";

/* ==========================================================================
   Task Queue — Level-1 operational surface (NO_CODE_TASKS_V2 §2, artboard 25.2)
   --------------------------------------------------------------------------
   Searchable/filterable list of every task across agents. Selecting a row
   opens the Level-2 TasksWorkspace. Filter state is owned by App.tsx and
   serialized to URL params (task_status/task_agent/task_priority/task_q) so
   queue views are shareable.

   Honest-state rules (§5): rows show only fields the runtime actually
   reports — agent/priority columns and filters appear only when at least
   one task carries the field. Offline renders read-only with disabled
   actions; nothing claims work will "resume" unless the runtime queued it.
   ========================================================================== */

export interface TaskQueueFilters {
  /** Comma-joined TaskStatus values; empty string = all statuses. */
  status: string;
  agent: string;
  priority: string;
  branch: string;
  q: string;
}

export const EMPTY_TASK_QUEUE_FILTERS: TaskQueueFilters = {
  status: "",
  agent: "",
  priority: "",
  branch: "",
  q: "",
};

export interface TaskQueueViewProps {
  tasks: SidebarTaskItem[];
  activeTaskId?: string;
  onSelectTask: (id: string) => void;
  onNewTask?: () => void;
  /** Read-only mode when the local runtime is unreachable. */
  offline?: boolean;
  filters: TaskQueueFilters;
  onFiltersChange: (next: TaskQueueFilters) => void;
  /** Pending P-10 gate count — shows the Approvals queue entry point. */
  approvalsCount?: number;
  onOpenApprovals?: () => void;
  /** Shell direction A: suggested once >3 sessions run — opens the ⌘⇧O fleet overlay. */
  onOpenFleet?: () => void;
}

const ALL_STATUSES: TaskStatus[] = [
  "needs_approval",
  "running",
  "queued",
  "ready",
  "failed",
  "done",
];

export const STATUS_BADGE_KIND: Record<TaskStatus, "needs-approval" | "running" | "queued" | "ready" | "failed" | "done"> = {
  needs_approval: "needs-approval",
  running: "running",
  queued: "queued",
  ready: "ready",
  failed: "failed",
  done: "done",
};

/** Attention-first ordering: gates and live work sort above history. */
export const STATUS_RANK: Record<TaskStatus, number> = {
  needs_approval: 0,
  running: 1,
  queued: 2,
  ready: 3,
  failed: 4,
  done: 5,
};

/** U6 attention triage (Antigravity inbox / Devin board): the queue groups by
 *  attention state, never recency. Groups render only with real members —
 *  an empty group is never fabricated. */
const ATTENTION_GROUPS: { id: string; label: string; statuses: TaskStatus[] }[] = [
  { id: "needs-you", label: "Needs you", statuses: ["needs_approval", "failed"] },
  { id: "working", label: "Working", statuses: ["running"] },
  { id: "queued", label: "Queued", statuses: ["queued", "ready"] },
  { id: "done", label: "Done", statuses: ["done"] },
];

/** Group index per status — the queue sorts group-first so the rendered DOM
 *  order always equals the roving-index order (focus stays consistent). */
const GROUP_RANK: Record<TaskStatus, number> = {
  needs_approval: 0,
  failed: 0,
  running: 1,
  queued: 2,
  ready: 2,
  done: 3,
};

const PRIORITY_RANK: Record<string, number> = { P1: 0, P2: 1, P3: 2 };

function statusLabel(status: TaskStatus): string {
  return status === "needs_approval" ? "needs approval" : status;
}

export function TaskQueueView({
  tasks,
  activeTaskId,
  onSelectTask,
  onNewTask,
  offline = false,
  filters,
  onFiltersChange,
  approvalsCount = 0,
  onOpenApprovals,
  onOpenFleet,
}: TaskQueueViewProps): React.JSX.Element {
  const listRef = useRef<HTMLUListElement | null>(null);
  const [focusedIndex, setFocusedIndex] = useState(-1);

  const activeStatuses = useMemo(
    () => new Set(filters.status.split(",").filter((s): s is TaskStatus => (ALL_STATUSES as string[]).includes(s))),
    [filters.status],
  );

  const agentOptions = useMemo(
    () => Array.from(new Set(tasks.map((t) => t.agentLabel).filter((v): v is string => Boolean(v)))).sort(),
    [tasks],
  );
  const priorityOptions = useMemo(
    () =>
      Array.from(
        new Set(tasks.map((t) => t.priority).filter((v): v is NonNullable<typeof v> => Boolean(v))),
      ).sort((a, b) => (PRIORITY_RANK[a] ?? 9) - (PRIORITY_RANK[b] ?? 9)),
    [tasks],
  );
  const branchOptions = useMemo(
    () => Array.from(new Set(tasks.map((t) => t.branch).filter((v): v is string => Boolean(v)))).sort(),
    [tasks],
  );

  const visible = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return tasks
      .filter((t) => activeStatuses.size === 0 || activeStatuses.has(t.status))
      .filter((t) => !filters.agent || t.agentLabel === filters.agent)
      .filter((t) => !filters.priority || t.priority === filters.priority)
      .filter((t) => !filters.branch || t.branch === filters.branch)
      .filter(
        (t) =>
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q) ||
          (t.branch ?? "").toLowerCase().includes(q) ||
          (t.modelLabel ?? "").toLowerCase().includes(q) ||
          (t.agentLabel ?? "").toLowerCase().includes(q),
      )
      .slice()
      .sort(
        (a, b) =>
          GROUP_RANK[a.status] - GROUP_RANK[b.status] ||
          STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
          (PRIORITY_RANK[a.priority ?? ""] ?? 9) - (PRIORITY_RANK[b.priority ?? ""] ?? 9),
      );
  }, [tasks, activeStatuses, filters.agent, filters.priority, filters.branch, filters.q]);

  const toggleStatus = (status: TaskStatus) => {
    // Empty selection means "all" — seed from the full set so unchecking one
    // box subtracts rather than collapsing the filter to just that status.
    const next = new Set<TaskStatus>(activeStatuses.size === 0 ? ALL_STATUSES : activeStatuses);
    if (next.has(status)) next.delete(status);
    else next.add(status);
    const joined = ALL_STATUSES.filter((s) => next.has(s)).join(",");
    // A full selection is equivalent to "all" — keep the param absent.
    onFiltersChange({ ...filters, status: next.size === ALL_STATUSES.length ? "" : joined });
  };

  const setFilter = (patch: Partial<TaskQueueFilters>) => onFiltersChange({ ...filters, ...patch });

  const handleListKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "j" || event.key === "ArrowDown") {
      event.preventDefault();
      setFocusedIndex((i) => Math.min(i + 1, visible.length - 1));
    } else if (event.key === "k" || event.key === "ArrowUp") {
      event.preventDefault();
      setFocusedIndex((i) => Math.max(i - 1, 0));
    } else if (event.key === "Enter" && focusedIndex >= 0 && visible[focusedIndex]) {
      event.preventDefault();
      onSelectTask(visible[focusedIndex]!.id);
    } else if (event.key === "Escape") {
      setFocusedIndex(-1);
      listRef.current?.blur();
    }
  };

  React.useEffect(() => {
    if (focusedIndex >= 0) {
      listRef.current
        ?.querySelectorAll<HTMLElement>('[role="option"]')
        [focusedIndex]?.focus();
    }
  }, [focusedIndex]);

  const filterActive =
    filters.status.length > 0 || filters.agent.length > 0 || filters.priority.length > 0 || filters.q.trim().length > 0;

  const groups = useMemo(
    () =>
      ATTENTION_GROUPS.map((g) => ({
        ...g,
        tasks: visible.filter((t) => g.statuses.includes(t.status)),
      })).filter((g) => g.tasks.length > 0),
    [visible],
  );

  return (
    <div className="flex h-full min-h-0 flex-col" data-task-queue-view="true">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim">
            Queue
          </p>
          <h1 className="text-base font-semibold text-fg">Runs</h1>
          <p className="mt-0.5 font-mono text-[11px] text-fg-dim">
            {tasks.length > 0
              ? `${visible.length} of ${tasks.length} run${tasks.length === 1 ? "" : "s"}`
              : "No runs"}
            {offline ? " · offline — read-only" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenFleet && tasks.filter((t) => t.status === "running").length > 3 ? (
            <Button
              size="sm"
              variant="ghost"
              shortcutHint="⌘⇧O"
              title="More than 3 sessions running — the fleet overlay triages them attention-first"
              onClick={onOpenFleet}
            >
              Fleet
            </Button>
          ) : null}
          {onOpenApprovals ? (
            <Button size="sm" variant="secondary" onClick={onOpenApprovals} disabled={offline}>
              Approvals{approvalsCount > 0 ? ` (${approvalsCount})` : ""}
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" shortcutHint="⌘F" onClick={() => document.getElementById("task-queue-search")?.focus()}>
            Search
          </Button>
          {onNewTask ? (
            <Button size="sm" variant="primary" onClick={onNewTask} disabled={offline}>
              New run
            </Button>
          ) : null}
        </div>
      </header>

      {offline ? (
        <CalloutBanner
          variant="runtime-unreachable"
          title="Local runtime unreachable"
          description="The queue is read-only. Tasks resume only if the runtime actually queued them — nothing here claims otherwise."
          className="mx-5 mt-3"
        />
      ) : null}

      <div className="flex min-h-0 flex-1">
        {tasks.length > 0 ? (
        <aside
          aria-label="Run filters"
          className="w-52 shrink-0 space-y-4 overflow-y-auto border-r border-border px-4 py-4"
        >
          <fieldset>
            <legend className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim">
              Status
            </legend>
            <div className="mt-1.5 space-y-1">
              {ALL_STATUSES.map((status) => (
                <label key={status} className="flex cursor-pointer items-center gap-2 text-xs text-fg">
                  <input
                    type="checkbox"
                    checked={activeStatuses.size === 0 || activeStatuses.has(status)}
                    onChange={() => toggleStatus(status)}
                    className="accent-accent"
                  />
                  <span>{statusLabel(status)}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {agentOptions.length > 0 ? (
            <label className="block">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim">
                Agent
              </span>
              <select
                value={filters.agent}
                onChange={(e) => setFilter({ agent: e.target.value })}
                className="mt-1 w-full rounded-sm border border-control bg-surface px-2 py-1 text-xs text-fg"
              >
                <option value="">All agents</option>
                {agentOptions.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </label>
          ) : null}

          {priorityOptions.length > 0 ? (
            <label className="block">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim">
                Priority
              </span>
              <select
                value={filters.priority}
                onChange={(e) => setFilter({ priority: e.target.value })}
                className="mt-1 w-full rounded-sm border border-control bg-surface px-2 py-1 text-xs text-fg"
              >
                <option value="">All priorities</option>
                {priorityOptions.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>
          ) : null}

          {branchOptions.length > 1 ? (
            <label className="block">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim">
                Workspace / branch
              </span>
              <select
                value={filters.branch}
                onChange={(e) => setFilter({ branch: e.target.value })}
                className="mt-1 w-full rounded-sm border border-control bg-surface px-2 py-1 text-xs text-fg"
              >
                <option value="">All branches</option>
                {branchOptions.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </label>
          ) : null}
        </aside>
        ) : null}

        <section aria-label="Run list" className="flex min-w-0 flex-1 flex-col">
          {tasks.length > 0 ? (
            <FilterBar className="border-b border-border px-5 py-3">
              <SearchField
                label="Search runs"
                labelClassName="sr-only"
                id="task-queue-search"
                placeholder="Search title, ID, agent, branch…"
                value={filters.q}
                onChange={(e) => setFilter({ q: e.target.value })}
                disabled={offline}
                className="w-full max-w-sm"
              />
              {filterActive ? (
                <Button size="sm" variant="ghost" onClick={() => onFiltersChange({ status: "", agent: "", priority: "", branch: "", q: "" })}>
                  Clear filters
                </Button>
              ) : null}
            </FilterBar>
          ) : null}

          {visible.length === 0 ? (
            <EmptyState
              className="flex-1"
              kicker={tasks.length === 0 ? "Queue · 0" : "Filtered · 0"}
              title={tasks.length === 0 ? "No runs yet" : "No runs match these filters"}
              body={
                tasks.length === 0
                  ? "Describe an outcome and the planner will propose steps — or start a run manually."
                  : "Adjust the status, agent, or search filters to widen the queue."
              }
              action={
                tasks.length === 0 && onNewTask ? (
                  <Button size="sm" variant="secondary" onClick={onNewTask} disabled={offline}>
                    Describe a run
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul
              ref={listRef}
              role="listbox"
              aria-label="Runs"
              tabIndex={0}
              onKeyDown={handleListKeyDown}
              className="min-h-0 flex-1 overflow-y-auto p-3"
            >
              {groups.map((group) => (
                <li key={group.id} role="presentation">
                  <p
                    className="px-1 pb-1 pt-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim first:pt-0"
                    aria-hidden="true"
                  >
                    {`${group.label} · ${group.tasks.length}`}
                  </p>
                  <ul role="group" aria-label={`${group.label} — ${group.tasks.length}`}>
                    {group.tasks.map((task) => {
                      const index = visible.indexOf(task);
                      const isAttention = task.status === "needs_approval" || task.status === "failed";
                      const isFocused = index === focusedIndex;
                      return (
                        <li key={task.id} role="presentation">
                          <button
                      type="button"
                      role="option"
                      aria-selected={task.id === activeTaskId}
                      data-focused={isFocused || undefined}
                      onClick={() => onSelectTask(task.id)}
                      onFocus={() => setFocusedIndex(index)}
                      disabled={offline}
                      className={`mb-1.5 flex w-full items-center gap-3 rounded-sm border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        isAttention
                          ? "border-l-2 border-l-accent border-border bg-surface"
                          : "border-border bg-canvas hover:bg-surface"
                      } ${isFocused ? "ring-1 ring-accent" : ""} ${
                        task.id === activeTaskId ? "border-accent/50" : ""
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium text-fg">{task.title}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-fg-dim">
                          {task.agentLabel ? <span>{task.agentLabel}</span> : null}
                          {!task.agentLabel && task.modelLabel ? <span>{task.modelLabel}</span> : null}
                          {task.priority ? <span className="font-mono">{task.priority}</span> : null}
                          {task.branch ? <code className="font-mono">{task.branch}</code> : null}
                          <span>{task.updatedAt}</span>
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {task.receiptSealed ? (
                          <span className="font-mono text-[11px] text-ok" title="Receipt chain sealed">
                            chain ✓
                          </span>
                        ) : null}
                        {task.pendingApprovalId ? (
                          <span className="font-mono text-[11px] text-accent">gate pending</span>
                        ) : null}
                        <SemanticBadge kind={STATUS_BADGE_KIND[task.status]} bare />
                        {task.status === "running" ? (
                          <SemanticBadge kind="locked" bare />
                        ) : null}
                      </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <footer className="border-t border-border px-5 py-2 font-mono text-[11px] text-fg-dim">
        j/k move · Enter open · ⌘F search · Esc clear
      </footer>
    </div>
  );
}
