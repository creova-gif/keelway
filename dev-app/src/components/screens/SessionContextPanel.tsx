/**
 * Sessions rail + SESSION CONTEXT panel (Paper 12.13 "Unified workspace").
 *
 * The left rail lists real agent sessions — the same SidebarTaskItem rows the
 * level-1 queue renders — with an accent left border on the selected card.
 * The right panel shows only real session data: changed files from the live
 * diff hunks, the event tape, the plan, and the newest receipt. Every tab has
 * an honest empty state; nothing is previewed or fabricated.
 */
import React, { useMemo, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import type { AgentLoopEvent, AgentPendingApproval } from "@/lib/agentLoopApi";
import type {
  FileDiffHunk,
  P10ApprovalProposal,
  P10ApprovalReceipt,
  SidebarTaskItem,
  StepReceiptItem,
  TaskStatus,
} from "@/lib/types";
import type { PlanStepItem } from "@/components/screens/TasksWorkspace";

/* ================================ Helpers ================================ */

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function formatClock(ms: number): string | null {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  return new Date(ms).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/* ============================ Sessions rail ============================== */

export interface SessionsRailProps {
  sessions: SidebarTaskItem[];
  activeTaskId?: string;
  onSelectSession?: (taskId: string) => void;
}

/** One-line status under a session card — only fields the runtime reports. */
export function sessionStatusLine(task: SidebarTaskItem): string {
  const status: TaskStatus = task.status;
  switch (status) {
    case "needs_approval":
      return "held · P-10 gate";
    case "running": {
      const progress =
        typeof task.stepsTotal === "number" && task.stepsTotal > 0
          ? ` · step ${task.stepsDone ?? "unreported"}/${task.stepsTotal}`
          : "";
      return `running${progress}`;
    }
    case "queued":
      // Persisted-but-not-live sessions read as paused, never running.
      return task.live === false && !task.ended ? "paused" : "queued";
    case "ready":
      return "ready";
    case "failed": {
      const detail =
        task.runStatus && task.runStatus !== "failed" ? ` · ${task.runStatus}` : "";
      return `failed${detail}`;
    }
    case "done":
      return "done";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function SessionsRail({
  sessions,
  activeTaskId,
  onSelectSession,
}: SessionsRailProps): React.JSX.Element {
  return (
    <nav
      aria-label="Runs"
      className="flex w-56 shrink-0 flex-col overflow-hidden border-e border-border bg-surface max-md:hidden"
    >
      <p className="border-b border-border px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
        Runs
      </p>
      <div
        role="listbox"
        aria-label="Workspace runs"
        className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5"
      >
        {sessions.length === 0 ? (
          <EmptyState
            className="px-3 py-8"
            kicker="Runs · 0"
            title="No runs yet"
            body="A run appears here after the first send."
          />
        ) : (
          sessions.map((task) => {
            const isActive = task.id === activeTaskId;
            return (
              <button
                key={task.id}
                type="button"
                role="option"
                aria-selected={isActive}
                title={task.title}
                onClick={() => onSelectSession?.(task.id)}
                className={`flex w-full flex-col gap-1 rounded-xs border-s-2 px-2 py-1.5 text-start transition-colors duration-fast ease-state focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
                  isActive
                    ? "border-s-accent bg-canvas text-fg"
                    : "border-s-transparent text-fg-muted hover:bg-canvas hover:text-fg"
                }`}
              >
                <span className="w-full truncate text-xs font-medium">{task.title}</span>
                <span className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-fg-dim">
                    {sessionStatusLine(task)}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-fg-dim">
                    {task.updatedAt}
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>
    </nav>
  );
}

/* ============================ Session tape =============================== */

/** One row of the real event tape — a timestamped mono line, never synthesized. */
export interface SessionTapeRow {
  id: string;
  /** "HH:MM" from a real timestamp; null when the source carries none. */
  timeLabel: string | null;
  /** Mono tag — mapped event type, receipt kind, "p10.held", or "log". */
  tag: string;
  text: string;
  /** Real sealed tape seq — deep-links to ?view=evidence&seq=N. Candidates
   *  (recordSeqCandidate on undecided gates) are never attached here. */
  recordSeq?: number;
  /** Source payload for the receipt inspector drawer — verbatim JSON only. */
  inspect?: SessionTapeInspect;
}

/** What the T4 receipt inspector can open verbatim — a step receipt, a
 *  P-10 gate (pending proposal or decided receipt), or a live held gate. */
export type SessionTapeInspect =
  | { kind: "step"; item: StepReceiptItem }
  | { kind: "gate"; proposal: P10ApprovalProposal | null; receipt: P10ApprovalReceipt | null }
  | { kind: "liveGate"; approval: AgentPendingApproval };

const TAPE_EVENT_TAG: Record<string, string> = {
  plan_initialized: "plan",
  diff_proposed: "diff",
  approval_requested: "p10.held",
  quorum_approval_requested: "p10.held",
  approval_granted: "p10.ok",
  quorum_fully_approved: "p10.ok",
  approval_auto_granted: "p10.auto",
  approval_denied: "p10.denied",
  policy_denied: "policy.denied",
  emergency_stop_denied: "estop.denied",
  tool_call: "call",
  tool_success: "ok",
  tool_error: "fail",
  task_cancelled: "cancelled",
};

const GATE_REQUEST_TYPES = new Set(["approval_requested", "quorum_approval_requested"]);

function tapeRowFromEvent(ev: AgentLoopEvent, index: number): SessionTapeRow {
  const data = isRecord(ev.data) ? ev.data : {};
  const tool = str(data.tool_name) ?? str(data.tool);
  const args = isRecord(data.arguments) ? data.arguments : {};
  const target =
    str(args.path) ?? str(args.command) ?? str(args.query) ?? str(args.pattern);
  const tag = TAPE_EVENT_TAG[ev.event_type] ?? ev.event_type;
  let text: string;
  switch (ev.event_type) {
    case "plan_initialized":
      text = `${typeof data.step_count === "number" ? data.step_count : "?"} steps planned`;
      break;
    case "diff_proposed": {
      const file = str(data.file_path) ?? "path unreported";
      const added = typeof data.lines_added === "number" ? data.lines_added : "unreported";
      const removed = typeof data.lines_removed === "number" ? data.lines_removed : "unreported";
      text = `${file} +${added} -${removed}`;
      break;
    }
    case "task_cancelled":
      text = str(data.task_id) ?? "task id unreported";
      break;
    case "tool_error":
      text = [tool, str(data.error)].filter(Boolean).join(" — ") || ev.event_type;
      break;
    default:
      text = [tool, target].filter(Boolean).join(" ") || ev.event_type;
  }
  return {
    id: `ev-${index}-${ev.event_type}`,
    timeLabel: formatClock(
      typeof ev.timestamp === "number" ? ev.timestamp * 1000 : Number.NaN,
    ),
    tag,
    text,
  };
}

/**
 * Builds the real session tape: live agent-loop events when a run exists,
 * static step receipts and pending P-10 gates otherwise, plus the session log
 * lines. Rows are appended in source order and capped at `limit`.
 */
export function buildSessionTapeRows(input: {
  liveEvents?: AgentLoopEvent[];
  receipts?: StepReceiptItem[];
  logLines?: string[];
  pendingApproval?: AgentPendingApproval | null;
  pendingProposals?: P10ApprovalProposal[];
  limit?: number;
}): SessionTapeRow[] {
  const rows: SessionTapeRow[] = [];
  const events = input.liveEvents ?? [];
  events.forEach((ev, i) => rows.push(tapeRowFromEvent(ev, i)));

  const pending = input.pendingApproval ?? null;
  if (pending) {
    const alreadyTaped = events.some(
      (ev) =>
        GATE_REQUEST_TYPES.has(ev.event_type) &&
        isRecord(ev.data) &&
        str(ev.data.tool_name) === pending.tool_name,
    );
    if (!alreadyTaped) {
      rows.push({
        id: "pending-held",
        timeLabel: null,
        tag: "p10.held",
        text: pending.tool_name,
        inspect: { kind: "liveGate", approval: pending },
      });
    }
  }

  for (const receipt of input.receipts ?? []) {
    rows.push({
      id: `receipt-${receipt.id}`,
      timeLabel: receipt.timestamp ? formatClock(Date.parse(receipt.timestamp)) : null,
      tag: receipt.kind,
      text: `${receipt.title} · ${receipt.target}`,
      recordSeq: receipt.recordSeq,
      inspect: { kind: "step", item: receipt },
    });
  }

  for (const proposal of input.pendingProposals ?? []) {
    // kind + command/target, not the title — the inline gate card already
    // renders the title verbatim; the tape row stays a compact event line.
    rows.push({
      id: `proposal-${proposal.id}`,
      timeLabel: formatClock(Date.parse(proposal.createdAt)),
      tag: "p10.held",
      text: `${proposal.kind} · ${proposal.command ?? proposal.targetPath ?? proposal.id}`,
      inspect: { kind: "gate", proposal, receipt: null },
    });
  }

  (input.logLines ?? []).forEach((line, i) =>
    rows.push({ id: `log-${i}`, timeLabel: null, tag: "log", text: line }),
  );

  return rows.slice(-(input.limit ?? 24));
}

export interface SessionTapeListProps {
  rows: SessionTapeRow[];
  /** Deep-links a real sealed seq to ?view=evidence&seq=N. */
  onOpenEvidenceSeq?: (seq: number) => void;
  /** Opens the receipt inspector drawer for rows carrying a payload. */
  onInspectRow?: (inspect: SessionTapeInspect) => void;
}

export function SessionTapeList({
  rows,
  onOpenEvidenceSeq,
  onInspectRow,
}: SessionTapeListProps): React.JSX.Element {
  return (
    <ol className="space-y-1 font-mono text-[11px]">
      {rows.map((row) => (
        <li key={row.id} className="flex min-w-0 items-baseline gap-2">
          <span className="w-10 shrink-0 tabular-nums text-fg-dim">
            {row.timeLabel ?? "—"}
          </span>
          <span className="w-16 shrink-0 truncate text-fg-muted">{row.tag}</span>
          {row.inspect && onInspectRow ? (
            <button
              type="button"
              onClick={() => onInspectRow(row.inspect!)}
              className="min-w-0 flex-1 truncate text-start text-fg hover:text-accent hover:underline"
            >
              {row.text}
            </button>
          ) : (
            <span className="min-w-0 flex-1 truncate text-fg">{row.text}</span>
          )}
          {typeof row.recordSeq === "number" ? (
            onOpenEvidenceSeq ? (
              <button
                type="button"
                onClick={() => onOpenEvidenceSeq(row.recordSeq!)}
                className="shrink-0 rounded-xs px-0.5 tabular-nums text-fg-dim hover:text-accent hover:underline"
              >
                {`#${row.recordSeq}`}
              </button>
            ) : (
              <span className="shrink-0 tabular-nums text-fg-dim">{`#${row.recordSeq}`}</span>
            )
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/* ============================ Plan step list ============================= */

/**
 * Numbered plan rows (01/02/03): done steps carry a tick, the first pending
 * step is the held/current diamond, the rest stay open circles.
 */
export function SessionPlanList({ steps }: { steps: PlanStepItem[] }): React.JSX.Element {
  const currentIdx = steps.findIndex((s) => !s.done);
  return (
    <ol className="space-y-1 text-xs">
      {steps.map((step, idx) => {
        const isCurrent = idx === currentIdx;
        return (
          <li key={step.id} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="w-5 shrink-0 font-mono text-[11px] tabular-nums text-fg-dim"
            >
              {String(idx + 1).padStart(2, "0")}
            </span>
            <span
              aria-hidden="true"
              className={`font-mono ${
                step.done ? "text-ok" : isCurrent ? "text-accent" : "text-fg-dim"
              }`}
            >
              {step.done ? "✓" : isCurrent ? "◆" : "○"}
            </span>
            <span className={step.done ? "text-fg-muted" : "text-fg"}>{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

/* ========================= SESSION CONTEXT panel ========================= */

type SessionContextTab = "files" | "activity" | "plan";

const SESSION_CONTEXT_TABS: { value: SessionContextTab; label: string }[] = [
  { value: "files", label: "Files" },
  { value: "activity", label: "Activity" },
  { value: "plan", label: "Plan" },
];

/** Pre-digested newest receipt — rendered verbatim, omitted when absent. */
export interface SessionReceiptSummary {
  seqLabel: string;
  detail: string;
  /** Real sealed tape seq — only present for recorded receipts. */
  recordSeq?: number;
  /** Source payload for the receipt inspector drawer. */
  inspect?: SessionTapeInspect;
}

export interface SessionContextPanelProps {
  /** Real diff hunks (activeHunks) — aggregated per path for the Files tab. */
  hunks: FileDiffHunk[];
  /** Real event-tape rows from buildSessionTapeRows. */
  activity: SessionTapeRow[];
  /** Real plan steps (live run plan or workspace steps). */
  planSteps: PlanStepItem[];
  /** Newest real receipt; the LAST RECEIPT card is omitted when null. */
  lastReceipt: SessionReceiptSummary | null;
  /** Opens the existing Review changes drawer (keep/revert flow untouched). */
  onOpenReview?: () => void;
  /** Deep-links a real sealed seq to ?view=evidence&seq=N. */
  onOpenEvidenceSeq?: (seq: number) => void;
  /** Opens the receipt inspector drawer for a tape/receipt payload. */
  onInspectReceipt?: (inspect: SessionTapeInspect) => void;
}

export function SessionContextPanel({
  hunks,
  activity,
  planSteps,
  lastReceipt,
  onOpenReview,
  onOpenEvidenceSeq,
  onInspectReceipt,
}: SessionContextPanelProps): React.JSX.Element {
  const [tab, setTab] = useState<SessionContextTab>("files");

  const fileRows = useMemo(() => {
    const byPath = new Map<string, { path: string; adds: number; dels: number; addsPartial: boolean; delsPartial: boolean }>();
    for (const hunk of hunks) {
      const row = byPath.get(hunk.path) ?? { path: hunk.path, adds: 0, dels: 0, addsPartial: false, delsPartial: false };
      row.adds += hunk.additions ?? 0;
      row.dels += hunk.deletions ?? 0;
      if (hunk.additions == null) row.addsPartial = true;
      if (hunk.deletions == null) row.delsPartial = true;
      byPath.set(hunk.path, row);
    }
    return [...byPath.values()];
  }, [hunks]);

  // When nothing at all is recorded, one composed statement replaces three
  // disconnected per-tab zero-lines. Per-tab empties stay once any source
  // has data — then each tab's emptiness is itself information. Log-only
  // tapes (runtime noise, not agent work) still count as empty — the Logs
  // drawer keeps those lines.
  const contextEmpty =
    fileRows.length === 0 &&
    planSteps.length === 0 &&
    activity.every((row) => row.tag === "log");

  return (
    <aside
      aria-label="Run context"
      className="flex w-inspector shrink-0 flex-col overflow-hidden border-s border-border bg-surface max-md:hidden"
    >
      <p className="border-b border-border px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
        Session context
      </p>

      {contextEmpty ? (
        <EmptyState
          className="m-3"
          kicker="Session context"
          title="No run context yet"
          body="Changed files, the event tape, and the plan appear here as the agent works."
        />
      ) : (
      <Tabs.Root
        value={tab}
        onValueChange={(v) => setTab(v as SessionContextTab)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <Tabs.List
          aria-label="Run context tabs"
          className="flex items-center gap-1 border-b border-border px-2 py-1"
        >
          {SESSION_CONTEXT_TABS.map((t) => (
            <Tabs.Trigger
              key={t.value}
              value={t.value}
              className="rounded-xs px-2.5 py-1 text-xs font-medium text-fg-muted data-[state=active]:bg-surface-elevated data-[state=active]:text-fg"
            >
              {t.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content value="files" className="min-h-0 flex-1 overflow-y-auto p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim">
              {`Changed · ${fileRows.length}`}
            </p>
            {onOpenReview ? (
              <Button size="sm" variant="ghost" onClick={onOpenReview}>
                Review diffs
              </Button>
            ) : null}
          </div>
          {fileRows.length === 0 ? (
            <p className="mt-3 text-xs text-fg-muted">No files changed yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-border">
              {fileRows.map((row) => (
                <li
                  key={row.path}
                  className="flex items-center justify-between gap-2 py-1.5 text-xs"
                >
                  <code
                    dir="ltr"
                    className="unicode-bidi-isolate min-w-0 truncate font-mono text-fg"
                  >
                    {row.path}
                  </code>
                  <span className="shrink-0 font-mono tabular-nums text-fg-muted">
                    <span className="text-ok">{`+${row.adds}${row.addsPartial ? " (partial)" : ""}`}</span>{" "}
                    <span className="text-danger">{`-${row.dels}${row.delsPartial ? " (partial)" : ""}`}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Tabs.Content>

        <Tabs.Content value="activity" className="min-h-0 flex-1 overflow-y-auto p-3">
          {activity.length === 0 ? (
            <p className="text-xs text-fg-muted">No events recorded.</p>
          ) : (
            <SessionTapeList
              rows={activity}
              onOpenEvidenceSeq={onOpenEvidenceSeq}
              onInspectRow={onInspectReceipt}
            />
          )}
        </Tabs.Content>

        <Tabs.Content value="plan" className="min-h-0 flex-1 overflow-y-auto p-3">
          {planSteps.length === 0 ? (
            <p className="text-xs text-fg-muted">No plan yet.</p>
          ) : (
            <SessionPlanList steps={planSteps} />
          )}
        </Tabs.Content>
      </Tabs.Root>
      )}

      {lastReceipt ? (
        <div className="border-t border-border p-3" data-testid="session-last-receipt">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim">
            Last receipt
          </p>
          <div className="mt-1.5 rounded-sm border border-border bg-canvas px-2.5 py-2">
            <div className="flex items-center justify-between gap-2">
              {typeof lastReceipt.recordSeq === "number" && onOpenEvidenceSeq ? (
                <button
                  type="button"
                  onClick={() => onOpenEvidenceSeq(lastReceipt.recordSeq!)}
                  className="min-w-0 truncate font-mono text-[11px] text-fg hover:text-accent hover:underline"
                >
                  <code dir="ltr" className="unicode-bidi-isolate">
                    {lastReceipt.seqLabel}
                  </code>
                </button>
              ) : (
                <code
                  dir="ltr"
                  className="unicode-bidi-isolate block min-w-0 truncate font-mono text-[11px] text-fg"
                >
                  {lastReceipt.seqLabel}
                </code>
              )}
              {lastReceipt.inspect && onInspectReceipt ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onInspectReceipt(lastReceipt.inspect!)}
                >
                  Inspect
                </Button>
              ) : null}
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] text-fg-muted">
              {lastReceipt.detail}
            </p>
          </div>
        </div>
      ) : null}
    </aside>
  );
}
