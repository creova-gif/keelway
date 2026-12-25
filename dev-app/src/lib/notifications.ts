import { useSyncExternalStore } from "react";
import type { PlatformViewId } from "@/lib/types";
import type { ToastTone } from "@/lib/toasts";

/* ==========================================================================
   Notification Center store (artboard 25.20)
   --------------------------------------------------------------------------
   Persistent, locally-stored notification history. There is no server-side
   notification feed in this build — every item here is recorded from a real
   in-app event (toast emissions, runtime-health transitions, API errors,
   approval-queue changes) and the UI says so. Items survive reload via
   localStorage, capped at MAX_ITEMS newest-first.
   ========================================================================== */

export type NotificationKind = "approval" | "system" | "error" | "success" | "info";

export type NotificationTarget =
  | { type: "approvals" }
  | { type: "view"; view: PlatformViewId }
  | { type: "task"; taskId: string };

export interface NotificationItem {
  id: number;
  kind: NotificationKind;
  title: string;
  detail?: string;
  /** ISO-8601 timestamp captured when the event was recorded. */
  timestamp: string;
  read: boolean;
  target?: NotificationTarget;
  /** U9 dedup key — one unread wake per need, never one per event. */
  group?: string;
}

export interface NotificationInput {
  kind: NotificationKind;
  title: string;
  detail?: string;
  target?: NotificationTarget;
  timestamp?: string;
  /** U9 dedup key — see NotificationItem.group. */
  group?: string;
}

const MAX_ITEMS = 100;
const STORAGE_KEY = "keelway.notifications.v1";
const OS_PREF_KEY = "keelway.notifications.os.v1";

const listeners = new Set<() => void>();
let items: NotificationItem[] = [];
let nextId = 1;
let hydrated = false;

function storage(): Storage | null {
  try {
    if (typeof window === "undefined" || typeof window.localStorage === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function isNotificationItem(v: unknown): v is NotificationItem {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.id === "number" &&
    typeof o.kind === "string" &&
    typeof o.title === "string" &&
    typeof o.timestamp === "string" &&
    typeof o.read === "boolean"
  );
}

function persist(): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
  } catch {
    /* quota/private-mode — history stays in memory only */
  }
}

function hydrate(): void {
  if (hydrated) return;
  hydrated = true;
  const s = storage();
  if (!s) return;
  try {
    const raw = s.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return;
    const valid = parsed.filter(isNotificationItem).slice(0, MAX_ITEMS);
    if (valid.length === 0) return;
    items = valid;
    nextId = Math.max(...valid.map((n) => n.id)) + 1;
  } catch {
    /* corrupt payload — start fresh */
  }
}

function emit(): void {
  listeners.forEach((fn) => fn());
}

/* ==========================================================================
   OS-level notifications (artboard 25.20 remainder)
   --------------------------------------------------------------------------
   Opt-in bridge to the Web Notifications API. Off by default; the user must
   explicitly enable it from the Notification Center, which triggers the
   browser/OS permission prompt. When permission is denied or the API is
   missing we say so honestly and keep everything in-app.
   ========================================================================== */

export type OsNotificationState = "unsupported" | "default" | "granted" | "denied" | "off" | "on";

export function osNotificationApiState(): "unsupported" | "default" | "granted" | "denied" {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission;
}

export function osNotificationsEnabled(): boolean {
  const s = storage();
  if (!s) return false;
  try {
    return s.getItem(OS_PREF_KEY) === "on" && osNotificationApiState() === "granted";
  } catch {
    return false;
  }
}

export function setOsNotificationsEnabled(on: boolean): void {
  const s = storage();
  if (!s) return;
  try {
    s.setItem(OS_PREF_KEY, on ? "on" : "off");
  } catch {
    /* quota/private-mode — preference stays in memory only */
  }
}

/** Requests the OS/browser permission. Must be called from a user gesture. */
export async function requestOsNotificationPermission(): Promise<OsNotificationState> {
  if (typeof Notification === "undefined") return "unsupported";
  try {
    const result = await Notification.requestPermission();
    if (result === "granted") setOsNotificationsEnabled(true);
    return result === "granted" ? "on" : result === "denied" ? "denied" : "default";
  } catch {
    return osNotificationApiState();
  }
}

function fireOsNotification(item: NotificationItem): void {
  if (!osNotificationsEnabled()) return;
  try {
    const n = new Notification(item.title, { body: item.detail, tag: `keelway-${item.id}` });
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        /* non-focusable context */
      }
      n.close();
    };
  } catch {
    /* OS notification failed — the in-app record still stands */
  }
}

export function pushNotification(input: NotificationInput): NotificationItem {
  hydrate();
  const item: NotificationItem = {
    id: nextId++,
    kind: input.kind,
    title: input.title,
    detail: input.detail,
    timestamp: input.timestamp ?? new Date().toISOString(),
    read: false,
    target: input.target,
    group: input.group,
  };
  items = [item, ...items].slice(0, MAX_ITEMS);
  persist();
  emit();
  fireOsNotification(item);
  return item;
}

/** U9 — true while an unread wake for this need still exists in the center;
 *  callers skip pushing another notification for the same group. */
export function hasUnreadNotificationGroup(group: string): boolean {
  hydrate();
  return items.some((n) => !n.read && n.group === group);
}

/** Bridge from the ephemeral toast system — every toast also lands in the
 *  persistent center so nothing the user saw transiently is lost. */
export function recordToastNotification(tone: ToastTone, label: string, detail?: string): void {
  const kind: NotificationKind =
    tone === "ok" ? "success" : tone === "danger" ? "error" : "info";
  pushNotification({ kind, title: label, detail });
}

export function markNotificationRead(id: number): void {
  hydrate();
  if (!items.some((n) => n.id === id && !n.read)) return;
  items = items.map((n) => (n.id === id ? { ...n, read: true } : n));
  persist();
  emit();
}

export function markAllNotificationsRead(): void {
  hydrate();
  if (items.every((n) => n.read)) return;
  items = items.map((n) => (n.read ? n : { ...n, read: true }));
  persist();
  emit();
}

export function clearNotifications(): void {
  hydrate();
  if (items.length === 0) return;
  items = [];
  persist();
  emit();
}

export function subscribeNotifications(listener: () => void): () => void {
  hydrate();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getNotificationsSnapshot(): NotificationItem[] {
  hydrate();
  return items;
}

export function useNotifications(): NotificationItem[] {
  return useSyncExternalStore(subscribeNotifications, getNotificationsSnapshot);
}

export function getUnreadNotificationCount(): number {
  hydrate();
  return items.reduce((count, n) => (n.read ? count : count + 1), 0);
}
