import React, { useEffect, useId, useRef, useState } from "react";
import { fetchAuditEntries } from "@/lib/api";
import type { RecordLedgerEntry, SidebarTaskItem } from "@/lib/types";

const DENIAL_ACTION_MARKER = /denied|rejected|blocked|refused/i;
const DENIAL_ROW_LIMIT = 4;

export function isDenialEntry(entry: RecordLedgerEntry): boolean {
  return entry.outcome === "denied" || DENIAL_ACTION_MARKER.test(entry.action);
}

export interface InboxPopoverProps {
  tasks: SidebarTaskItem[];
  onSelectTask?: (taskId: string) => void;
  onJumpToApprovalHeading?: (taskId?: string) => void;
  /** Opens the Evidence destination — a real tape seq deep-selects the row. */
  onOpenRecord?: (seq?: number) => void;
  fetchAuditEntriesFn?: () => Promise<RecordLedgerEntry[]>;
}

export function InboxPopover({
  tasks,
  onSelectTask,
  onJumpToApprovalHeading,
  onOpenRecord,
  fetchAuditEntriesFn = fetchAuditEntries,
}: InboxPopoverProps): React.JSX.Element {
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [denials, setDenials] = useState<RecordLedgerEntry[] | null>(null);
  const [denialsError, setDenialsError] = useState(false);

  const pendingApprovals = tasks.filter((t) => t.status === "needs_approval");
  const runOutcomes = tasks.filter((t) => t.status === "done" || t.status === "failed");
  const unreadCount = pendingApprovals.length;

  useEffect(() => {
    // denialsError intentionally absent from the skip-guard — a failed fetch
    // must not latch; reopening the popover retries the Record endpoint.
    if (!open || denials !== null) return;
    if (denialsError) setDenialsError(false);
    let mounted = true;
    fetchAuditEntriesFn()
      .then((entries) => {
        if (!mounted) return;
        setDenials(
          entries
            .filter(isDenialEntry)
            .sort((a, b) => (b.seq ?? -1) - (a.seq ?? -1))
            .slice(0, DENIAL_ROW_LIMIT),
        );
      })
      .catch(() => {
        if (mounted) setDenialsError(true);
      });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- denialsError re-arms
    // the effect only via the `open` toggle; listing it would refetch in a loop.
  }, [open, denials, fetchAuditEntriesFn]);

  useEffect(() => {
    if (!open) return;
    const closeWithFocusReturn = () => {
      // Restore focus to the trigger only when it sat inside the panel —
      // closes that navigate elsewhere keep their destination focus.
      const active = document.activeElement;
      setOpen(false);
      if (active instanceof Node && panelRef.current?.contains(active)) {
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && event.target instanceof Node && !rootRef.current.contains(event.target)) {
        closeWithFocusReturn();
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeWithFocusReturn();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        ref={triggerRef}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={unreadCount > 0 ? `Inbox — ${unreadCount} pending approval${unreadCount === 1 ? "" : "s"}` : "Inbox — nothing pending"}
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex items-center gap-1.5 rounded-xs px-1.5 py-0.5 font-mono text-[11px] font-semibold text-fg-muted hover:bg-surface hover:text-fg focus:outline-none focus-visible:underline"
      >
        Inbox
        {unreadCount > 0 ? (
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ochre" />
        ) : null}
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-label="Inbox — what needs you"
          className="absolute start-0 top-full z-popover mt-1 w-80 max-w-[calc(100vw-2rem)] rounded-md border border-border-strong bg-chrome text-xs text-fg shadow-modal"
        >
          <div className="border-b border-border px-3 py-2">
            <span className="font-semibold text-fg">Inbox — what needs you</span>
          </div>
          {pendingApprovals.length === 0 && runOutcomes.length === 0 && (denials ?? []).length === 0 ? (
            <p className="px-3 py-3 text-fg-muted">
              Nothing needs you — no pending gates, finished runs, or denied actions on the tape.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {pendingApprovals.map((task) => (
                <li key={`approval-${task.id}`} className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-ochre" />
                      <span className="truncate font-semibold text-fg">{`P-10 · ${task.title}`}</span>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-fg-muted">
                      {task.branch ? `${task.branch} · ` : ""}human gate — never auto-approved
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTask?.(task.id);
                      onJumpToApprovalHeading?.(task.id);
                      setOpen(false);
                    }}
                    className="shrink-0 rounded-xs border border-ochre/60 px-2 py-0.5 font-mono text-[11px] font-semibold text-ochre hover:bg-ochre-subtle"
                  >
                    Review
                  </button>
                </li>
              ))}
              {runOutcomes.map((task) => (
                <li key={`run-${task.id}`} className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${task.status === "done" ? "bg-ok" : "bg-danger"}`}
                      />
                      <span className="truncate font-semibold text-fg">
                        {`${task.status === "done" ? "Run finished" : "Run failed"} — ${task.title}`}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-fg-muted">
                      {task.modelLabel ? `${task.modelLabel} · ` : ""}{task.updatedAt}
                    </p>
                  </div>
                </li>
              ))}
              {runOutcomes.length > 0 && onOpenRecord ? (
                <li className="flex justify-end px-3 py-2">
                  <button
                    type="button"
                    title="Open the latest tape record in Evidence"
                    onClick={() => {
                      onOpenRecord();
                      setOpen(false);
                    }}
                    className="rounded-xs px-1.5 py-0.5 font-mono text-[11px] font-semibold text-fg-muted hover:bg-canvas hover:text-fg"
                  >
                    Latest tape →
                  </button>
                </li>
              ) : null}
            </ul>
          )}
          {denials && denials.length > 0 ? (
            <div className="border-t border-border">
              <div className="px-3 pt-2 font-mono text-[11px] uppercase tracking-wide text-fg-muted">
                Security events — from the Record
              </div>
              <ul className="divide-y divide-border">
                {denials.map((entry) => (
                  <li key={`denial-${entry.seq ?? entry.hash}`} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-danger" />
                        <span className="truncate font-semibold text-fg">{`${entry.action} — ${entry.target}`}</span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-fg-muted">
                        {`Record ${entry.seq !== null ? `#${entry.seq}` : "unreported"} · ${entry.actorLabel} · ${entry.timestampEt}`}
                      </p>
                    </div>
                    {onOpenRecord ? (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenRecord(entry.seq ?? undefined);
                          setOpen(false);
                        }}
                        className="shrink-0 rounded-xs px-1.5 py-0.5 font-mono text-[11px] font-semibold text-fg-muted hover:bg-canvas hover:text-fg"
                      >
                        Tape ↗
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : denialsError ? (
            <p className="border-t border-border px-3 py-2 text-[11px] text-fg-muted">
              Security events unavailable — Record endpoint unreachable.
            </p>
          ) : null}
          <p className="border-t border-border px-3 py-2 text-[11px] text-fg-muted">
            Gates, run outcomes, and denied actions land here.
          </p>
        </div>
      ) : null}
    </div>
  );
}
