/**
 * Small inline SVG figures for the labs subpages. Decorative
 * (aria-hidden), steel-accent on transparent, animated via globals.css
 * keyframes and frozen under prefers-reduced-motion.
 */

/** Research: an adaptation curve approaching a frontier baseline with a
 *  dashed decision-gate threshold — "benchmarks decide what ships". */
export function ResearchGateFigure() {
  return (
    <svg viewBox="0 0 560 220" fill="none" aria-hidden="true" className="w-full" role="presentation">
      {/* baseline */}
      <line x1="40" y1="60" x2="520" y2="60" stroke="var(--fg-muted)" strokeWidth="1" strokeDasharray="4 5" opacity="0.6" />
      <text x="524" y="64" textAnchor="end" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--fg-muted)">frontier baseline</text>
      {/* gate */}
      <line x1="40" y1="120" x2="520" y2="120" stroke="var(--accent)" strokeWidth="1" strokeDasharray="8 6" className="labs-dash" />
      <text x="524" y="124" textAnchor="end" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--accent)">decision gate</text>
      {/* base model */}
      <line x1="40" y1="180" x2="520" y2="180" stroke="var(--border-strong)" strokeWidth="1" />
      <text x="524" y="184" textAnchor="end" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--fg-muted)">base model</text>
      {/* adaptation curve */}
      <path
        d="M40 178 C 160 172, 240 150, 320 128 S 460 96, 505 66"
        pathLength={100}
        stroke="var(--accent)"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        className="labs-draw"
      />
      <circle cx="505" cy="66" r="4" fill="var(--accent)" className="labs-pulse" />
      {/* phase ticks */}
      {[
        [70, "A"], [230, "B"], [400, "C"],
      ].map(([x, label]) => (
        <g key={label as string}>
          <line x1={x as number} y1="196" x2={x as number} y2="204" stroke="var(--border-strong)" strokeWidth="1" />
          <text x={x as number} y="216" textAnchor="middle" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--fg-dim)">Phase {label}</text>
        </g>
      ))}
    </svg>
  );
}

/** Posture: a hash-chained receipt ledger — each block references the
 *  previous hash; tampering breaks the chain. */
export function PostureChainFigure() {
  const blocks = [
    { x: 30, label: "INV-01" },
    { x: 165, label: "INV-04" },
    { x: 300, label: "INV-06" },
    { x: 435, label: "INV-12" },
  ];
  return (
    <svg viewBox="0 0 560 120" fill="none" aria-hidden="true" className="w-full" role="presentation">
      {blocks.map((b, i) => (
        <g key={b.label}>
          {i > 0 && (
            <line
              x1={b.x - 95}
              y1="52"
              x2={b.x - 15}
              y2="52"
              stroke="var(--accent)"
              strokeWidth="1.2"
              strokeDasharray="3 4"
              className="labs-dash"
              opacity="0.8"
            />
          )}
          <rect
            x={b.x - 40}
            y="30"
            width="80"
            height="44"
            rx="4"
            fill="var(--bg-surface)"
            stroke="var(--border-strong)"
            strokeWidth="1"
          />
          <rect
            x={b.x - 40}
            y="30"
            width="80"
            height="6"
            rx="3"
            fill="var(--accent)"
            opacity="0.7"
          />
          <text
            x={b.x}
            y="66"
            textAnchor="middle"
            fontFamily="var(--font-jbmono)"
            fontSize="11"
            fill="var(--fg-muted)"
          >
            {b.label}
          </text>
        </g>
      ))}
      <text x="30" y="104" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--fg-dim)">
        append-only · hash-chained · tamper-evident
      </text>
    </svg>
  );
}
