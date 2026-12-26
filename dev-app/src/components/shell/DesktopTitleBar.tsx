import React from "react";

type DesktopOs = "macos" | "windows" | "linux";

interface TauriWindowControls {
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<void>;
  close: () => Promise<void>;
}

interface TauriGlobals {
  window?: { getCurrentWindow?: () => TauriWindowControls };
}

function detectOs(): DesktopOs {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (/Mac/i.test(ua)) return "macos";
  if (/Win/i.test(ua)) return "windows";
  return "linux";
}

function resolveOsOverride(): DesktopOs | null {
  if (typeof window === "undefined") return null;
  try {
    const v = new URLSearchParams(window.location.search).get("chrome");
    return v === "macos" || v === "windows" || v === "linux" ? v : null;
  } catch {
    return null;
  }
}

function tauriWindow(): TauriWindowControls | null {
  const t = (globalThis as { __TAURI__?: TauriGlobals }).__TAURI__;
  try {
    return t?.window?.getCurrentWindow?.() ?? null;
  } catch {
    return null;
  }
}

function captionButton(
  label: string, glyph: string, onClick: () => void, extraClass = "", testOs = "",
): React.JSX.Element {
  return (
    <button
      type="button"
      aria-label={label}
      data-chrome-os={testOs}
      onClick={onClick}
      className={`flex h-full w-[46px] items-center justify-center text-fg-muted transition-colors duration-fast hover:bg-surface-elevated hover:text-fg ${extraClass}`}
    >
      <span aria-hidden="true" className="text-xs leading-none">{glyph}</span>
    </button>
  );
}

/**
 * Per-OS desktop window chrome (page-11 "T-E" override, signed off 2026-11-23).
 * Renders only inside the Tauri shell (window.__TAURI__) or when previewed via
 * ?chrome=macos|windows|linux. macOS keeps native traffic lights via
 * titleBarStyle:"Overlay" — we render drag region + centered title only.
 * Windows/Linux are frameless — caption buttons wire to __TAURI__.window when
 * available and are inert previews otherwise.
 */
export interface DesktopTitleBarProps {
  workspaceName?: string;
  workspaceBranch?: string;
  pendingGates?: number;
}

export function DesktopTitleBar({
  workspaceName,
  workspaceBranch,
  pendingGates = 0,
}: DesktopTitleBarProps = {}): React.JSX.Element | null {
  const inTauri = typeof globalThis !== "undefined" && Boolean((globalThis as { __TAURI__?: TauriGlobals }).__TAURI__);
  const osOverride = resolveOsOverride();
  if (!inTauri && !osOverride) return null;
  const os = osOverride ?? detectOs();
  const win = tauriWindow();

  const title = [
    "Keelway",
    workspaceName,
    workspaceBranch ? `⎇ ${workspaceBranch}` : null,
    pendingGates > 0 ? `${pendingGates} gate${pendingGates === 1 ? "" : "s"}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  if (os === "macos") {
    return (
      <header
        aria-label="Desktop window chrome"
        data-tauri-drag-region
        className="flex h-9 shrink-0 items-center justify-center border-b border-border bg-chrome pl-[78px] select-none"
      >
        <span data-tauri-drag-region className="font-mono text-xs font-medium tracking-wide text-fg-muted">
          {title}
        </span>
      </header>
    );
  }

  const captionRow = (
    <div className="flex h-full shrink-0 items-stretch">
      {captionButton("Minimize window", "–", () => void win?.minimize(), "", os)}
      {captionButton("Maximize or restore window", "□", () => void win?.toggleMaximize(), "", os)}
      {captionButton("Close window", "✕", () => void win?.close(), "hover:bg-rose-600 hover:text-white", os)}
    </div>
  );

  return (
    <header
      aria-label="Desktop window chrome"
      data-tauri-drag-region
      className="flex h-9 shrink-0 items-stretch justify-between border-b border-border bg-chrome select-none"
    >
      <div data-tauri-drag-region className="flex min-w-0 items-center gap-2 px-3">
        <span aria-hidden="true" className="text-xs text-accent">◈</span>
        <span data-tauri-drag-region className="truncate font-mono text-xs font-medium tracking-wide text-fg-muted">
          {title}
        </span>
      </div>
      {captionRow}
    </header>
  );
}
