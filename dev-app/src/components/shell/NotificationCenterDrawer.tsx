import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  clearNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  osNotificationApiState,
  osNotificationsEnabled,
  requestOsNotificationPermission,
  setOsNotificationsEnabled,
  useNotifications,
  type NotificationItem,
  type NotificationKind,
} from "@/lib/notifications";

/* ==========================================================================
   Notification Center drawer (artboard 25.20)
   --------------------------------------------------------------------------
   Right-side shell panel fed by the persistent local notification store.
   Every item is a real recorded event — the footer states plainly that no
   server-side notification feed exists in this build.
   ========================================================================== */

export interface NotificationCenterDrawerProps {
  onClose: () => void;
  onOpenTarget?: (target: NonNullable<NotificationItem["target"]>) => void;
}

type FilterId = "all" | "unread" | "approval" | "error" | "system";

const FILTERS: Array<{ id: FilterId; label: string }> = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "approval", label: "Approvals" },
  { id: "error", label: "Errors" },
  { id: "system", label: "System" },
];

const KIND_GLYPH: Record<NotificationKind, string> = {
  approval: "◈",
  system: "⚙",
  error: "✗",
  success: "✓",
  info: "ⓘ",
};

const KIND_CLASS: Record<NotificationKind, string> = {
  approval: "text-ochre",
  system: "text-fg-muted",
  error: "text-danger",
  success: "text-ok",
  info: "text-running",
};

function matchesFilter(item: NotificationItem, filter: FilterId): boolean {
  switch (filter) {
    case "all":
      return true;
    case "unread":
      return !item.read;
    case "approval":
      return item.kind === "approval";
    case "error":
      return item.kind === "error";
    case "system":
      return item.kind === "system" || item.kind === "info" || item.kind === "success";
    default: {
      const _exhaustive: never = filter;
      return _exhaustive;
    }
  }
}

function formatTimestamp(iso: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return iso;
  const diffMs = Date.now() - time;
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function NotificationCenterDrawer({
  onClose,
  onOpenTarget,
}: NotificationCenterDrawerProps): React.JSX.Element {
  const notifications = useNotifications();
  const [filter, setFilter] = useState<FilterId>("all");
  const [osOn, setOsOn] = useState(osNotificationsEnabled);
  const [osApi, setOsApi] = useState(osNotificationApiState);
  const [osBusy, setOsBusy] = useState(false);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const unreadCount = useMemo(
    () => notifications.reduce((count, n) => (n.read ? count : count + 1), 0),
    [notifications],
  );
  const visible = useMemo(
    () => notifications.filter((n) => matchesFilter(n, filter)),
    [notifications, filter],
  );

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  const onDrawerKeyDown = (event: React.KeyboardEvent) => {
    // Esc is scoped to the drawer — a window-global listener would steal the
    // keypress from the composer or other surfaces while this panel sits open.
    if (event.key === "Escape") onClose();
  };

  const osDisabled = osApi === "unsupported" || osApi === "denied";
  const osLabel = osApi === "unsupported" ? "OS —" : osApi === "denied" ? "OS blocked" : osOn ? "OS on" : "OS off";
  const osTitle =
    osApi === "unsupported"
      ? "OS notifications are not supported in this environment"
      : osApi === "denied"
        ? "OS notifications are blocked — re-enable them in the browser/OS settings"
        : osOn
          ? "OS notifications on — click to keep events in-app only"
          : "Send notification-center events to the OS as native notifications";

  const toggleOsNotifications = async () => {
    if (osDisabled || osBusy) return;
    setOsBusy(true);
    try {
      if (osOn) {
        setOsNotificationsEnabled(false);
        setOsOn(false);
        return;
      }
      if (osApi === "default") {
        const res = await requestOsNotificationPermission();
        setOsApi(res === "on" ? "granted" : res === "denied" ? "denied" : "default");
        setOsOn(res === "on");
        return;
      }
      setOsNotificationsEnabled(true);
      setOsOn(true);
    } finally {
      setOsBusy(false);
    }
  };

  return (
    <div
      id="keelway-notification-center"
      role="dialog"
      aria-modal="false"
      aria-label="Notification center"
      onKeyDown={onDrawerKeyDown}
      className="flex w-[22rem] max-w-full shrink-0 flex-col overflow-hidden border-s border-border bg-surface"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold text-fg">Notifications</h2>
          {unreadCount > 0 ? (
            <span
              aria-hidden="true"
              className="rounded-full bg-ochre px-1.5 py-0.5 font-mono text-[11px] font-[640] leading-none text-ochre-ink"
            >
              {unreadCount}
            </span>
          ) : null}
          <span className="sr-only">{unreadCount} unread</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void toggleOsNotifications()}
            disabled={osDisabled || osBusy}
            aria-pressed={osOn}
            title={osTitle}
            className={`rounded-xs px-2 py-1 text-[11px] font-medium ${
              osDisabled
                ? "cursor-not-allowed text-fg-dim"
                : osOn
                  ? "bg-accent-subtle text-accent"
                  : "text-fg-muted hover:bg-surface-elevated hover:text-fg"
            }`}
          >
            {osBusy ? "OS …" : osLabel}
          </button>
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={markAllNotificationsRead}
              className="rounded-xs px-2 py-1 text-[11px] font-medium text-fg-muted hover:bg-surface-elevated hover:text-fg"
            >
              Mark all read
            </button>
          ) : null}
          <button
            ref={closeRef}
            type="button"
            aria-label="Close notifications"
            onClick={onClose}
            className="rounded-xs px-2 py-1 text-[11px] font-medium text-fg-muted hover:bg-surface-elevated hover:text-fg"
          >
            Close
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1 border-b border-border px-3 py-1.5" role="group" aria-label="Filter notifications">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded-xs px-2 py-0.5 text-[11px] font-medium ${
              filter === f.id
                ? "bg-surface-elevated text-fg"
                : "text-fg-muted hover:bg-surface-elevated hover:text-fg"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {visible.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
            <p className="text-xs font-medium text-fg">
              {filter === "unread" ? "No unread notifications" : "No notifications"}
            </p>
            <p className="text-[11px] text-fg-muted">
              {filter === "unread"
                ? "You're all caught up."
                : "Events like approvals, runtime changes, and API errors will appear here."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {visible.map((item) => {
              const body = (
                <>
                  <span aria-hidden="true" className={`mt-0.5 shrink-0 font-mono text-xs ${KIND_CLASS[item.kind]}`}>
                    {KIND_GLYPH[item.kind]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={`truncate text-xs ${item.read ? "text-fg-muted" : "font-semibold text-fg"}`}>
                        {item.title}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-fg-muted">
                        {formatTimestamp(item.timestamp)}
                      </span>
                    </span>
                    {item.detail ? (
                      <span className="mt-0.5 block line-clamp-2 text-[11px] text-fg-muted">{item.detail}</span>
                    ) : null}
                  </span>
                  {!item.read ? (
                    <span aria-hidden="true" className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  ) : null}
                  {item.target ? (
                    <span aria-hidden="true" className="mt-0.5 shrink-0 font-mono text-[11px] text-fg-dim">
                      ↗
                    </span>
                  ) : null}
                </>
              );
              const rowClass = `flex w-full items-start gap-2 px-3 py-2 text-start transition-colors duration-fast ease-state hover:bg-surface-elevated ${
                item.read ? "" : "bg-accent-subtle/40"
              }`;
              return (
                <li key={item.id}>
                  {item.target ? (
                    <button
                      type="button"
                      onClick={() => {
                        markNotificationRead(item.id);
                        if (item.target) onOpenTarget?.(item.target);
                      }}
                      className={rowClass}
                    >
                      {body}
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`${item.title} — mark as read`}
                      onClick={() => markNotificationRead(item.id)}
                      className={`${rowClass} cursor-default`}
                    >
                      {body}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
        <p className="text-[11px] leading-snug text-fg-muted">
          {osOn
            ? "Stored locally and mirrored to OS notifications — no server-side feed in this build."
            : "Stored locally in this browser — no server-side notification feed in this build."}
        </p>
        {notifications.length > 0 ? (
          <button
            type="button"
            onClick={clearNotifications}
            className="shrink-0 rounded-xs px-2 py-1 text-[11px] font-medium text-fg-muted hover:bg-surface-elevated hover:text-danger"
          >
            Clear all
          </button>
        ) : null}
      </div>
    </div>
  );
}
