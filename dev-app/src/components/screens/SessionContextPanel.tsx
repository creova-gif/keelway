import React, { useMemo, useState } from "react";
import { StepReceiptRow } from "@/components/screens/TaskTimeline";
import type { FileDiffHunk, StepReceiptItem } from "@/lib/types";

export interface SessionContextPanelProps {
  planSteps: Array<{ id: string; label: string; done: boolean }>;
  receipts: StepReceiptItem[];
  hunks: FileDiffHunk[];
  onOpenFile?: (path: string) => void;
}

type ContextTab = "files" | "activity" | "plan";

const TABS: Array<{ id: ContextTab; label: string }> = [
  { id: "files", label: "Files" },
  { id: "activity", label: "Activity" },
  { id: "plan", label: "Plan" },
];

interface FileEntry {
  path: string;
  additions: number;
  deletions: number;
  agentWritten: boolean;
}

export function SessionContextPanel({
  planSteps,
  receipts,
  hunks,
  onOpenFile,
}: SessionContextPanelProps): React.JSX.Element {
  const [tab, setTab] = useState<ContextTab>("files");

  const files = useMemo<FileEntry[]>(() => {
    const byPath = new Map<string, FileEntry>();
    for (const hunk of hunks) {
      const entry = byPath.get(hunk.path) ?? {
        path: hunk.path,
        additions: 0,
        deletions: 0,
        agentWritten: false,
      };
      entry.additions += hunk.additions;
      entry.deletions += hunk.deletions;
      entry.agentWritten = entry.agentWritten || typeof hunk.aiRecordSeq === "number";
      byPath.set(hunk.path, entry);
    }
    return [...byPath.values()];
  }, [hunks]);

  const completedSteps = planSteps.filter((s) => s.done).length;

  return (
    <aside
      aria-label="Session context"
      className="flex w-60 shrink-0 flex-col overflow-hidden border-s border-border bg-chrome max-lg:hidden"
    >
      <div className="border-b border-border px-3 py-2">
        <h2 className="text-xs font-semibold text-fg">Session context</h2>
      </div>
      <div role="tablist" aria-label="Session context tabs" className="flex border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`flex-1 px-2 py-1.5 text-[11px] font-medium transition-colors duration-fast ease-state focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
              tab === t.id ? "bg-surface-elevated text-fg" : "text-fg-muted hover:text-fg"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2" role="tabpanel">
        {tab === "files" ? (
          files.length === 0 ? (
            <p className="px-1 py-2 text-[11px] text-fg-dim">
              No file changes in this session yet — diffs land here as the agent writes.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {files.map((f) => (
                <li key={f.path}>
                  <button
                    type="button"
                    onClick={() => onOpenFile?.(f.path)}
                    disabled={!onOpenFile}
                    title={f.path}
                    className="flex w-full items-center gap-2 rounded-xs px-1.5 py-1 text-start transition-colors duration-fast ease-state hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:cursor-default"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-[11px] text-fg">{f.path}</span>
                      {f.agentWritten ? (
                        <span className="block font-mono text-[9px] uppercase tracking-wide text-accent">
                          agent wrote
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums">
                      <span className="text-ok">+{f.additions}</span>
                      <span aria-hidden="true" className="mx-0.5 text-fg-dim">/</span>
                      <span className="text-danger">-{f.deletions}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : null}

        {tab === "activity" ? (
          receipts.length === 0 ? (
            <p className="px-1 py-2 text-[11px] text-fg-dim">
              No run activity yet — tool receipts appear here as steps execute.
            </p>
          ) : (
            <div className="space-y-1.5">
              {receipts.map((item) => (
                <StepReceiptRow key={item.id} item={item} />
              ))}
            </div>
          )
        ) : null}

        {tab === "plan" ? (
          planSteps.length === 0 ? (
            <p className="px-1 py-2 text-[11px] text-fg-dim">
              No plan yet — the agent drafts one when a run starts.
            </p>
          ) : (
            <div className="px-1 py-1">
              <p className="font-mono text-[10px] uppercase tracking-wide text-fg-dim">
                {completedSteps}/{planSteps.length} steps
              </p>
              <ol className="mt-1.5 space-y-1 text-[11px]">
                {planSteps.map((step) => (
                  <li key={step.id} className="flex items-start gap-1.5">
                    <span
                      aria-hidden="true"
                      className={`font-mono leading-4 ${step.done ? "text-ok" : "text-fg-dim"}`}
                    >
                      {step.done ? "✓" : "○"}
                    </span>
                    <span className={step.done ? "text-fg-muted" : "text-fg"}>{step.label}</span>
                  </li>
                ))}
              </ol>
            </div>
          )
        ) : null}
      </div>
    </aside>
  );
}
