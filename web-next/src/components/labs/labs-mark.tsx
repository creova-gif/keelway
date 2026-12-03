/**
 * Sorvex Labs mark — a research-network glyph: a hub node linked to
 * satellite nodes, drawn in the labs steel accent. Reads as distributed
 * systems / research infra, distinct from both the Keelway K′ product
 * mark and any atomic/orbital motif (28.5).
 */
export function LabsMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* spokes */}
      <g stroke="currentColor" strokeWidth="1" className="text-fg-muted" opacity="0.7">
        <line x1="12" y1="12" x2="5.6" y2="5.8" />
        <line x1="12" y1="12" x2="18.4" y2="6.2" />
        <line x1="12" y1="12" x2="18.2" y2="18.4" />
        <line x1="12" y1="12" x2="5.8" y2="18.2" />
      </g>
      {/* satellite nodes */}
      <g fill="currentColor" className="text-fg-muted">
        <circle cx="5.6" cy="5.8" r="1.5" />
        <circle cx="18.4" cy="6.2" r="1.5" />
        <circle cx="18.2" cy="18.4" r="1.5" />
        <circle cx="5.8" cy="18.2" r="1.3" />
      </g>
      {/* hub */}
      <circle cx="12" cy="12" r="2.6" fill="none" stroke="currentColor" strokeWidth="1" className="text-accent" opacity="0.55" />
      <circle cx="12" cy="12" r="1.7" fill="currentColor" className="text-accent" />
    </svg>
  );
}
