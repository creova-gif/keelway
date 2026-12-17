import React from "react";
import type { CompanionState } from "@/lib/companion";
import { motionClass, type BosunMotionClass } from "@/lib/companion";

/**
 * Assistant terminal variant — ANSI/ASCII projection of the same identity.
 *
 * Single-line glyph built from box-drawing characters; the aperture slot
 * carries the state. Colors map to the same status tokens as the SVG
 * variant (`bosun-ascii--<motion>` classes in tokens.css). Safe for CLI
 * docs, terminal status lines, and plain-text contexts — no ANSI escapes
 * are emitted, only semantic classes, so it degrades to monochrome.
 */

interface AsciiFrame {
  /** Characters for [housing-left, beam-left, aperture, beam-right, housing-right] */
  glyph: string;
  motion: BosunMotionClass;
}

const FRAME: Record<BosunMotionClass, AsciiFrame> = {
  rest:       { glyph: "·", motion: "rest" },
  gather:     { glyph: "≈", motion: "gather" },
  deliberate: { glyph: "≋", motion: "deliberate" },
  gate:       { glyph: "◉", motion: "gate" },
  run:        { glyph: "●", motion: "run" },
  verify:     { glyph: "◈", motion: "verify" },
  pause:      { glyph: "‖", motion: "pause" },
  halt:       { glyph: "⊘", motion: "halt" },
  retry:      { glyph: "↻", motion: "retry" },
  timeout:    { glyph: "◔", motion: "timeout" },
  done:       { glyph: "✓", motion: "done" },
  fail:       { glyph: "✗", motion: "fail" },
  off:        { glyph: "○", motion: "off" },
  unknown:    { glyph: "?", motion: "unknown" },
};

export function bosunAscii(state: CompanionState): string {
  const f = FRAME[motionClass(state)];
  // 5-cell aperture window inside the keel beam: [ housing | beam | eye | beam | housing ]
  return `┌─────┐ ═══${f.glyph}═══ └─────┘`;
}

/** Single-cell aperture glyph for compact surfaces (e.g. the status bar). */
export function bosunGlyph(state: CompanionState): string {
  return FRAME[motionClass(state)].glyph;
}

export interface BosunAsciiProps {
  state: CompanionState;
  rawStatus?: string;
  className?: string;
}

export function BosunAscii({ state, rawStatus, className }: BosunAsciiProps): React.JSX.Element {
  const motion = motionClass(state);
  const label =
    state === "unknown" && rawStatus
      ? `Assistant terminal status — unrecognized runtime status ${rawStatus}`
      : `Assistant terminal status — ${state.replace(/_/g, " ")}`;
  return (
    <code
      role="img"
      aria-label={label}
      data-testid="bosun-ascii"
      data-state={state}
      data-motion={motion}
      className={`bosun-ascii bosun-ascii--${motion}${className ? ` ${className}` : ""}`}
    >
      {bosunAscii(state)}
    </code>
  );
}
