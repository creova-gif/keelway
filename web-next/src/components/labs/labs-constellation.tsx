/**
 * Animated research-constellation figure for the Sorvex Labs homepage
 * and careers heroes. A hub node with mesh-linked satellites — reads as
 * a research network / distributed system, not an atomic orbital.
 * Pure SVG + CSS keyframes (globals.css, [data-labs] scope) —
 * decorative, aria-hidden, and frozen under prefers-reduced-motion.
 */
const NODES: Array<{ x: number; y: number; r: number; accent?: boolean; dim?: boolean }> = [
  { x: 245, y: 92, r: 3 },
  { x: 108, y: 158, r: 4 },
  { x: 372, y: 148, r: 3.4 },
  { x: 392, y: 322, r: 4.2, accent: true },
  { x: 148, y: 352, r: 3 },
  { x: 96, y: 262, r: 2.6, dim: true },
];

const HUB = { x: 240, y: 242 };

/** hub→node spokes plus two lateral mesh links */
const EDGES: Array<[number, number, number, number]> = [
  [HUB.x, HUB.y, 245, 92],
  [HUB.x, HUB.y, 108, 158],
  [HUB.x, HUB.y, 372, 148],
  [HUB.x, HUB.y, 392, 322],
  [HUB.x, HUB.y, 148, 352],
  [HUB.x, HUB.y, 96, 262],
  [108, 158, 245, 92],
  [392, 322, 372, 148],
];

export function LabsConstellation({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 480 480"
      fill="none"
      aria-hidden="true"
      className={className}
      role="presentation"
    >
      <defs>
        <radialGradient id="labs-const-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.14" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx={HUB.x} cy={HUB.y} r="215" fill="url(#labs-const-glow)" />

      {/* mesh edges — dashed stroke reads as flowing data */}
      {EDGES.map(([x1, y1, x2, y2], i) => (
        <line
          key={i}
          x1={x1}
          y1={y1}
          x2={x2}
          y2={y2}
          stroke={i < 6 ? "var(--border-strong)" : "var(--border-subtle)"}
          strokeWidth="1"
          strokeDasharray="2 6"
          className="labs-dash"
          style={{ animationDelay: `${i * 0.18}s` }}
        />
      ))}

      {/* satellite nodes */}
      {NODES.map((n, i) => (
        <g key={i}>
          <circle
            cx={n.x}
            cy={n.y}
            r={n.r + 5}
            fill="none"
            stroke={n.accent ? "var(--accent)" : "var(--border-strong)"}
            strokeWidth="1"
            opacity="0.45"
            className="labs-pulse"
            style={{ animationDelay: `${i * 0.55}s` }}
          />
          <circle
            cx={n.x}
            cy={n.y}
            r={n.r}
            fill={n.accent ? "var(--accent)" : n.dim ? "var(--fg-dim)" : "var(--fg-primary)"}
          />
        </g>
      ))}

      {/* hub — research core */}
      <circle cx={HUB.x} cy={HUB.y} r={30} fill="none" stroke="var(--accent)" strokeWidth="1" opacity="0.5" className="labs-pulse" />
      <circle cx={HUB.x} cy={HUB.y} r={13} fill="none" stroke="var(--accent)" strokeWidth="1" opacity="0.7" />
      <circle cx={HUB.x} cy={HUB.y} r={6} fill="var(--accent)" />
      <circle cx={HUB.x} cy={HUB.y} r={2.4} fill="var(--bg-canvas)" />

      {/* instrument ticks around the field */}
      {[
        [240, 22], [240, 458], [22, 242], [458, 242],
      ].map(([x, y], i) => (
        <g key={i} stroke="var(--border-subtle)" strokeWidth="1">
          <line x1={x as number - 7} y1={y as number} x2={x as number + 7} y2={y as number} />
          <line x1={x as number} y1={(y as number) - 7} x2={x as number} y2={(y as number) + 7} />
        </g>
      ))}

      {/* sparse field nodes */}
      {[
        [60, 96], [418, 76], [88, 402], [404, 416], [158, 58], [336, 428],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 ? 1.4 : 2} fill="var(--fg-dim)" className="labs-pulse" style={{ animationDelay: `${i * 0.7 + 0.4}s` }} />
      ))}
    </svg>
  );
}
