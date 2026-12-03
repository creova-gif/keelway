/**
 * Ambient gradient field for Sorvex Labs heroes — the soft aurora wash
 * used across research-lab sites (blurred radial color fields on a fine
 * grid). Pure CSS, decorative, aria-hidden, and frozen under
 * prefers-reduced-motion via the [data-labs] .labs-drift rule.
 */
export function LabsAurora({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none ${className}`}>
      <div className="labs-aurora labs-drift absolute inset-0">
        <div className="labs-aurora-blob labs-aurora-1" />
        <div className="labs-aurora-blob labs-aurora-2" />
        <div className="labs-aurora-blob labs-aurora-3" />
      </div>
    </div>
  );
}
