/**
 * Instrument-readout figures for the labs subpages — styled like real
 * console artifacts (eval harness output, receipt ledger) rather than
 * abstract diagrams. Decorative (aria-hidden), steel-accent on
 * transparent, animated via globals.css keyframes and frozen under
 * prefers-reduced-motion.
 */

/** Research: eval-harness readout — adaptation curve approaching a
 *  frontier baseline with a dashed decision-gate threshold. Reads as a
 *  benchmark console card, not a marketing chart. */
export function ResearchGateFigure() {
  return (
    <svg viewBox="0 0 560 240" fill="none" aria-hidden="true" className="w-full" role="presentation">
      <defs>
        <pattern id="labs-eval-grid" width="28" height="28" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1" fill="var(--border-subtle)" />
        </pattern>
        <linearGradient id="labs-eval-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* console card */}
      <rect x="8" y="8" width="544" height="224" rx="8" fill="var(--bg-surface)" stroke="var(--border)" />
      <rect x="8" y="8" width="544" height="224" rx="8" fill="url(#labs-eval-grid)" opacity="0.5" />
      {/* header */}
      <circle cx="28" cy="26" r="3" fill="var(--border-strong)" />
      <circle cx="40" cy="26" r="3" fill="var(--border-strong)" />
      <circle cx="52" cy="26" r="3" fill="var(--border-strong)" />
      <text x="68" y="30" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--fg-muted)">
        eval.compare — phase gates
      </text>
      <text x="532" y="30" textAnchor="end" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--fg-dim)">
        harness: in build
      </text>
      <line x1="24" y1="42" x2="536" y2="42" stroke="var(--border)" />

      {/* baseline */}
      <line x1="40" y1="72" x2="520" y2="72" stroke="var(--fg-muted)" strokeWidth="1" strokeDasharray="4 5" opacity="0.6" />
      <text x="524" y="76" textAnchor="end" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--fg-muted)">frontier baseline</text>
      {/* gate */}
      <line x1="40" y1="132" x2="520" y2="132" stroke="var(--accent)" strokeWidth="1" strokeDasharray="8 6" className="labs-dash" />
      <text x="524" y="136" textAnchor="end" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--accent)">decision gate</text>
      {/* base model */}
      <line x1="40" y1="188" x2="520" y2="188" stroke="var(--border-strong)" strokeWidth="1" />
      <text x="524" y="192" textAnchor="end" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--fg-muted)">base model</text>
      {/* area fill under curve */}
      <path
        d="M40 186 C 160 180, 240 158, 320 136 S 460 104, 505 74 L 505 186 Z"
        fill="url(#labs-eval-fill)"
      />
      {/* adaptation curve */}
      <path
        d="M40 186 C 160 180, 240 158, 320 136 S 460 104, 505 74"
        pathLength={100}
        stroke="var(--accent)"
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
        className="labs-draw"
      />
      <circle cx="505" cy="74" r="3.5" fill="var(--accent)" className="labs-pulse" />
      {/* phase ticks */}
      {[
        [70, "A"], [230, "B"], [400, "C"],
      ].map(([x, label]) => (
        <g key={label as string}>
          <line x1={x as number} y1="206" x2={x as number} y2="214" stroke="var(--border-strong)" strokeWidth="1" />
          <text x={x as number} y="226" textAnchor="middle" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--fg-dim)">Phase {label}</text>
        </g>
      ))}
    </svg>
  );
}

/** Posture: receipt-ledger blocks — each entry carries an invariant id
 *  and a hash fragment; dashed links show the chain. Reads as an
 *  append-only audit artifact, not a flowchart. */
export function PostureChainFigure() {
  const blocks = [
    { x: 40, id: "INV-04", hash: "0x7f3a…e91c" },
    { x: 185, id: "INV-06", hash: "0x2be8…41d7" },
    { x: 330, id: "INV-08", hash: "0xc05f…9a3b" },
    { x: 475, id: "INV-12", hash: "0x91d2…7e04" },
  ];
  return (
    <svg viewBox="0 0 560 150" fill="none" aria-hidden="true" className="w-full" role="presentation">
      {blocks.map((b, i) => (
        <g key={b.id}>
          {i > 0 && (
            <g>
              <line
                x1={b.x - 88}
                y1="46"
                x2={b.x - 18}
                y2="46"
                stroke="var(--accent)"
                strokeWidth="1"
                strokeDasharray="3 4"
                className="labs-dash"
                opacity="0.8"
              />
              <path d={`M${b.x - 22} 42 l5 4 -5 4`} stroke="var(--accent)" strokeWidth="1" fill="none" opacity="0.8" />
            </g>
          )}
          <rect
            x={b.x - 45}
            y="18"
            width="90"
            height="56"
            rx="5"
            fill="var(--bg-canvas)"
            stroke="var(--border-strong)"
            strokeWidth="1"
          />
          <rect x={b.x - 45} y="18" width="90" height="5" rx="2.5" fill="var(--accent)" opacity="0.65" />
          <text
            x={b.x}
            y="44"
            textAnchor="middle"
            fontFamily="var(--font-jbmono)"
            fontSize="11"
            fill="var(--fg)"
          >
            {b.id}
          </text>
          <text
            x={b.x}
            y="62"
            textAnchor="middle"
            fontFamily="var(--font-jbmono)"
            fontSize="9"
            fill="var(--fg-muted)"
          >
            {b.hash}
          </text>
        </g>
      ))}
      <text x="20" y="112" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--fg-dim)">
        audit.recorder — append-only · hash-chained · tamper-evident
      </text>
      <text x="540" y="112" textAnchor="end" fontFamily="var(--font-jbmono)" fontSize="10" fill="var(--fg-dim)">
        genesis → head: verified
      </text>
    </svg>
  );
}
