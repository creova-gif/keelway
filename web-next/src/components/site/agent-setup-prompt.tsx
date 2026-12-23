"use client";

import { useState } from "react";

const PROMPT = `Set up Keelway on this machine. Clone https://github.com/creova-gif/keelway, follow docs/DEVELOPER_QUICKSTART.md, install with the one-line script (curl -fsSL https://raw.githubusercontent.com/creova-gif/keelway/main/web-next/public/install.sh | sh), then run \`keelway dev\` and verify the local app at localhost:8787. Read https://raw.githubusercontent.com/creova-gif/keelway/main/AGENTS.md first for operating rules — privacy fail-closed, BYOK vault, P-10 human gates.`;

export function AgentSetupPrompt() {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(PROMPT);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mt-6">
      <div className="flex max-w-3xl items-start gap-4 overflow-x-auto rounded-md border border-border bg-surface p-4">
        <p className="flex-1 whitespace-pre-wrap font-mono text-[12px] leading-6 text-fg">
          {PROMPT}
        </p>
        <button
          type="button"
          onClick={copy}
          className="shrink-0 rounded-sm border border-border-strong px-2.5 py-1 font-mono text-[11px] text-fg-muted transition-colors hover:bg-surface-raised hover:text-fg"
          aria-label="Copy agent setup prompt"
        >
          {copied ? <span className="text-ok">✓ copied</span> : "copy"}
        </button>
      </div>
      <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.18em] text-fg-muted">
        Paste into Claude Code, Codex, Cursor, or any agent that can clone repos ·{" "}
        <a
          href="/skill.md"
          className="text-fg underline underline-offset-2 transition-colors hover:text-accent"
        >
          SKILL.md
        </a>{" "}
        ·{" "}
        <a
          href="/llms.txt"
          className="text-fg underline underline-offset-2 transition-colors hover:text-accent"
        >
          llms.txt
        </a>
      </p>
    </div>
  );
}
