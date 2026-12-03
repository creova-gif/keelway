/**
 * Sorvex Labs mark — an observatory glyph: a nucleus with two orbital
 * arcs, drawn in the labs steel accent. Distinct from the Keelway K′
 * product mark so the two brands read as related but separate (28.5).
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
      <ellipse
        cx="12"
        cy="12"
        rx="10"
        ry="4.2"
        transform="rotate(-18 12 12)"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeDasharray="3 3.2"
        className="text-fg-muted"
      />
      <ellipse
        cx="12"
        cy="12"
        rx="10"
        ry="4.2"
        transform="rotate(28 12 12)"
        stroke="currentColor"
        strokeWidth="1.1"
        className="text-accent"
        opacity="0.85"
      />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" className="text-accent" />
      <circle cx="19.4" cy="8.1" r="1.3" fill="currentColor" className="text-fg" />
    </svg>
  );
}
