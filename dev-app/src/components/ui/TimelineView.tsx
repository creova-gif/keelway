import React from "react";

export type TimelineEventTone = "default" | "ok" | "warning" | "danger" | "accent" | "muted";

export interface TimelineEvent {
  id: string;
  /** "HH:MM" or similar; renders an em-dash gutter cell when absent. */
  timeLabel?: string | null;
  /** Short mono tag — event type, receipt kind, gate id. */
  tag: string;
  text: string;
  /** Semantic tone for the event text (tag gutter stays muted). */
  tone?: TimelineEventTone;
}

export interface TimelineViewProps extends React.HTMLAttributes<HTMLElement> {
  events: ReadonlyArray<TimelineEvent>;
  /** Rendered when `events` is empty (defaults to an honest "No events recorded." line). */
  empty?: React.ReactNode;
}

const TONE_CLASSES: Record<TimelineEventTone, string> = {
  default: "text-fg",
  ok: "text-ok",
  warning: "text-warning",
  danger: "text-danger",
  accent: "text-accent",
  muted: "text-fg-muted",
};

/**
 * Mono event tape: timestamp gutter + tag + text, one row per real event —
 * generalized from SessionTapeList for any chronologically ordered feed
 * (execution tapes, audit entries, run histories). Never synthesizes rows.
 */
export function TimelineView({
  events,
  empty,
  className = "",
  ...rest
}: TimelineViewProps): React.JSX.Element {
  if (events.length === 0) {
    return (
      <div role="status" className={className} {...rest}>
        {empty ?? <p className="py-4 text-xs text-fg-muted">No events recorded.</p>}
      </div>
    );
  }

  return (
    <ol
      className={`space-y-1 font-mono text-[11px] ${className}`.trim()}
      {...rest}
    >
      {events.map((event) => (
        <li key={event.id} className="flex min-w-0 items-baseline gap-2">
          <span className="w-10 shrink-0 tabular-nums text-fg-dim">
            {event.timeLabel ?? "—"}
          </span>
          <span className="w-16 shrink-0 truncate text-fg-muted">{event.tag}</span>
          <span className={`min-w-0 flex-1 truncate ${TONE_CLASSES[event.tone ?? "default"]}`}>
            {event.text}
          </span>
        </li>
      ))}
    </ol>
  );
}
