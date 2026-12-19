import React from "react";
import { BrandMark, type BrandMarkMotion } from "@/components/ui/BrandMark";

export interface BrandLoaderProps {
  /** Mark motion variant. "assemble" for first-paint/suspense, "idle" for data waits. */
  motion?: BrandMarkMotion;
  /** px size of the mark. Defaults to 28. */
  size?: number;
  label?: string;
  className?: string;
}

/** Canonical brand loading indicator — grid mark + mono caption.
 *  Motion spec: docs/design/assets/brand/MOTION.md */
export function BrandLoader({
  motion = "idle",
  size = 28,
  label = "Loading",
  className = "",
}: BrandLoaderProps): React.JSX.Element {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex h-full flex-col items-center justify-center gap-3 ${className}`.trim()}
    >
      <BrandMark size={size} showWordmark={false} motion={motion} />
      <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-fg-dim">{label}</span>
    </div>
  );
}
