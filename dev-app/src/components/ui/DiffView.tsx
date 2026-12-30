import React from "react";
import type { FileDiffHunk, P10DiffLine } from "@/lib/types";

export interface DiffViewProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Real hunks from the working tree / evidence bundle — same shape ReviewChangesContent consumes. */
  hunks: ReadonlyArray<FileDiffHunk>;
  /** Rendered when `hunks` is empty (defaults to an honest "No changes." line). */
  empty?: React.ReactNode;
  /** Cap each hunk's line region height; overflow scrolls. */
  maxHunkHeight?: string | number;
}

const LINE_ROW_STYLES: Record<P10DiffLine["type"], { prefix: string; classes: string; bg?: string }> = {
  add: { prefix: "+", classes: "text-fg", bg: "var(--diff-add-bg)" },
  del: { prefix: "-", classes: "text-fg", bg: "var(--diff-del-bg)" },
  hunk: { prefix: "", classes: "text-fg-muted" },
  context: { prefix: " ", classes: "text-fg-muted" },
  unreported: { prefix: "?", classes: "text-fg-dim" },
};

/**
 * Line-level diff renderer for real `FileDiffHunk` data — same render core
 * and the same `--diff-add-bg` / `--diff-del-bg` tokens the existing review
 * drawers use. Each hunk gets a path header with +adds/−dels counts.
 */
export function DiffView({
  hunks,
  empty,
  maxHunkHeight,
  className = "",
  ...rest
}: DiffViewProps): React.JSX.Element {
  if (hunks.length === 0) {
    return (
      <div role="status" className={className} {...rest}>
        {empty ?? <p className="py-4 text-xs text-fg-muted">No changes.</p>}
      </div>
    );
  }

  return (
    <div className={`space-y-3 ${className}`.trim()} {...rest}>
      {hunks.map((hunk, hunkIndex) => (
        <section key={`${hunk.path}-${hunk.newStart}-${hunkIndex}`} aria-label={`Diff for ${hunk.path}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1 text-xs">
            <code dir="ltr" className="unicode-bidi-isolate min-w-0 truncate font-mono text-fg">
              {hunk.path}
            </code>
            <span className="shrink-0 font-mono tabular-nums text-fg-muted">
              <span className="text-ok">{`+${hunk.additions ?? "unreported"}`}</span>{" "}
              <span className="text-danger">{`-${hunk.deletions ?? "unreported"}`}</span>
            </span>
          </div>
          <div
            className="overflow-auto rounded-sm border border-border bg-code p-1 font-mono text-code"
            style={maxHunkHeight != null ? { maxHeight: maxHunkHeight } : undefined}
          >
            {hunk.lines.map((line, index) => {
              const spec = LINE_ROW_STYLES[line.type];
              return (
                <div
                  key={`${index}-${line.type}`}
                  className={`flex gap-2 px-1.5 py-0.5 ${spec.classes}`}
                  style={spec.bg ? { backgroundColor: spec.bg } : undefined}
                >
                  <span className="w-8 shrink-0 select-none text-end tabular-nums text-fg-dim">
                    {line.newLine ?? line.oldLine ?? ""}
                  </span>
                  <code dir="ltr" className="unicode-bidi-isolate whitespace-pre-wrap break-all">
                    {`${spec.prefix}${line.content}`}
                  </code>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
