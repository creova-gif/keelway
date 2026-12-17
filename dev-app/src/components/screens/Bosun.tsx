import React, { useEffect, useRef } from "react";
import type { CompanionState } from "@/lib/companion";
import { motionClass } from "@/lib/companion";

export type BosunVariant = "dock" | "compact" | "pip";

export interface BosunProps {
  state: CompanionState;
  /** Raw runtime status string, surfaced for `unknown` states. */
  rawStatus?: string;
  variant?: BosunVariant;
  /** When false, all animation freezes regardless of state. */
  animated?: boolean;
  className?: string;
}

const SIZE: Record<BosunVariant, number> = { dock: 40, compact: 28, pip: 12 };

/**
 * Assistant — the Keelway engineering companion.
 *
 * Abstract brass instrument entity: rounded-square dial housing, horizontal
 * keel beam, single aperture eye. No face, no limbs — anthropomorphism is
 * excluded by construction. SVG + CSS state classes carry all ongoing
 * motion; a single WAAPI acknowledgment pulse fires on state *change*
 * (gated by `animated` and `prefers-reduced-motion`). All state visuals are
 * driven by `data-state` selectors
 * in tokens.css; `prefers-reduced-motion` and the `animated` prop freeze
 * every keyframe.
 */
export function Bosun({ state, rawStatus, variant = "dock", animated = true, className }: BosunProps) {
  const px = SIZE[variant];
  const motion = motionClass(state);
  const svgRef = useRef<SVGSVGElement>(null);
  const prevState = useRef<CompanionState>(state);

  // P3 gesture: a single 260ms "acknowledgment" settle on state *change*
  // (never a loop — ongoing motion stays in CSS). Skipped for pip, frozen
  // animation, and prefers-reduced-motion. WAAPI keeps it off the React
  // render path; transform-only so it stays on the compositor.
  useEffect(() => {
    const changed = prevState.current !== state;
    prevState.current = state;
    if (!changed || !animated || variant === "pip") return;
    const el = svgRef.current;
    if (!el || typeof el.animate !== "function") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
    el.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.045)", offset: 0.35 },
        { transform: "scale(1)" },
      ],
      { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [state, animated, variant]);
  const ariaLabel =
    state === "unknown" && rawStatus
      ? `Assistant status indicator — unrecognized runtime status ${rawStatus}`
      : `Assistant status indicator — ${state.replace(/_/g, " ")}`;

  if (variant === "pip") {
    return (
      <span
        role="img"
        aria-label={ariaLabel}
        data-testid="bosun"
        data-state={state}
        data-motion={motion}
        data-animated={animated ? "true" : "false"}
        className={`bosun bosun-pip${className ? ` ${className}` : ""}`}
        style={{ width: px, height: px }}
      />
    );
  }

  return (
    <svg
      ref={svgRef}
      role="img"
      aria-label={ariaLabel}
      data-testid="bosun"
      data-state={state}
      data-motion={motion}
      data-animated={animated ? "true" : "false"}
      viewBox="0 0 200 200"
      width={px}
      height={px}
      className={`bosun bosun-${variant}${className ? ` ${className}` : ""}`}
      aria-hidden={false}
    >
      <rect
        className="bosun-housing"
        x="30"
        y="45"
        width="140"
        height="110"
        rx="28"
        fill="rgba(255,255,255,0.05)"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="1.5"
      />
      <line
        className="bosun-keel"
        x1="48"
        y1="100"
        x2="152"
        y2="100"
        stroke="#C9A45C"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle
        className="bosun-gate-ring"
        cx="140"
        cy="100"
        r="24"
        fill="none"
        stroke="#C9A45C"
        strokeWidth="1.5"
        strokeDasharray="4 6"
      />
      <circle className="bosun-aperture-ring" cx="140" cy="100" r="19" fill="none" stroke="#C9A45C" strokeWidth="2.5" />
      <circle className="bosun-aperture" cx="140" cy="100" r="9" fill="#C9A45C" />
      <circle className="bosun-pupil" cx="140" cy="100" r="3.5" fill="#08090A" />
      <path
        className="bosun-check"
        d="M 118 100 L 132 114 L 162 86"
        fill="none"
        stroke="#6FAE8E"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="bosun-cross"
        d="M 131 91 L 149 109 M 149 91 L 131 109"
        fill="none"
        stroke="#B0564E"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
  );
}
