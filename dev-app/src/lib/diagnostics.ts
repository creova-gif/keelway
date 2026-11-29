/* ==========================================================================
   Privacy-preserving crash diagnostics — local-only, zero egress
   --------------------------------------------------------------------------
   Local-first observability: a bounded in-memory ring buffer (mirrored to
   localStorage best-effort) recording sanitized diagnostic events. Nothing
   is transmitted anywhere — the only way data leaves the machine is an
   explicit user-initiated copy/download of the sanitized export.

   Redaction: auth params, bearer values, key/secret assignments, absolute
   file paths, and anything past 500 chars never survives sanitization.
   ========================================================================== */

export type DiagnosticEventType =
  | "render-error"
  | "unhandled-rejection"
  | "window-error"
  | "route-failure"
  | "api-failure"
  | "stream-failure"
  | "cross-tab"
  | "route-recovery"
  | "reconnect";

export interface DiagnosticEvent {
  id: number;
  type: DiagnosticEventType;
  scope: string;
  message: string;
  stack?: string;
  at: string;
}

const MAX_EVENTS = 100;
const MAX_MESSAGE = 500;
const STORAGE_KEY = "keelway.diagnostics";

const buffer: DiagnosticEvent[] = [];
let nextId = 1;
let installed = false;
let hydrated = false;

const REDACTIONS: Array<[RegExp, string]> = [
  [/([?&](?:token|key|apikey|api_key|secret|password|authorization|auth|nonce)=)[^\s&#]+/gi, "$1<redacted>"],
  [/(bearer|basic)\s+[a-z0-9._~+/=-]+/gi, "$1 <redacted>"],
  [/((?:token|key|secret|password|authorization|credential)["'\s:=]+)[^\s,"'}]+/gi, "$1<redacted>"],
  [/sk-[a-z0-9-]{8,}/gi, "sk-<redacted>"],
  [/(?:[A-Za-z]:)?(?:\/[^\s,)"']+){2,}/g, "<path>"],
];

export function sanitizeDiagnosticText(input: string, max = MAX_MESSAGE): string {
  let out = input;
  for (const [pattern, replacement] of REDACTIONS) {
    out = out.replace(pattern, replacement);
  }
  if (out.length > max) out = `${out.slice(0, max)}…`;
  return out;
}

function sanitizeStack(stack: string | undefined): string | undefined {
  if (!stack) return undefined;
  const frames = stack.split("\n").slice(0, 8).join("\n");
  return sanitizeDiagnosticText(frames, 1200);
}

function persist(): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(buffer.slice(-50)));
  } catch {
    /* private mode / quota — in-memory buffer still holds */
  }
}

function hydrate(): void {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const stored = JSON.parse(raw) as DiagnosticEvent[];
    if (Array.isArray(stored)) {
      for (const ev of stored) {
        if (ev && typeof ev.id === "number" && typeof ev.type === "string") {
          buffer.push(ev);
          nextId = Math.max(nextId, ev.id + 1);
        }
      }
    }
  } catch {
    /* corrupt store — start clean */
  }
}

export function recordDiagnostic(
  type: DiagnosticEventType,
  scope: string,
  error: unknown,
): DiagnosticEvent {
  hydrate();
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "object" && error !== null && "reason" in error
        ? String((error as { reason: unknown }).reason)
        : String(error);
  const event: DiagnosticEvent = {
    id: nextId++,
    type,
    scope: sanitizeDiagnosticText(scope, 80),
    message: sanitizeDiagnosticText(rawMessage),
    stack: sanitizeStack(error instanceof Error ? error.stack : undefined),
    at: new Date().toISOString(),
  };
  buffer.push(event);
  if (buffer.length > MAX_EVENTS) buffer.splice(0, buffer.length - MAX_EVENTS);
  persist();
  return event;
}

export function readDiagnostics(): readonly DiagnosticEvent[] {
  hydrate();
  return buffer;
}

export function clearDiagnostics(): void {
  buffer.length = 0;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* private mode */
  }
}

/** Sanitized JSON export — user-initiated copy/download only. Never sent. */
export function exportDiagnostics(): string {
  hydrate();
  return JSON.stringify(
    {
      format: "keelway-diagnostics/v1",
      exportedAt: new Date().toISOString(),
      userAgent: typeof navigator !== "undefined" ? navigator.userAgent : "unknown",
      events: buffer,
    },
    null,
    2,
  );
}

/** Install global error taps — idempotent, records window error +
 *  unhandledrejection events into the local buffer. */
export function installGlobalDiagnostics(): () => void {
  if (installed || typeof window === "undefined") return () => undefined;
  installed = true;
  const onError = (event: ErrorEvent) => {
    recordDiagnostic("window-error", "app-shell", event.error ?? event.message);
  };
  const onRejection = (event: PromiseRejectionEvent) => {
    recordDiagnostic("unhandled-rejection", "app-shell", event.reason);
  };
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    installed = false;
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
