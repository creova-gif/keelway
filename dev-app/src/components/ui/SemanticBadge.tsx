import type React from "react";
import type { TaskStatus } from "@/lib/types";

export type SemanticBadgeKind =
  // Status (9)
  | "needs-approval"
  | "running"
  | "queued"
  | "done"
  | "ready"
  | "passed"
  | "failed"
  | "reconfirm"
  | "not-saved"
  // Epistemic (6)
  | "live"
  | "estimated"
  | "simulated"
  | "prototype"
  | "unmeasured"
  | "seeded"
  // Provenance (4)
  | "ai"
  | "opencore"
  | "frontier"
  | "locked";

export interface SemanticBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  kind: SemanticBadgeKind;
  detail?: string;
  labelOverride?: string;
  /** Kit "dot + word" form for dense rows (list rows, ledger, table cells):
   *  leading status dot + muted-toned word, no pill chrome, no glyph. */
  bare?: boolean;
}

interface BadgeSpec {
  glyph: string;
  label: string;
  /** 8px leading status dot. `bg-current` fills in the word's tone;
   *  `border-current` renders a hollow dot for absent/idle states. */
  dot: string;
  /** Text tone shared by the chip word and the bare dot+word form. */
  text: string;
  /** Chip chrome — subtle tint + hairline border (dropped in `bare` mode). */
  chip: string;
}

const BADGE_SPECS: Record<SemanticBadgeKind, BadgeSpec> = {
  // Status badges
  "needs-approval": {
    glyph: "●",
    label: "Needs approval",
    dot: "bg-current",
    text: "text-ochre",
    chip: "bg-ochre-subtle border-ochre/40",
  },
  running: {
    glyph: "ⓘ",
    label: "Running",
    // Kit: the running variant carries a ≤2s pulse (Tailwind pulse = 2s cycle).
    dot: "bg-current motion-safe:animate-pulse",
    text: "text-running",
    chip: "bg-running-subtle border-running/40",
  },
  queued: {
    glyph: "○",
    label: "Queued",
    dot: "border border-current bg-transparent",
    text: "text-fg-muted",
    chip: "bg-surface-elevated border-border-control/50",
  },
  done: {
    glyph: "✓",
    label: "Done",
    dot: "bg-current",
    text: "text-fg-muted",
    chip: "bg-surface-elevated border-border-strong",
  },
  ready: {
    glyph: "○",
    label: "Ready",
    dot: "border border-current bg-transparent",
    text: "text-fg-muted",
    chip: "bg-surface-elevated border-border-strong",
  },
  passed: {
    glyph: "✓",
    label: "Passed",
    dot: "bg-current",
    text: "text-ok",
    chip: "bg-ok-subtle border-ok/40",
  },
  failed: {
    glyph: "✗",
    label: "Failed",
    dot: "bg-current",
    text: "text-danger",
    chip: "bg-danger-subtle border-danger/45",
  },
  reconfirm: {
    glyph: "!",
    label: "Re-confirm",
    dot: "bg-current",
    text: "text-warning",
    chip: "bg-warning-subtle border-warning/45",
  },
  "not-saved": {
    glyph: "▲",
    label: "Not saved",
    dot: "bg-current",
    text: "text-warning",
    chip: "bg-warning-subtle border-warning/45",
  },

  // Epistemic honesty badges
  live: {
    glyph: "✓",
    label: "Live",
    dot: "bg-current",
    text: "text-ok",
    chip: "bg-ok-subtle border-ok/40",
  },
  estimated: {
    glyph: "≈",
    label: "Estimated",
    dot: "bg-current",
    text: "text-fg-muted",
    chip: "bg-surface-elevated border-border-control/60",
  },
  simulated: {
    glyph: "▨",
    label: "Simulated",
    // Hollow dot — simulated state is present-but-not-real, never a fill.
    dot: "border border-current bg-transparent",
    text: "text-fg-muted",
    chip: "kw-badge-simulated bg-surface-elevated border-border-control",
  },
  prototype: {
    glyph: "◇",
    label: "Prototype",
    dot: "bg-current",
    text: "text-warning",
    chip: "bg-warning-subtle border-warning/40",
  },
  unmeasured: {
    glyph: "∅",
    label: "No counter yet",
    dot: "border border-current bg-transparent",
    text: "text-fg-muted",
    chip: "bg-surface-elevated border-border-strong",
  },
  seeded: {
    glyph: "❄",
    label: "Seed",
    dot: "border border-current bg-transparent",
    text: "text-fg-muted",
    chip: "bg-surface-elevated border-border-control/60",
  },

  // Provenance badges
  ai: {
    glyph: "✦",
    label: "AI",
    dot: "bg-current",
    text: "text-accent",
    chip: "bg-accent-subtle border-accent/40",
  },
  opencore: {
    glyph: "▣",
    label: "OpenCore",
    dot: "bg-current",
    text: "text-accent",
    chip: "bg-accent-subtle border-accent/40",
  },
  frontier: {
    glyph: "↗",
    label: "Frontier",
    dot: "bg-current",
    text: "text-fg-muted",
    chip: "bg-surface-elevated border-border-control/60",
  },
  locked: {
    glyph: "⚿",
    label: "Locked",
    dot: "bg-current",
    text: "text-fg-muted",
    chip: "bg-surface-elevated border-border-control",
  },
};

/** Canonical TaskStatus → SemanticBadgeKind mapping (queue rows, workspace header). */
export function badgeKindForTaskStatus(status: TaskStatus): SemanticBadgeKind {
  switch (status) {
    case "needs_approval":
      return "needs-approval";
    case "running":
      return "running";
    case "queued":
      return "queued";
    case "ready":
      return "ready";
    case "failed":
      return "failed";
    case "done":
      return "done";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function SemanticBadge({
  kind,
  detail,
  labelOverride,
  bare = false,
  className = "",
  ...rest
}: SemanticBadgeProps): React.JSX.Element {
  const spec = BADGE_SPECS[kind];

  let computedLabel = labelOverride ?? spec.label;
  if (!labelOverride && detail) {
    computedLabel = kind === "ai" ? `AI ${detail}` : `${spec.label} · ${detail}`;
  }

  const dot = (
    <span
      aria-hidden="true"
      data-status-dot=""
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${spec.dot}`}
    />
  );

  if (bare) {
    return (
      <span
        data-badge-kind={kind}
        data-badge-bare=""
        className={`inline-flex items-center gap-1.5 font-mono text-badge font-medium whitespace-nowrap select-none ${spec.text} ${className}`.trim()}
        {...rest}
      >
        {dot}
        <span>{computedLabel}</span>
      </span>
    );
  }

  return (
    <span
      data-badge-kind={kind}
      className={`inline-flex items-center gap-1 rounded-xs border px-1.5 py-0.5 font-mono text-badge font-medium whitespace-nowrap select-none ${spec.text} ${spec.chip} ${className}`.trim()}
      {...rest}
    >
      {dot}
      <span aria-hidden="true" data-badge-glyph="" className="leading-none">
        {spec.glyph}
      </span>
      <span>{computedLabel}</span>
    </span>
  );
}
