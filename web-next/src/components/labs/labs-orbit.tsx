/**
 * Animated orbital figure for the Sorvex Labs homepage hero.
 * Pure SVG + CSS keyframes (globals.css, [data-labs] scope) — decorative,
 * aria-hidden, and frozen under prefers-reduced-motion.
 */
export function LabsOrbit({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 480 480"
      fill="none"
      aria-hidden="true"
      className={className}
      role="presentation"
    >
      <defs>
        <radialGradient id="labs-orbit-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.14" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="240" cy="240" r="220" fill="url(#labs-orbit-glow)" />

      {/* orbit rings — counter-rotating groups */}
      <g className="labs-orbit-rotor-slow" style={{ transformOrigin: "240px 240px" }}>
        <ellipse cx="240" cy="240" rx="205" ry="86" transform="rotate(-16 240 240)" stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="2 6" />
        <g transform="rotate(-16 240 240)">
          <circle cx="445" cy="240" r="4" fill="var(--accent)" />
          <circle cx="445" cy="240" r="9" fill="none" stroke="var(--accent)" strokeWidth="1" opacity="0.4" className="labs-pulse" />
        </g>
      </g>

      <g className="labs-orbit-rotor-rev" style={{ transformOrigin: "240px 240px" }}>
        <ellipse cx="240" cy="240" rx="160" ry="150" transform="rotate(24 240 240)" stroke="var(--border-subtle)" strokeWidth="1" />
        <g transform="rotate(24 240 240)">
          <circle cx="400" cy="240" r="3" fill="var(--fg-muted)" />
          <circle cx="80" cy="240" r="2.4" fill="var(--fg-dim)" />
        </g>
      </g>

      <g className="labs-orbit-rotor" style={{ transformOrigin: "240px 240px" }}>
        <ellipse cx="240" cy="240" rx="120" ry="52" transform="rotate(-38 240 240)" stroke="var(--border-strong)" strokeWidth="1" strokeDasharray="1 5" />
        <g transform="rotate(-38 240 240)">
          <circle cx="360" cy="240" r="3.4" fill="var(--fg-primary)" />
          <circle cx="120" cy="240" r="2.6" fill="var(--fg-muted)" />
        </g>
      </g>

      {/* nucleus */}
      <circle cx="240" cy="240" r="26" fill="none" stroke="var(--accent)" strokeWidth="1" opacity="0.5" className="labs-pulse" />
      <circle cx="240" cy="240" r="10" fill="var(--accent)" />
      <circle cx="240" cy="240" r="4" fill="var(--bg-canvas)" />

      {/* sparse field stars */}
      {[
        [60, 90], [420, 70], [90, 400], [400, 410], [150, 60], [330, 430],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={i % 2 ? 1.4 : 2} fill="var(--fg-dim)" className="labs-pulse" style={{ animationDelay: `${i * 0.7}s` }} />
      ))}
    </svg>
  );
}
