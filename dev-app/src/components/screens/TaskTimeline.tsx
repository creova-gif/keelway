/**
 * Receipt-joined timeline renderer (IMPLEMENTATION_TRACEABILITY §3-4).
 *
 * Canonical chronological layout for a live agent run: conversation
 * messages, the plan, P-10 approval gates (interactive cards inline at the
 * moment they were requested), tool receipts, and lifecycle/gate events —
 * all merged by `buildTaskTimeline` in lib/taskTimeline.ts.
 */
import React, { useMemo, useState } from "react";
import { SemanticBadge, type SemanticBadgeKind } from "@/components/ui/SemanticBadge";
import type { TaskTimelineEntry } from "@/lib/taskTimeline";
import type { P10ApprovalProposal, StepReceiptItem } from "@/lib/types";

export function resolveStepBadgeKind(item: StepReceiptItem): SemanticBadgeKind {
  if (item.status === "running") return "running";
  if (item.status === "unreported") return "unmeasured";
  if (item.kind === "read" || item.kind === "searched" || item.kind === "edited") {
    return "ready";
  }
  if (item.exitCode === 0 || (item.exitCode === undefined && item.status === "passed")) {
    return "passed";
  }
  if ((typeof item.exitCode === "number" && item.exitCode !== 0) || item.status === "failed") {
    return "failed";
  }
  return "ready";
}

export interface StepReceiptRowProps {
  item: StepReceiptItem;
  /** T4 — opens the step-receipt inspector drawer from the expanded row. */
  onInspect?: (item: StepReceiptItem) => void;
  /** T4 — deep-links a real sealed seq to ?view=evidence&seq=N. */
  onOpenEvidenceSeq?: (seq: number) => void;
}

export function StepReceiptRow({
  item,
  onInspect,
  onOpenEvidenceSeq,
}: StepReceiptRowProps): React.JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const badgeKind = resolveStepBadgeKind(item);

  return (
    <div
      data-testid={`step-receipt-${item.id}`}
      className="rounded-sm border border-border bg-surface text-xs"
    >
      <div className="flex min-h-row items-stretch">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 px-2.5 py-1 text-start hover:bg-surface-elevated"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className="font-mono text-[11px] text-fg-dim">
              {expanded ? "▾" : "▸"}
            </span>
            <span className="font-medium text-fg">{item.title}</span>
            <code dir="ltr" className="unicode-bidi-isolate truncate font-mono text-fg-muted">
              {item.target}
            </code>
          </div>
          {typeof item.exitCode === "number" ? (
            <span className="shrink-0 font-mono tabular-nums text-fg-dim">{`exit ${item.exitCode}`}</span>
          ) : null}
        </button>
        <div className="flex shrink-0 items-center gap-2 pe-2.5">
          {typeof item.recordSeq === "number" ? (
            onOpenEvidenceSeq ? (
              <button
                type="button"
                aria-label={`Open Record #${item.recordSeq} in Evidence`}
                onClick={() => onOpenEvidenceSeq(item.recordSeq!)}
                title={`Open Record #${item.recordSeq} in Evidence`}
                className="rounded-xs px-0.5 font-mono tabular-nums text-fg-dim hover:text-accent hover:underline"
              >
                {`#${item.recordSeq}`}
              </button>
            ) : (
              <span className="font-mono tabular-nums text-fg-dim">{`#${item.recordSeq}`}</span>
            )
          ) : null}
          <SemanticBadge kind={badgeKind} bare />
        </div>
      </div>
      {expanded ? (
        <div className="border-t border-border bg-code p-2.5 font-mono text-code text-fg-muted">
          {onInspect ? (
            <div className="mb-2 flex justify-end">
              <button
                type="button"
                onClick={() => onInspect(item)}
                className="rounded-xs border border-border px-1.5 py-0.5 font-sans text-[11px] text-fg-muted hover:border-border-focus hover:text-accent"
              >
                Inspect receipt ↗
              </button>
            </div>
          ) : null}
          <pre className="whitespace-pre-wrap break-words">
            {item.output ?? item.detail ?? "No output captured for this step."}
          </pre>
        </div>
      ) : null}
    </div>
  );
}

function formatEntryTime(ts: number): string | null {
  if (!ts || !Number.isFinite(ts)) return null;
  return new Date(ts).toLocaleTimeString(undefined, { hour12: false });
}

const TONE_TEXT: Record<"ok" | "warn" | "danger" | "info", string> = {
  ok: "text-ok",
  warn: "text-warning",
  danger: "text-danger",
  info: "text-fg-muted",
};

const TONE_MARK: Record<"ok" | "warn" | "danger" | "info", string> = {
  ok: "✓",
  warn: "!",
  danger: "✕",
  info: "·",
};

function TimelinePlanBlock({
  steps,
  pendingApprovalCount,
}: {
  steps: { id: string; description: string; observation?: string | null; done: boolean }[];
  pendingApprovalCount: number;
}): React.JSX.Element {
  const doneCount = steps.filter((s) => s.done).length;
  const [expanded, setExpanded] = useState(() => pendingApprovalCount === 0);
  const [prevPending, setPrevPending] = useState(pendingApprovalCount);
  if (prevPending !== pendingApprovalCount) {
    setPrevPending(pendingApprovalCount);
    if (pendingApprovalCount > 0) setExpanded(false);
  }
  return (
    <div className="rounded-sm border border-border-strong bg-surface">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex min-h-row w-full items-center justify-between gap-2 px-3 py-1.5 text-start text-xs hover:bg-surface-elevated"
      >
        <span className="font-semibold text-fg">{`Plan · ${doneCount}/${steps.length} steps`}</span>
        <span className="text-[11px] text-fg-muted">
          {!expanded && pendingApprovalCount > 0
            ? "Collapsed while approval pending · Expand"
            : expanded
              ? "Collapse"
              : "Expand"}
        </span>
      </button>
      {expanded ? (
        <ol className="space-y-1 border-t border-border px-3 py-2 text-xs">
          {steps.map((step, idx) => {
            const isCurrent = !step.done && steps.findIndex((s) => !s.done) === idx;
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
                <span className={step.done ? "text-fg-muted" : "text-fg"}>
                  {step.observation ? `${step.description} — ${step.observation}` : step.description}
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}

/** U8 — observation receipts fold into milestone nodes; deliverable and
 *  verifiable receipts (edited, command, test) and all other entry kinds
 *  always render inline. */
const FOLDABLE_RECEIPT_KINDS = new Set<StepReceiptItem["kind"]>(["read", "searched"]);

type TimelineRenderItem =
  | { type: "entry"; entry: TaskTimelineEntry }
  | { type: "fold"; id: string; ts: number; items: StepReceiptItem[] };

function groupTimelineEntries(entries: TaskTimelineEntry[]): TimelineRenderItem[] {
  const out: TimelineRenderItem[] = [];
  let run: { ts: number; entries: TaskTimelineEntry[] } | null = null;
  const flush = () => {
    if (!run) return;
    if (run.entries.length > 1) {
      out.push({
        type: "fold",
        id: `fold-${run.entries[0]!.id}`,
        ts: run.ts,
        items: run.entries.map((e) => (e as { kind: "receipt"; item: StepReceiptItem }).item),
      });
    } else {
      out.push({ type: "entry", entry: run.entries[0]! });
    }
    run = null;
  };
  for (const entry of entries) {
    if (entry.kind === "receipt" && FOLDABLE_RECEIPT_KINDS.has(entry.item.kind)) {
      if (!run) run = { ts: entry.ts, entries: [] };
      run.entries.push(entry);
    } else {
      flush();
      out.push({ type: "entry", entry });
    }
  }
  flush();
  return out;
}

function InspectionFold({
  items,
  onInspectReceipt,
  onOpenEvidenceSeq,
}: {
  items: StepReceiptItem[];
  onInspectReceipt?: (item: StepReceiptItem) => void;
  onOpenEvidenceSeq?: (seq: number) => void;
}): React.JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
  const summary = [...counts.entries()]
    .map(([kind, n]) => `${n} ${kind}${n === 1 ? "" : "s"}`)
    .join(" · ");
  return (
    <div
      data-testid="timeline-inspection-fold"
      className="rounded-sm border border-border bg-surface text-xs"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex min-h-row w-full items-center gap-2 px-2.5 py-1 text-start hover:bg-surface-elevated"
      >
        <span aria-hidden="true" className="font-mono text-[11px] text-fg-dim">
          {expanded ? "▾" : "▸"}
        </span>
        <span className="font-medium text-fg">{`${items.length} inspection steps`}</span>
        <span className="truncate text-fg-muted">{summary}</span>
      </button>
      {expanded ? (
        <div className="space-y-1.5 border-t border-border p-2">
          {items.map((item) => (
            <StepReceiptRow
              key={item.id}
              item={item}
              onInspect={onInspectReceipt}
              onOpenEvidenceSeq={onOpenEvidenceSeq}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export interface TaskTimelineProps {
  entries: TaskTimelineEntry[];
  /** Undecided P-10 proposals — collapses the embedded plan block. */
  pendingApprovalCount?: number;
  /** Renders the interactive/read-only approval card for a proposal entry. */
  renderApprovalCard?: (proposal: P10ApprovalProposal) => React.ReactNode;
  /** T4 — opens the step-receipt inspector drawer. */
  onInspectReceipt?: (item: StepReceiptItem) => void;
  /** T4 — deep-links a real sealed seq to ?view=evidence&seq=N. */
  onOpenEvidenceSeq?: (seq: number) => void;
}

export function TaskTimeline({
  entries,
  pendingApprovalCount = 0,
  renderApprovalCard,
  onInspectReceipt,
  onOpenEvidenceSeq,
}: TaskTimelineProps): React.JSX.Element {
  const renderItems = useMemo(() => groupTimelineEntries(entries), [entries]);
  return (
    <ol aria-label="Session timeline" className="space-y-3">
      {entries.length === 0 ? (
        <li className="rounded-sm border border-border bg-surface px-3 py-2 text-xs text-fg-muted">
          No timeline events recorded yet — run a step to populate the session.
        </li>
      ) : null}
      {renderItems.map((renderItem) => {
        const entry = renderItem.type === "entry" ? renderItem.entry : null;
        const time = formatEntryTime(renderItem.type === "fold" ? renderItem.ts : renderItem.entry.ts);
        return (
          <li key={renderItem.type === "fold" ? renderItem.id : renderItem.entry.id} className="min-w-0">
            <div className="mb-1 flex items-center gap-2">
              <span
                aria-hidden="true"
                className="w-10 shrink-0 text-right font-mono text-[11px] tabular-nums text-fg-dim"
              >
                {time ?? "—"}
              </span>
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
            </div>
            <div className="pl-12">
              {renderItem.type === "fold" ? (
                <InspectionFold
                  items={renderItem.items}
                  onInspectReceipt={onInspectReceipt}
                  onOpenEvidenceSeq={onOpenEvidenceSeq}
                />
              ) : null}

              {entry?.kind === "message" ? (
                <div
                  className={`rounded-sm border px-3 py-2 text-xs ${
                    entry.role === "user"
                      ? "border-border-strong bg-surface-elevated text-fg"
                      : "border-border bg-surface text-fg"
                  }`}
                >
                  <div className="mb-0.5 font-mono text-[11px] uppercase text-fg-dim">
                    {entry.role === "user" ? "You" : "Agent"}
                  </div>
                  <p className="whitespace-pre-wrap">{entry.content}</p>
                </div>
              ) : null}

              {entry?.kind === "plan" ? (
                <TimelinePlanBlock steps={entry.steps} pendingApprovalCount={pendingApprovalCount} />
              ) : null}

              {entry?.kind === "receipt" ? (
                <StepReceiptRow
                  item={entry.item}
                  onInspect={onInspectReceipt}
                  onOpenEvidenceSeq={onOpenEvidenceSeq}
                />
              ) : null}

              {entry?.kind === "gate_event" ? (
                <div
                  data-testid={`timeline-gate-${entry.id}`}
                  className="flex items-center gap-2 rounded-sm border border-border bg-surface px-3 py-1.5 text-xs"
                >
                  <span aria-hidden="true" className={`font-mono font-semibold ${TONE_TEXT[entry.tone]}`}>
                    {TONE_MARK[entry.tone]}
                  </span>
                  <span className="font-medium text-fg">{entry.label}</span>
                  {entry.detail ? (
                    <code dir="ltr" className="unicode-bidi-isolate truncate font-mono text-[11px] text-fg-muted">
                      {entry.detail}
                    </code>
                  ) : null}
                </div>
              ) : null}

              {entry?.kind === "gate_proposal" ? (
                <div data-testid={`timeline-gate-card-${entry.id}`}>
                  {renderApprovalCard ? renderApprovalCard(entry.proposal) : null}
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
