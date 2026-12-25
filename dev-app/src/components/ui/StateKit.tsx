import React from "react";
import { Button } from "@/components/ui/Button";

export type SurfaceStateKind =
  | "loading"
  | "empty"
  | "failed"
  | "restricted"
  | "disconnected"
  | "recovering";

export interface SurfaceStateProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Which honest state the surface is in — drives icon, tone, and ARIA role. */
  kind: SurfaceStateKind;
  /** Mono kicker above the title — kit grammar, e.g. "TAPES · 0" */
  kicker?: string;
  /** Short headline, e.g. "Runtime unreachable" */
  title: string;
  /** Reassuring context — what the operator can expect or do next */
  body?: string;
  /** Extra action slot rendered under the copy (e.g. a docs link Button) */
  action?: React.ReactNode;
  /** Renders a secondary Retry button wired to this callback */
  onRetry?: () => void;
  retryLabel?: string;
}

interface KindSpec {
  role: "status" | "alert";
  iconClasses: string;
  icon: React.JSX.Element;
}

const svgProps = {
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.25,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const KIND_SPECS: Record<SurfaceStateKind, KindSpec> = {
  loading: {
    role: "status",
    iconClasses: "text-fg-muted border-border-control bg-surface-elevated",
    icon: (
      <svg {...svgProps}>
        <circle cx="8" cy="8" r="6" />
        <path d="M8 8l3-3" />
      </svg>
    ),
  },
  empty: {
    role: "status",
    iconClasses: "text-fg-muted border-border-control bg-surface-elevated",
    icon: (
      <svg {...svgProps}>
        <path d="M3.6 9.5 5 4.5h6l1.4 5" />
        <path d="M2.5 9.5h3.2l.8 1.4h3l.8-1.4h3.2v2a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-2Z" />
      </svg>
    ),
  },
  failed: {
    role: "alert",
    iconClasses: "text-danger border-danger/45 bg-danger-subtle",
    icon: (
      <svg {...svgProps}>
        <path d="M8 2.5 14 12.5H2L8 2.5Z" />
        <path d="M8 6.5v3" />
        <path d="M8 11h.01" />
      </svg>
    ),
  },
  restricted: {
    role: "alert",
    iconClasses: "text-warning border-warning/45 bg-warning-subtle",
    icon: (
      <svg {...svgProps}>
        <rect x="3.5" y="7" width="9" height="6.5" rx="1" />
        <path d="M5.5 7V5.5a2.5 2.5 0 0 1 5 0V7" />
      </svg>
    ),
  },
  disconnected: {
    role: "alert",
    iconClasses: "text-danger border-danger/45 bg-danger-subtle",
    icon: (
      <svg {...svgProps}>
        <path d="M2.5 8h3.5" />
        <path d="M10 8h3.5" />
        <path d="M6.5 6.5v3" />
        <path d="M9.5 6.5v3" />
      </svg>
    ),
  },
  recovering: {
    role: "status",
    iconClasses: "text-running border-running/40 bg-running-subtle",
    icon: (
      <svg {...svgProps}>
        <path d="M12.6 8a4.6 4.6 0 1 1-1.3-3.6" />
        <path d="M12.9 2.4v2.9h-2.9" />
      </svg>
    ),
  },
};

/**
 * THE honest-state primitive for every P4 console surface. One component
 * covers loading / empty / failed / restricted / disconnected / recovering —
 * no silent regions, no spinner theatre (static icon; state carries meaning).
 * Transient kinds get `role="status"`, blocking kinds get `role="alert"` so
 * assistive tech hears the state the same way sighted operators see it.
 */
export function SurfaceState({
  kind,
  kicker,
  title,
  body,
  action,
  onRetry,
  retryLabel = "Retry",
  className = "",
  ...rest
}: SurfaceStateProps): React.JSX.Element {
  const spec = KIND_SPECS[kind];

  if (kind === "loading") {
    return (
      <div
        role="status"
        data-surface-state="loading"
        aria-busy="true"
        className={`flex w-full flex-col items-center justify-center gap-2.5 py-12 ${className}`.trim()}
        {...rest}
      >
        <div aria-hidden="true" className="flex w-full max-w-xs flex-col items-center gap-2.5 px-6">
          <span className="kw-skeleton block h-2.5 w-24" />
          <span className="kw-skeleton block h-3.5 w-full" />
          <span className="kw-skeleton block h-3.5 w-4/5" />
          <span className="kw-skeleton block h-3.5 w-3/5" />
        </div>
        <p className="mt-1 font-mono text-[10px] font-[560] uppercase tracking-[0.14em] text-fg-dim">
          {title}
        </p>
        {body ? <p className="max-w-md text-center text-xs text-fg-muted">{body}</p> : null}
      </div>
    );
  }

  return (
    <div
      role={spec.role}
      data-surface-state={kind}
      className={`flex flex-col items-center justify-center gap-2.5 py-12 text-center ${className}`.trim()}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={`inline-flex h-8 w-8 items-center justify-center rounded-sm border [&_svg]:h-4 [&_svg]:w-4 ${spec.iconClasses}`}
      >
        {spec.icon}
      </span>
      {kicker ? (
        <p className="font-mono text-[10px] font-[560] uppercase tracking-[0.14em] text-fg-dim">
          {kicker}
        </p>
      ) : null}
      <p className="text-sm font-medium text-fg">{title}</p>
      {body ? <p className="max-w-md text-xs text-fg-muted">{body}</p> : null}
      {action || onRetry ? (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          {action}
          {onRetry ? (
            <Button size="sm" variant="secondary" onClick={onRetry}>
              {retryLabel}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
