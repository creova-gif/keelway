import React, { useMemo, useState } from "react";
import { renderMarkdownPreview } from "@/components/platform/markdownPreview";
import { Button } from "@/components/ui/Button";
import { SearchField } from "@/components/ui/FilterBar";

/* ==========================================================================
   Operator Help Center — Paper 25.21
   Task-first help index: find the right procedure before touching the runtime.
   Every entry describes shipped behavior; nothing here is aspirational.
   ========================================================================== */

export interface HelpGuide {
  id: string;
  section: "Getting started" | "Governance" | "Operations" | "Security";
  title: string;
  summary: string;
  body: string;
}

export const HELP_GUIDES: readonly HelpGuide[] = [
  {
    id: "guide-first-run",
    section: "Getting started",
    title: "First-run checklist",
    summary: "Install, pick a model, check egress posture, confirm the receipt chain — in that order.",
    body: `# First-run checklist

Work through these four steps once per workspace. Each one has a verification you can run immediately.

## 1. Install

- [x] Keelway gateway and studio are running on this machine
- [x] Open this app at the local studio URL — no cloud account is involved

## 2. Model

- [x] A local open-weight model is registered (Ollama or vLLM)
- [x] Routing explains which tier answered each request — check **Routing** before assuming a model ran

## 3. Egress

- [x] Confirm the air-gap posture in **Settings → Security** matches your data classification
- [x] Private or classified payloads must never leave the machine — the runtime fails closed if they try

## 4. Receipt

- [ ] Run a governed action and confirm a receipt lands in the Record
- [ ] Verify the chain: \`keelway record verify\` or the audit verify endpoint

If any step fails, stop and fix it before onboarding agents — every later guarantee builds on these four.`,
  },
  {
    id: "guide-companion",
    section: "Getting started",
    title: "Pair the mobile companion",
    summary: "Optional phone pairing via single-use code — scoped phone role, revocable anytime.",
    body: `# Pair the mobile companion

The companion app is optional. Keelway is fully local-first; pairing only enables the phone surface.

## Pairing ceremony

1. In **Marketplace → Account · optional**, choose **Start pairing**
2. The runtime mints a single-use code — it is shown once and only its hash is stored
3. Enter the code in the mobile app on the same network
4. The phone receives a scoped \`phone\`-role token — it can monitor and approve one step at a time, nothing more

## Revocation

Every paired device is listed under **Paired devices** with its last-seen time. **Revoke** takes effect on the device's next request. Remote egress still requires posture approval — a paired phone can never widen the air-gap boundary.`,
  },
  {
    id: "guide-p10",
    section: "Governance",
    title: "P-10 approval model",
    summary: "Tiered autonomy: safe reads run free, governed writes queue, external sends need a human.",
    body: `# P-10 approval model

Keelway sorts every agent action into three tiers before it runs.

## The three tiers

- **Tier 1 — Safe**: read-only analysis, evaluation, drafting. Runs without asking.
- **Tier 2 — Governed**: file writes, test runs inside approved worktrees. Runs under declared scopes.
- **Tier 3 — High risk**: external network egress, git push, deploys. Requires a cryptographic human approval.

## Working the queue

Pending Tier-3 proposals collect in **Tasks → Approvals**. Each card shows the exact payload preview before you decide — approve once, allow scoped repeats, or deny. There is deliberately no bulk approve: each decision is a security decision.

## Scoped rules

An approval can mint a scoped rule (tool + path + optional model binding) so the same class of action doesn't re-prompt. Rules expire, and prompt-bound rules re-confirm if the model drifts.`,
  },
  {
    id: "guide-receipts",
    section: "Governance",
    title: "Receipt audit trail",
    summary: "Append-only hash-chained record of governed actions — verifiable offline.",
    body: `# Receipt audit trail

Every governed action appends an entry to the Record: actor, action, resource, decision, and a hash chained to the previous entry. Tampering with any entry breaks verification of everything after it.

## Verify

- \`keelway record verify\` checks the chain end to end
- The audit export produces a bundle you can verify independently — receipts are signed digests, not screenshots

## Offline honesty

When the runtime is unreachable, cached data is labeled **UNVERIFIED** rather than presented as live. A receipt you can't re-check is a claim, not proof — the UI says so instead of implying freshness.`,
  },
  {
    id: "guide-egress",
    section: "Governance",
    title: "Data egress posture",
    summary: "Air-gap is a posture, not a setting you flip casually — understand what it blocks.",
    body: `# Data egress posture

Keelway's air-gap control decides whether requests may reach external model providers at all.

## What air-gap does

- **On**: only local open-weight models may serve requests. Any attempt to route a private or classified payload to a cloud provider raises a hard failure — it does not silently downgrade.
- **Off**: authorized provider keys may serve requests, still under RBAC and per-request privacy flags.

## The honest caveat

Air-gap governs *model inference egress*. Marketplace installs, package scans, and pairing all happen over your local network — nothing phones home. If you need a guarantee about a specific payload, check the request's privacy flag before sending, not after.`,
  },
  {
    id: "guide-airgap-setup",
    section: "Operations",
    title: "Air-gap model setup",
    summary: "Register a local model so governed work never depends on a network.",
    body: `# Air-gap model setup

## Register a local model

1. Run Ollama or vLLM on the same machine (or a trusted LAN host)
2. Pull an open-weight model — \`ollama pull qwen2.5\` or your preferred checkpoint
3. In Keelway, confirm the model appears under model routing; OpenCore weights carry $0 markup

## Verify it answers

Send a governed request and check **Routing** — the response should name the local tier, not a frontier provider. If air-gap is on and no local model is registered, requests fail closed by design.

## Multiple models

You can register several local checkpoints and let routing pick per task. The point of air-gap is that *every* answer came from infrastructure you control — the receipt records which model actually ran.`,
  },
  {
    id: "guide-offline",
    section: "Operations",
    title: "Offline & fallback behavior",
    summary: "What the app does when the runtime is unreachable — read-only, honestly labeled.",
    body: `# Offline & fallback behavior

The studio degrades deliberately rather than guessing.

## What still works offline

- Browsing the last synced catalog, docs, and task lists
- Reading cached receipts and audit history
- Anything already stored in this browser

## What doesn't

- Approvals, installs, publishes, and any mutation — these need the runtime and will say so
- Live status claims — the runtime health probe reports unreachable instead of showing stale "healthy"

## The labeling rule

Fallback data is marked **UNVERIFIED** or described as bundled/cached wherever it appears. If a number matters for a decision, re-check it against a live runtime before relying on it.`,
  },
  {
    id: "guide-vault-health",
    section: "Operations",
    title: "Vault & disk health",
    summary: "Where secrets live, how to check runtime health, and what the doctor reports.",
    body: `# Vault & disk health

## Secrets

API keys and tokens live in the encrypted vault, never in plaintext config or the repo. Scoped keys can be minted per integration and revoked independently — see **Settings → Keys**.

## Health checks

The status bar's runtime probe reports live/degraded/unreachable. For a deeper pass, the system doctor enumerates gateway, vault, storage, and sandbox checks — run it before blaming the UI for a failure.

## Disk pressure

Receipts, tapes, and caches grow over time. The audit export and retention settings (ephemeral → WORM) control how long governed history is kept — pick the mode that matches your compliance needs before you need it.`,
  },
  {
    id: "guide-redaction",
    section: "Security",
    title: "Secrets & PII redaction",
    summary: "Credentials never appear in tapes, logs, receipts, or diagnostic bundles.",
    body: `# Secrets & PII redaction

## The rule

API keys, bearer tokens, passwords, and private certificates are stripped before anything is written to a flight-recorder tape, audit entry, error message, or exported bundle. If you see what looks like a secret in the UI, that's a bug — report it.

## What this means for you

- You can share receipts and audit exports without leaking credentials
- The **Report issue** bundle below contains counts and public digests only — never prompts, file paths, or tokens
- Error disclosures are sanitized at the API boundary; internal stack traces never reach the client

## Your part

Don't paste secrets into prompts, doc bodies, or issue descriptions. The vault exists so you never need to.`,
  },
  {
    id: "guide-signed-packs",
    section: "Security",
    title: "Install signed packs",
    summary: "Every marketplace package is scanned and digest-pinned before it can install.",
    body: `# Install signed packs

## Before a package installs

- Its manifest is scanned for prompt-injection patterns, exec hooks, unscoped writes, and embedded secrets
- A deterministic SHA-256 digest pins the exact manifest — what you scanned is what installs
- Unsigned or flagged packages cannot be installed; they show as inert with the finding listed

## What install grants

An installed package gets scoped write paths you configure — never wildcard root access. Publishing your own package runs the same scan first and requires P-10 approval.

## Air-gap mirror

For fully offline environments, the K-Hub air-gap mirror panel replicates verified packages to a local registry so installs never touch a remote catalog.`,
  },
];

const QUICK_TOPICS: ReadonlyArray<{ label: string; guideId: string }> = [
  { label: "First run", guideId: "guide-first-run" },
  { label: "P-10 approvals", guideId: "guide-p10" },
  { label: "Air-gap setup", guideId: "guide-airgap-setup" },
  { label: "Receipts explained", guideId: "guide-receipts" },
];

const KEYBOARD_SHORTCUTS: ReadonlyArray<{ keys: string; action: string }> = [
  { keys: "⌘K / Ctrl+K", action: "Open command palette" },
  { keys: "F6 / Shift+F6", action: "Cycle landmark regions" },
  { keys: "⌘1 / ⌘2 / ⌘3", action: "Focus rail / main / review drawer" },
  { keys: "⌘J", action: "Toggle logs drawer" },
  { keys: "⌘⇧A", action: "Jump to pending approvals" },
  { keys: "⌘⇧R", action: "Open Record (desktop app)" },
  { keys: "J / K or ↑ / ↓", action: "Move through queue lists" },
  { keys: "Enter / V", action: "Open selected item" },
  { keys: "A / S / D", action: "Allow once / scoped rule / deny (approval queue)" },
  { keys: "Esc", action: "Close dialogs and drawers" },
];

const HELP_SECTIONS = ["Getting started", "Governance", "Operations", "Security"] as const;

export function OperatorHelpCenter(): React.JSX.Element {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGuideId, setSelectedGuideId] = useState<string>(HELP_GUIDES[0].id);
  const [bundlePreview, setBundlePreview] = useState<string | null>(null);

  const filteredGuides = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return HELP_GUIDES;
    return HELP_GUIDES.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.summary.toLowerCase().includes(q) ||
        g.section.toLowerCase().includes(q) ||
        g.body.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const activeGuide = useMemo(
    () => HELP_GUIDES.find((g) => g.id === selectedGuideId) ?? HELP_GUIDES[0],
    [selectedGuideId],
  );

  const buildDiagnosticBundle = (): Record<string, unknown> => {
    const theme =
      typeof document !== "undefined"
        ? document.documentElement.getAttribute("data-theme") ?? "dark"
        : "dark";
    return {
      bundleId: `D-${Date.now().toString(36).toUpperCase()}`,
      generatedAt: new Date().toISOString(),
      surface: "keelway-dev-app",
      theme,
      helpGuidesIndexed: HELP_GUIDES.length,
      redaction: "counts, versions, and public digests only — prompts, file paths, tokens, and secrets are never included",
    };
  };

  const handlePreviewBundle = () => {
    setBundlePreview(JSON.stringify(buildDiagnosticBundle(), null, 2));
  };

  const handleDownloadBundle = () => {
    const blob = new Blob([JSON.stringify(buildDiagnosticBundle(), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `keelway-diagnostics-${Date.now().toString(36)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-label="Operator help center" className="space-y-5">
      <div className="space-y-1">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">Help · Operator Documentation</p>
        <h2 className="text-base font-semibold text-fg">Find the right procedure before you touch the runtime.</h2>
      </div>

      <SearchField
        label="Search guides, commands, receipt fields, or exact policy terms"
        aria-label="Search help guides"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Search guides, commands, receipt fields, or exact policy terms…"
      />

      <div role="group" aria-label="Quick help topics" className="flex flex-wrap gap-1.5">
        {QUICK_TOPICS.map((topic) => (
          <button
            key={topic.guideId}
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSelectedGuideId(topic.guideId);
            }}
            className="rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] text-fg-muted transition-colors duration-fast hover:border-accent/40 hover:text-fg"
          >
            {topic.label}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <nav aria-label="Help index" className="space-y-4 lg:col-span-4">
          {HELP_SECTIONS.map((section) => {
            const entries = filteredGuides.filter((g) => g.section === section);
            if (entries.length === 0) return null;
            return (
              <div key={section} className="space-y-1.5">
                <h3 className="font-mono text-[10px] uppercase tracking-[0.12em] text-fg-dim">{section}</h3>
                <ul className="space-y-1">
                  {entries.map((guide) => {
                    const isActive = guide.id === activeGuide.id;
                    return (
                      <li key={guide.id}>
                        <button
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => setSelectedGuideId(guide.id)}
                          className={`w-full rounded-sm border px-2.5 py-2 text-start transition-colors duration-fast ${
                            isActive
                              ? "border-accent/60 bg-accent-subtle"
                              : "border-border bg-surface hover:border-border-strong"
                          }`}
                        >
                          <span className={`block text-xs font-medium ${isActive ? "text-accent" : "text-fg"}`}>
                            {guide.title}
                          </span>
                          <span className="mt-0.5 block line-clamp-2 text-[11px] text-fg-muted">{guide.summary}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
          {filteredGuides.length === 0 ? (
            <p className="rounded-sm border border-border bg-chrome px-3 py-2 text-xs text-fg-muted">
              No guides match “{searchQuery}”. Try a policy term like <em>air-gap</em>, <em>P-10</em>, or{" "}
              <em>receipt</em>.
            </p>
          ) : null}
        </nav>

        <section
          aria-label="Selected help guide"
          className="space-y-3 rounded-md border border-border-strong bg-surface p-4 lg:col-span-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-wide text-accent">{activeGuide.section}</span>
              <h3 className="text-sm font-semibold text-fg">{activeGuide.title}</h3>
            </div>
            <span className="font-mono text-[10px] text-fg-dim">{activeGuide.id}</span>
          </div>
          <div aria-label="Guide content" className="space-y-2.5">
            {renderMarkdownPreview(activeGuide.body.replace(/^# [^\n]*\n/, ""))}
          </div>
        </section>

        <aside aria-label="Help reference" className="space-y-4 lg:col-span-3">
          <section aria-label="Keyboard shortcuts" className="space-y-2 rounded-md border border-border-strong bg-surface p-3.5">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.12em] text-fg-dim">Keyboard shortcuts</h3>
            <dl className="space-y-1.5">
              {KEYBOARD_SHORTCUTS.map((s) => (
                <div key={s.keys} className="flex items-baseline justify-between gap-2">
                  <dt className="font-mono text-[10px] text-accent">{s.keys}</dt>
                  <dd className="text-right text-[11px] text-fg-muted">{s.action}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-label="Report an issue" className="space-y-2 rounded-md border border-border-strong bg-surface p-3.5">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.12em] text-fg-dim">Report an issue</h3>
            <p className="text-[11px] text-fg-muted">
              Builds a diagnostic bundle locally — counts and public digests only. Secrets, PII, prompts, and
              file paths are removed before anything is written.
            </p>
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" onClick={handlePreviewBundle}>
                Preview bundle
              </Button>
              <Button size="sm" variant="primary" onClick={handleDownloadBundle}>
                Download .json
              </Button>
              {bundlePreview !== null ? (
                <Button size="sm" variant="ghost" onClick={() => setBundlePreview(null)}>
                  Cancel
                </Button>
              ) : null}
            </div>
            {bundlePreview !== null ? (
              <pre
                aria-label="Diagnostic bundle preview"
                className="max-h-56 overflow-auto rounded-xs border border-border bg-code p-2 font-mono text-[10px] text-fg-muted"
              >
                {bundlePreview}
              </pre>
            ) : null}
          </section>
        </aside>
      </div>
    </section>
  );
}
