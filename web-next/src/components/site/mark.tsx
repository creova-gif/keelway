const MARK_SQUARES = [
  { x: 1.5, y: 1.5, accent: true },
  { x: 15, y: 1.5, accent: false },
  { x: 1.5, y: 15, accent: false },
  { x: 15, y: 15, accent: true },
] as const;

/* 2×2 rounded-square grid mark — shared geometry with
   docs/design/assets/brand/*.svg and the Sorvex Labs mark. */
export function Mark({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      aria-hidden="true"
      className="inline-block shrink-0"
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
