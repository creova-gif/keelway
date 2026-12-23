import type React from "react";

/**
 * Evidence-verification verdicts surfaced by the `keelway-evidence` layer.
 * These are DISTINCT claims, not a ladder of trust:
 * - `signature-valid` — the bundle signature verifies against a key
 * - `integrity-verified` — content hashes / Merkle chain recompute clean
 * - `signer-trusted` — the signing identity is pinned/trusted for this org
 * - `confinement-evidence` — sandbox/air-gap confinement evidence is present
 * - `policy-evidence` — policy-evaluation evidence is present
 * - `unverified` — present but not yet verified
 * - `unsigned` — the artifact carries no signature at all
 * - `missing` — the expected evidence is absent
 * - `failed` — verification ran and failed
 */
export type EvidenceVerdict =
  | "signature-valid"
  | "integrity-verified"
  | "signer-trusted"
  | "confinement-evidence"
  | "policy-evidence"
  | "unverified"
  | "unsigned"
  | "missing"
  | "failed";

export interface VerdictBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  verdict: EvidenceVerdict;
  /** Extra mono detail after the label (e.g. key id, hash prefix). */
  detail?: string;
  labelOverride?: string;
}

interface VerdictSpec {
  glyph: string;
  label: string;
  classes: string;
}

const VERDICT_SPECS: Record<EvidenceVerdict, VerdictSpec> = {
  // Verified claims — brass accent, distinct glyphs per claim.
  "signature-valid": {
    glyph: "✓",
    label: "Signature valid",
    classes: "text-accent bg-accent-subtle border-accent/40",
  },
  "integrity-verified": {
    glyph: "▣",
    label: "Integrity verified",
    classes: "text-accent bg-accent-subtle border-accent/40",
  },
  "signer-trusted": {
    glyph: "⚿",
    label: "Signer trusted",
    classes: "text-accent bg-accent-subtle border-accent/40",
  },
  // Evidence-present verdicts — starboard green, "present" not "trusted".
  "confinement-evidence": {
    glyph: "▨",
    label: "Confinement evidence",
    classes: "text-ok bg-ok-subtle border-ok/40",
  },
  "policy-evidence": {
    glyph: "§",
    label: "Policy evidence",
    classes: "text-ok bg-ok-subtle border-ok/40",
  },
  // Non-verified outcomes — muted, never accent/ok.
  unverified: {
    glyph: "?",
    label: "Unverified",
    classes: "text-fg-muted bg-surface-elevated border-border-control/60",
  },
  unsigned: {
    glyph: "○",
    label: "Unsigned",
    classes: "text-fg-muted bg-surface-elevated border-border-strong",
  },
  // `missing` is deliberately hollow + dashed: absent evidence must never
  // read as verified — no fill, no status color, open diamond glyph.
  missing: {
    glyph: "◇",
    label: "Missing",
    classes: "text-fg-muted bg-transparent border-dashed border-border-control",
  },
  failed: {
    glyph: "✗",
    label: "Verification failed",
    classes: "text-danger bg-danger-subtle border-danger/45",
  },
};

/**
 * Evidence-verdict chip. Signature validity ≠ signer trust ≠ integrity —
 * each verdict is a distinct claim with its own label and glyph; color is
 * redundant reinforcement, never the sole carrier. `missing` renders a
 * dashed hollow chip so absent evidence can never look verified, and no
 * non-verified verdict may borrow the accent or ok tones.
 */
export function VerdictBadge({
  verdict,
  detail,
  labelOverride,
  className = "",
  ...rest
}: VerdictBadgeProps): React.JSX.Element {
  const spec = VERDICT_SPECS[verdict];
  const label = labelOverride ?? spec.label;

  return (
    <span
      data-verdict={verdict}
      className={`inline-flex items-center gap-1 rounded-xs border px-1.5 py-0.5 font-mono text-badge font-medium whitespace-nowrap select-none ${spec.classes} ${className}`.trim()}
      {...rest}
    >
      <span aria-hidden="true" className="leading-none">
        {spec.glyph}
      </span>
      <span>{detail ? `${label} · ${detail}` : label}</span>
    </span>
  );
}
