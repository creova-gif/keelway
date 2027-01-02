import React, { useEffect, useState } from "react";

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Mono kicker above the title — kit grammar, e.g. "LEDGER · 0" */
  kicker?: string;
  /** Short headline, e.g. "No entries recorded yet" */
  title: string;
  /** Reassuring context per DESIGN.md §4 — what will appear here and why */
  body?: string;
  /** Optional recovery action rendered under the copy (e.g. a Button) */
  action?: React.ReactNode;
}

export function EmptyState({ kicker, title, body, action, className, ...rest }: EmptyStateProps) {
  // `role="status"` attaches after mount so an empty mount doesn't announce —
  // only genuine state *changes* do (e.g. a list emptying while watched).
  const [live, setLive] = useState(false);
  useEffect(() => setLive(true), []);

  return (
    <div
      role={live ? "status" : undefined}
      className={["flex flex-col items-center justify-center gap-2 px-4 py-12 text-center", className]
        .filter(Boolean)
        .join(" ")}
      {...rest}
    >
      {kicker ? (
        <p className="font-mono text-[11px] font-[560] uppercase tracking-[0.14em] text-fg-dim">
          {kicker}
        </p>
      ) : null}
      <p className="text-sm font-medium text-fg">{title}</p>
      {body ? <p className="max-w-md text-xs text-fg-muted">{body}</p> : null}
      {action}
    </div>
  );
}
