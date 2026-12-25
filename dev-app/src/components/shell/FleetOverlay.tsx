import React, { useMemo } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/Button";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { STATUS_BADGE_KIND, STATUS_RANK } from "@/components/screens/TaskQueueView";
import type { SidebarTaskItem } from "@/lib/types";

export interface FleetOverlayProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tasks: SidebarTaskItem[];
  onSelectTask: (taskId: string) => void;
}

/** Shell direction A, build order (2): the Direction-B fleet table as an
 *  overlay mode (⌘⇧O) — every session across the fleet, attention-first.
 *  Rows carry only real fields; a task with no branch shows none. */
export function FleetOverlay({
  open,
  onOpenChange,
  tasks,
  onSelectTask,
}: FleetOverlayProps): React.JSX.Element {
  const rows = useMemo(
    () =>
      [...tasks].sort(
        (a, b) =>
          STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
          (b.updatedAtTs ?? 0) - (a.updatedAtTs ?? 0),
      ),
    [tasks],
  );
  const attentionCount = tasks.filter((t) => t.status === "needs_approval").length;
  const runningCount = tasks.filter((t) => t.status === "running").length;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="kw-fade-in fixed inset-0 z-overlay bg-black/60" />
        <Dialog.Content
          aria-label="Fleet — all sessions"
          className="kw-fade-in fixed left-1/2 top-[12vh] z-modal flex max-h-[76vh] w-[min(44rem,92vw)] -translate-x-1/2 flex-col overflow-hidden rounded-md border border-border-strong bg-surface text-fg shadow-modal"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border bg-chrome px-4 py-3">
            <div className="min-w-0">
              <Dialog.Title className="font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-muted">
                Fleet
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-xs text-fg-muted">
                {rows.length === 0
                  ? "No sessions."
                  : [
                      attentionCount > 0 ? `${attentionCount} need${attentionCount === 1 ? "s" : ""} you` : null,
                      runningCount > 0 ? `${runningCount} running` : null,
                      `${rows.length} total`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button size="sm" variant="ghost" aria-label="Close fleet overlay" className="shrink-0">
                <span aria-hidden="true" className="font-mono text-[10px]">esc</span>
              </Button>
            </Dialog.Close>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {rows.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  kicker="Fleet"
                  title="No sessions"
                  body="Runs appear here as soon as the runtime reports them."
                />
              </div>
            ) : (
              <ul role="list" className="divide-y divide-border">
                {rows.map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectTask(task.id);
                        onOpenChange(false);
                      }}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-start hover:bg-surface-elevated"
                    >
                      <span className="min-w-0 flex-1 truncate text-xs font-medium text-fg">
                        {task.title}
                      </span>
                      {task.branch ? (
                        <code
                          dir="ltr"
                          className="unicode-bidi-isolate hidden max-w-40 truncate font-mono text-[10px] text-fg-muted sm:block"
                        >
                          {task.branch}
                        </code>
                      ) : null}
                      {task.stepsTotal ? (
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-fg-dim">
                          {`${task.stepsDone ?? 0}/${task.stepsTotal}`}
                        </span>
                      ) : null}
                      <SemanticBadge kind={STATUS_BADGE_KIND[task.status]} bare />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="shrink-0 border-t border-border px-4 py-2 font-mono text-[10px] text-fg-dim">
            ⌘⇧O toggles · enter opens the session
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
