import React from "react";

export type BrandMarkVariant = "lockup" | "mark-only" | "tile";
export type BrandMarkMotion = "assemble" | "idle";

export interface BrandMarkProps {
  size?: number;
  showWordmark?: boolean;
  variant?: BrandMarkVariant;
  motion?: BrandMarkMotion;
  className?: string;
  wordmarkClassName?: string;
  "aria-label"?: string;
}

/* 2×2 rounded-square grid mark — accent pair on the TL/BR diagonal,
   neutral pair on TR/BL. Geometry mirrors docs/design/assets/brand/*.svg
   (28-unit grid shared with the Sorvex Labs mark). */
const MARK_SQUARES = [
  { x: 1.5, y: 1.5, accent: true },
  { x: 15, y: 1.5, accent: false },
  { x: 1.5, y: 15, accent: false },
  { x: 15, y: 15, accent: true },
] as const;

function motionClass(motion: BrandMarkMotion | undefined, index: number, accent: boolean): string | undefined {
  if (motion === "assemble") {
    return `kw-mark-assemble${index > 0 ? ` kw-mark-assemble-sq${index}` : ""}`;
  }
  if (motion === "idle") {
    return accent ? "kw-mark-breathe" : "kw-mark-breathe kw-mark-breathe-lag";
  }
  return undefined;
}

function MarkSquares({ motion }: { motion?: BrandMarkMotion }): React.JSX.Element {
  return (
    <>
      {MARK_SQUARES.map((s, i) => {
        const cls = motionClass(motion, i, s.accent);
        return s.accent ? (
          <rect key={`${s.x}-${s.y}`} x={s.x} y={s.y} width="11" height="11" rx="2.5" fill="var(--accent)" className={cls} />
        ) : (
          <rect
            key={`${s.x}-${s.y}`}
            x={s.x}
            y={s.y}
            width="11"
            height="11"
            rx="2.5"
            fill="var(--mark-neutral)"
            stroke="var(--mark-neutral-stroke)"
            strokeWidth="1"
            className={cls}
          />
        );
      })}
    </>
  );
}

export function BrandMark({
  size = 20,
  showWordmark,
  variant = "lockup",
  motion,
  className = "",
  wordmarkClassName = "",
  "aria-label": ariaLabel,
}: BrandMarkProps): React.JSX.Element {
  const effectiveShowWordmark = showWordmark ?? variant === "lockup";

  const renderSvg = (): React.JSX.Element => {
    switch (variant) {
      case "tile":
        return (
          <svg
            width={size}
            height={size}
            viewBox="0 0 48 48"
            role={ariaLabel && !effectiveShowWordmark ? "img" : undefined}
            aria-label={ariaLabel && !effectiveShowWordmark ? ariaLabel : undefined}
            aria-hidden={ariaLabel && !effectiveShowWordmark ? undefined : "true"}
            className="shrink-0"
          >
            <rect width="48" height="48" rx="11" fill="#09090b" />
            <g transform="translate(8 8) scale(1.142857)">
              <MarkSquares motion={motion} />
            </g>
          </svg>
        );
      case "lockup":
      case "mark-only":
        return (
          <svg
            width={size}
            height={size}
            viewBox="0 0 28 28"
            role={ariaLabel && !effectiveShowWordmark ? "img" : undefined}
            aria-label={ariaLabel && !effectiveShowWordmark ? ariaLabel : undefined}
            aria-hidden={ariaLabel && !effectiveShowWordmark ? undefined : "true"}
            className="shrink-0"
          >
            <MarkSquares motion={motion} />
          </svg>
        );
      default: {
        const _exhaustive: never = variant;
        return _exhaustive;
      }
    }
  };

  if (!effectiveShowWordmark) {
    return className ? <span className={`inline-flex items-center ${className}`}>{renderSvg()}</span> : renderSvg();
  }

  return (
    <span
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-1.5 ${className}`.trim()}
    >
      {renderSvg()}
      <span className={`font-sans font-[640] tracking-tight text-fg ${wordmarkClassName}`.trim()}>
        Keelway
      </span>
    </span>
  );
}
