/**
 * Sorvex Labs mark — the shared 2×2 rounded-square grid, drawn on the
 * 28-unit grid used by docs/design/assets/brand/*.svg. Accent pair on the
 * TL/BR diagonal resolves to the labs steel accent via --accent; the
 * neutral pair is theme-aware via --mark-neutral.
 */
const MARK_SQUARES = [
  { x: 1.5, y: 1.5, accent: true },
  { x: 15, y: 1.5, accent: false },
  { x: 1.5, y: 15, accent: false },
  { x: 15, y: 15, accent: true },
] as const;

export function LabsMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {MARK_SQUARES.map((s) =>
        s.accent ? (
          <rect key={`${s.x}-${s.y}`} x={s.x} y={s.y} width="11" height="11" rx="2.5" fill="var(--accent)" />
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
          />
        ),
      )}
    </svg>
  );
}
