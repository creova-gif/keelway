import React from "react";
import { dismissToast, pauseToasts, resumeToasts, useToasts, type ToastTone } from "@/lib/toasts";

/* ==========================================================================
   ToastViewport — the transient toast layer. pushToast() also mirrors into
   the notification drawer; this stack is the visible, dismissible surface.
   Auto-dismiss pauses on hover/focus (WCAG 2.2.1).
   ========================================================================== */

const TONE_CLASSES: Record<ToastTone, string> = {
  ok: "border-ok/40 bg-ok-subtle",
  danger: "border-danger/50 bg-danger-subtle",
  accent: "border-accent/40 bg-accent-subtle",
  info: "border-border bg-surface",
};

const TONE_GLYPH: Record<ToastTone, string> = {
  ok: "✓",
  danger: "✕",
  accent: "●",
  info: "i",
};

export function ToastViewport(): React.JSX.Element | null {
  const toasts = useToasts();
  if (toasts.length === 0) return null;
  return (
    <div
      aria-label="Notifications"
      className="pointer-events-none fixed bottom-4 right-4 z-toast flex w-80 flex-col gap-2"
      onMouseEnter={pauseToasts}
      onMouseLeave={resumeToasts}
      onFocus={pauseToasts}
      onBlur={resumeToasts}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`kw-fade-fast pointer-events-auto flex items-start gap-2 rounded-sm border px-3 py-2 shadow-modal ${TONE_CLASSES[t.tone]}`}
        >
          <span aria-hidden="true" className="mt-px font-mono text-[11px] font-semibold text-fg">
            {TONE_GLYPH[t.tone]}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-fg">{t.label}</p>
            {t.detail ? <p className="mt-0.5 line-clamp-2 text-[11px] text-fg-muted">{t.detail}</p> : null}
          </div>
          <button
            type="button"
            aria-label={`Dismiss: ${t.label}`}
            onClick={() => dismissToast(t.id)}
            className="shrink-0 rounded-xs px-1 font-mono text-[11px] text-fg-dim hover:bg-surface hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
