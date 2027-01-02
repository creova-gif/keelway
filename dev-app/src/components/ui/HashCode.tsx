import React, { useState } from "react";

export interface HashCodeProps extends React.HTMLAttributes<HTMLElement> {
  /** The complete hash or digest. Never truncated mid-hash — the kit's
   *  receipt-line rule. Renders in a horizontally scrollable mono field. */
  value: string;
  /** When true, renders as a button that copies the full value on click. */
  copyable?: boolean;
}

function fallbackCopy(text: string): boolean {
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Kit receipt-line hash: full value in a horizontally scrollable mono field
 * (`mono scroll`), optionally with a copy affordance. Never renders a mid-hash
 * `…` — the tail of a hash is evidence, not decoration.
 */
export function HashCode({
  value,
  copyable = false,
  className = "",
  ...rest
}: HashCodeProps): React.JSX.Element {
  const [copied, setCopied] = useState(false);

  const base = `block max-w-full overflow-x-auto whitespace-nowrap font-mono ${className}`.trim();

  if (!copyable) {
    return (
      <code dir="ltr" title={value} className={`unicode-bidi-isolate ${base}`} {...rest}>
        {value}
      </code>
    );
  }

  const handleCopy = async () => {
    let ok = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(value);
        ok = true;
      } catch {
        ok = false;
      }
    }
    if (!ok) ok = fallbackCopy(value);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <button
      type="button"
      dir="ltr"
      title={copied ? "Copied" : value}
      aria-label={copied ? "Copied" : `Copy hash ${value}`}
      onClick={() => void handleCopy()}
      className={`unicode-bidi-isolate rounded-xs text-start transition-colors duration-fast hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${base}`}
      {...rest}
    >
      {copied ? `Copied · ${value}` : value}
    </button>
  );
}
