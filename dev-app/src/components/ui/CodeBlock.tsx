import React, { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

export interface CodeBlockProps extends React.HTMLAttributes<HTMLDivElement> {
  /** The verbatim payload — rendered exactly, never synthesized. */
  code: string;
  /** Language label rendered as a mono chip in the header (e.g. "bash", "json"). */
  language?: string;
  /** Optional human title for the block (left side of the header). */
  title?: string;
  /** Optional file path — mono, bidi-isolated. */
  path?: string;
  /** Cap the code region height; overflow scrolls. */
  maxHeight?: string | number;
  /** Accessible label for the copy button (default "Copy code"). */
  copyLabel?: string;
}

function fallbackCopyToClipboard(text: string): boolean {
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Monospaced code surface with an instrument header: title/path on the left,
 * optional language chip + copy affordance on the right. Copy prefers
 * `navigator.clipboard` and falls back to a hidden-textarea `execCommand`
 * for non-secure contexts — the button always reports its outcome honestly.
 */
export function CodeBlock({
  code,
  language,
  title,
  path,
  maxHeight,
  copyLabel = "Copy code",
  className = "",
  ...rest
}: CodeBlockProps): React.JSX.Element {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current != null) window.clearTimeout(resetTimer.current);
    };
  }, []);

  const handleCopy = async () => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) ok = fallbackCopyToClipboard(code);

    setCopied(ok);
    if (resetTimer.current != null) window.clearTimeout(resetTimer.current);
    if (ok) {
      resetTimer.current = window.setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div
      data-codeblock=""
      className={`overflow-hidden rounded-sm border border-border-strong bg-code ${className}`.trim()}
      {...rest}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-chrome px-3 py-1.5">
        <div className="flex min-w-0 items-baseline gap-2">
          {title ? <span className="truncate text-xs font-medium text-fg">{title}</span> : null}
          {path ? (
            <code dir="ltr" className="unicode-bidi-isolate truncate font-mono text-[11px] text-fg-muted">
              {path}
            </code>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {language ? (
            <span className="rounded-xs border border-border-control/60 bg-surface-elevated px-1.5 py-0.5 font-mono text-badge uppercase text-fg-muted">
              {language}
            </span>
          ) : null}
          <Button size="sm" variant="ghost" aria-label={copyLabel} onClick={() => void handleCopy()}>
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </div>
      <pre
        className="overflow-auto p-3 font-mono text-code text-fg"
        style={maxHeight != null ? { maxHeight } : undefined}
      >
        <code dir="ltr" className="unicode-bidi-isolate">{code}</code>
      </pre>
    </div>
  );
}
