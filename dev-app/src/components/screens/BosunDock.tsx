import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bosun } from "@/components/screens/Bosun";
import { BosunAscii } from "@/components/screens/BosunAscii";
import {
  COMPANION_LABEL,
  companionAnnouncement,
  type CompanionState,
} from "@/lib/companion";

const LS_VISIBLE = "keelway.companion.visible";
const LS_MOTION = "keelway.companion.motion";

function readPref(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : raw === "true";
  } catch {
    return fallback;
  }
}

function writePref(key: string, value: boolean): void {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage unavailable (private mode) — preference simply doesn't persist.
  }
}

export interface BosunDockProps {
  state: CompanionState;
  /** Raw runtime status for `unknown` states. */
  rawStatus?: string;
  /**
   * Optional conversation handoff: text submitted here is passed to the
   * governed composer — Bosun itself never calls a model or a tool.
   */
  onAsk?: (text: string) => void;
  className?: string;
}

/**
 * Bosun dock — the companion's product surface.
 *
 * A deterministic status projection: glyph + text label + sr-only live
 * region. Visibility and animation are user-controlled and persisted;
 * `prefers-reduced-motion` freezes animation globally via tokens.css.
 * The companion holds no tool access and emits no telemetry — it only
 * reads the state it is given.
 */
export function BosunDock({ state, rawStatus, onAsk, className }: BosunDockProps) {
  const [visible, setVisible] = useState<boolean>(() => readPref(LS_VISIBLE, true));
  const [animated, setAnimated] = useState<boolean>(() => readPref(LS_MOTION, true));
  const [askText, setAskText] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const lastAnnounced = useRef<CompanionState | null>(null);

  useEffect(() => {
    // Announce only on state *change* — never spam the live region.
    if (lastAnnounced.current !== state) {
      lastAnnounced.current = state;
      setAnnouncement(companionAnnouncement(state, rawStatus));
    }
  }, [state, rawStatus]);

  const toggleVisible = useCallback(() => {
    setVisible((prev) => {
      writePref(LS_VISIBLE, !prev);
      return !prev;
    });
  }, []);

  const submitAsk = useCallback(() => {
    const text = askText.trim();
    if (!text || !onAsk) return;
    onAsk(text);
    setAskText("");
    setAnnouncement("Assistant: draft added to the governed composer. Nothing runs until you send it.");
  }, [askText, onAsk]);

  const toggleAnimated = useCallback(() => {
    setAnimated((prev) => {
      writePref(LS_MOTION, !prev);
      return !prev;
    });
  }, []);

  if (!visible) {
    return (
      <div
        data-testid="bosun-dock"
        data-state={state}
        className={`flex items-center justify-end gap-2${className ? ` ${className}` : ""}`}
      >
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {announcement}
        </span>
        <button
          type="button"
          onClick={toggleVisible}
          aria-label="Show assistant companion"
          className="rounded-xs border border-border px-2 py-1 text-[10px] font-medium text-fg-muted hover:bg-surface-elevated hover:text-fg"
        >
          Show Bosun
        </button>
      </div>
    );
  }

  const label = state === "unknown" && rawStatus ? `Status: ${rawStatus}` : COMPANION_LABEL[state];

  return (
    <div
      data-testid="bosun-dock"
      data-state={state}
      className={`flex flex-col gap-1.5 rounded-sm border border-border bg-surface px-3 py-1.5${className ? ` ${className}` : ""}`}
    >
      <div className="flex items-center gap-3">
        <Bosun state={state} rawStatus={rawStatus} variant="compact" animated={animated} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <div className="text-[11px] font-semibold text-fg">Assistant</div>
            <BosunAscii state={state} rawStatus={rawStatus} />
          </div>
          <div className="truncate text-[10px] text-fg-muted" data-testid="bosun-label">
            {label}
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleAnimated}
            aria-pressed={animated}
            aria-label={animated ? "Pause assistant animation" : "Resume assistant animation"}
            title={animated ? "Animation on" : "Animation off"}
            className="rounded-xs border border-border px-1.5 py-0.5 text-[10px] text-fg-muted hover:bg-surface-elevated hover:text-fg"
          >
            {animated ? "anim" : "still"}
          </button>
          <button
            type="button"
            onClick={toggleVisible}
            aria-label="Hide assistant companion"
            title="Hide companion"
            className="rounded-xs border border-border px-1.5 py-0.5 text-[10px] text-fg-muted hover:bg-surface-elevated hover:text-fg"
          >
            hide
          </button>
        </div>
      </div>
      {onAsk ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submitAsk();
          }}
        >
          <label htmlFor="bosun-ask" className="sr-only">
            Ask the assistant
          </label>
          <input
            id="bosun-ask"
            type="text"
            value={askText}
            onChange={(e) => setAskText(e.target.value)}
            placeholder="Ask the assistant — drafts into the composer; it runs nothing itself"
            className="min-h-ctrl-sm flex-1 rounded-xs border border-border bg-canvas px-2 py-1 font-mono text-[11px] text-fg placeholder:text-fg-dim focus:outline-none"
          />
          <button
            type="submit"
            disabled={!askText.trim()}
            className="rounded-xs border border-border px-2 py-1 text-[10px] font-medium text-fg-muted hover:bg-surface-elevated hover:text-fg disabled:opacity-40"
          >
            Draft
          </button>
        </form>
      ) : null}
      <span className="sr-only" aria-live="polite" aria-atomic="true" data-testid="bosun-live">
        {announcement}
      </span>
    </div>
  );
}
