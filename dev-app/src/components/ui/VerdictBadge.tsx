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
  /** Kit "dot + word" form for dense rows (list rows, ledger, table cells):
   *  leading status dot + word, no pill chrome, no glyph. */
  bare?: boolean;
}

interface VerdictSpec {
  glyph: string;
  label: string;
  /** 8px leading status dot. `bg-current` fills in the word's tone;
   *  hollow/dashed variants mark absent or unchecked evidence. */
  dot: string;
  /** Text tone shared by the chip word and the bare dot+word form. */
  text: string;
  /** Chip chrome — subtle tint + hairline border (dropped in `bare` mode). */
  chip: string;
}

const VERDICT_SPECS: Record<EvidenceVerdict, VerdictSpec> = {
  // Verified claims — brass accent, distinct glyphs per claim.
  "signature-valid": {
    glyph: "✓",
    label: "Signature valid",
    dot: "bg-current",
    text: "text-accent",
    chip: "bg-accent-subtle border-accent/40",
  },
  "integrity-verified": {
    glyph: "▣",
    label: "Integrity verified",
    dot: "bg-current",
    text: "text-accent",
    chip: "bg-accent-subtle border-accent/40",
  },
  "signer-trusted": {
    glyph: "⚿",
    label: "Signer trusted",
    dot: "bg-current",
    text: "text-accent",
    chip: "bg-accent-subtle border-accent/40",
  },
  // Evidence-present verdicts — starboard green, "present" not "trusted".
  "confinement-evidence": {
    glyph: "▨",
    label: "Confinement evidence",
    dot: "bg-current",
    text: "text-ok",
    chip: "bg-ok-subtle border-ok/40",
  },
  "policy-evidence": {
    glyph: "§",
    label: "Policy evidence",
    dot: "bg-current",
    text: "text-ok",
    chip: "bg-ok-subtle border-ok/40",
  },
  // Non-verified outcomes — muted, never accent/ok; hollow dots mark the
  // absence/uncertainty the same way the glyph does.
  unverified: {
    glyph: "?",
    label: "Unverified",
    dot: "border border-current bg-transparent",
    text: "text-fg-muted",
    chip: "bg-surface-elevated border-border-control/60",
  },
  unsigned: {
    glyph: "○",
    label: "Unsigned",
    dot: "border border-current bg-transparent",
    text: "text-fg-muted",
    chip: "bg-surface-elevated border-border-strong",
  },
  // `missing` is deliberately hollow + dashed: absent evidence must never
  // read as verified — no fill, no status color, open diamond glyph. The
  // leading dot inherits the same dashed-hollow treatment.
  missing: {
    glyph: "◇",
    label: "Missing",
    dot: "border border-dashed border-current bg-transparent",
    text: "text-fg-muted",
    chip: "bg-transparent border-dashed border-border-control",
  },
  failed: {
    glyph: "✗",
    label: "Verification failed",
    dot: "bg-current",
    text: "text-danger",
    chip: "bg-danger-subtle border-danger/45",
  },
};

/**
 * Evidence-verdict chip. Signature validity ≠ signer trust ≠ integrity —
 * each verdict is a distinct claim with its own label and glyph; color is
 * redundant reinforcement, never the sole carrier. `missing` renders a
 * dashed hollow chip so absent evidence can never look verified, and no
 * non-verified verdict may borrow the accent or ok tones.
 *
 * Kit grammar (U1): every form leads with an 8px status dot; `bare` renders
 * dot + word with no pill chrome for list rows, ledgers, and table cells.
 */
export function VerdictBadge({
  verdict,
  detail,
  labelOverride,
  bare = false,
  className = "",
  ...rest
}: VerdictBadgeProps): React.JSX.Element {
  const spec = VERDICT_SPECS[verdict];
  const label = labelOverride ?? spec.label;

  const dot = (
    <span
      aria-hidden="true"
      data-status-dot=""
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${spec.dot}`}
    />
  );

  if (bare) {
    return (
      <span
        data-verdict={verdict}
        data-verdict-bare=""
        className={`inline-flex items-center gap-1.5 font-mono text-badge font-medium whitespace-nowrap select-none ${spec.text} ${className}`.trim()}
        {...rest}
      >
        {dot}
        <span>{detail ? `${label} · ${detail}` : label}</span>
      </span>
    );
  }

  return (
    <span
      data-verdict={verdict}
      className={`inline-flex items-center gap-1 rounded-xs border px-1.5 py-0.5 font-mono text-badge font-medium whitespace-nowrap select-none ${spec.text} ${spec.chip} ${className}`.trim()}
      {...rest}
    >
      {dot}
      <span aria-hidden="true" className="leading-none">
        {spec.glyph}
      </span>
      <span>{detail ? `${label} · ${detail}` : label}</span>
    </span>
  );
}
