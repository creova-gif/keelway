import React from "react";

export function renderMarkdownPreview(markdown: string): React.ReactNode {
  const lines = markdown.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let idx = 0;

  while (idx < lines.length) {
    const trimmed = (lines[idx] ?? "").trim();
    if (!trimmed) {
      idx += 1;
      continue;
    }
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim() || "text";
      const codeLines: string[] = [];
      idx += 1;
      while (idx < lines.length && !(lines[idx] ?? "").trim().startsWith("```")) {
        codeLines.push(lines[idx] ?? "");
        idx += 1;
      }
      idx += 1;
      blocks.push(
        <pre key={`code-${idx}`} data-lang={lang} className="overflow-x-auto rounded-xs border border-border bg-code p-2.5 font-mono text-[11px] text-fg">
          <code>{codeLines.join("\n")}</code>
        </pre>,
      );
      continue;
    }
    if (trimmed.startsWith("# ")) {
      blocks.push(<h3 key={`h1-${idx}`} className="text-sm font-semibold text-fg">{trimmed.slice(2)}</h3>);
      idx += 1;
      continue;
    }
    if (trimmed.startsWith("## ") || trimmed.startsWith("### ")) {
      blocks.push(
        <h4 key={`h2-${idx}`} className="text-xs font-semibold text-accent">
          {trimmed.replace(/^#{2,3}\s+/, "")}
        </h4>,
      );
      idx += 1;
      continue;
    }
    if (trimmed.startsWith("- ")) {
      const items: string[] = [];
      while (idx < lines.length && (lines[idx] ?? "").trim().startsWith("- ")) {
        items.push((lines[idx] ?? "").trim().slice(2));
        idx += 1;
      }
      blocks.push(
        <ul key={`ul-${idx}`} className="list-disc space-y-1 ps-4 text-xs text-fg-muted">
          {items.map((item, itemIdx) => {
            if (item.startsWith("[x] ") || item.startsWith("[ ] ")) {
              const checked = item.startsWith("[x] ");
              return (
                <li key={itemIdx} className="-ms-4 flex list-none items-center gap-2 text-fg">
                  <span aria-hidden="true" className={`font-mono text-[11px] ${checked ? "text-ok" : "text-fg-dim"}`}>
                    {checked ? "[x]" : "[ ]"}
                  </span>
                  <span>{item.slice(4)}</span>
                </li>
              );
            }
            return <li key={itemIdx}>{item}</li>;
          })}
        </ul>,
      );
      continue;
    }
    blocks.push(<p key={`p-${idx}`} className="text-xs leading-relaxed text-fg-muted">{trimmed}</p>);
    idx += 1;
  }
  return blocks;
}

