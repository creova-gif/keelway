import type { Metadata } from "next";
import Link from "next/link";
import { Chip } from "@/components/ui/chip";
import { InstallCommand } from "@/components/site/install-command";
import { AgentSetupPrompt } from "@/components/site/agent-setup-prompt";

export const metadata: Metadata = {
  alternates: { canonical: "/downloads" },
  title: "Downloads — Keelway",
  description:
    "Install Keelway — one-line CLI installer, Python wheel, and source build. Desktop installers ship when signed artifacts are published.",
};

const RELEASES_URL = "https://github.com/creova-gif/keelway/releases";
const REPO_URL = "https://github.com/creova-gif/keelway";

const CLI_ROWS = [
  {
    label: "Install script",
    note: "curl -fsSL raw.githubusercontent.com/creova-gif/keelway/main/web-next/public/install.sh | sh — isolated venv, no sudo",
    status: "available",
  },
  {
    label: "Python wheel",
    note: "pip install keelway — published on GitHub Releases with SHA256SUMS",
    status: "available",
  },
  {
    label: "Source",
    note: "git clone + make dev — Apache-2.0, audit everything",
    status: "available",
  },
] as const;

const DESKTOP_ROWS = [
  { os: "macOS", arch: "arm64 + x64", status: "not yet published" },
  { os: "Windows", arch: "x64", status: "not yet published" },
  { os: "Linux", arch: "deb + AppImage", status: "not yet published" },
] as const;

export default function DownloadsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-16 sm:px-8 sm:py-24">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
        Downloads
      </p>
      <h1 className="mt-6 max-w-3xl text-5xl font-semibold tracking-tight text-fg sm:text-6xl">
        Get Keelway.
      </h1>
      <p className="mt-6 max-w-xl text-base leading-7 text-fg-muted">
        The CLI and runtime install in one command. Desktop installers appear
        here when signed artifacts are published — we don&apos;t link binaries
        we can&apos;t verify.
      </p>

      <div className="mt-14">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent">
          CLI &amp; runtime
        </p>
        <div className="mt-6">
          <InstallCommand />
        </div>
        <ul className="mt-6 divide-y divide-border border-y border-border">
          {CLI_ROWS.map((r) => (
            <li key={r.label} className="flex flex-col gap-1 px-1 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
              <div>
                <p className="text-[14px] font-medium text-fg">{r.label}</p>
                <p className="mt-0.5 font-mono text-[11px] text-fg-muted">{r.note}</p>
              </div>
              <Chip variant="sealed">{r.status}</Chip>
            </li>
          ))}
        </ul>
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.18em] text-fg-muted">
          Checksums signed · SBOM per release ·{" "}
          <a
            href={RELEASES_URL}
            target="_blank"
            rel="noopener"
            className="text-fg underline underline-offset-2 transition-colors hover:text-accent"
          >
            releases on GitHub
          </a>
        </p>
      </div>

      <div className="mt-16">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent">
          Set up with your coding agent
        </p>
        <p className="mt-4 max-w-xl text-sm leading-6 text-fg-muted">
          Already live in Claude Code, Codex, Cursor, or another repo-capable
          agent? Paste this prompt — it installs Keelway and verifies the
          runtime end to end.
        </p>
        <AgentSetupPrompt />
      </div>

      <div className="mt-16">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
          Desktop app
        </p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-3">
          {DESKTOP_ROWS.map((d) => (
            <li
              key={d.os}
              className="rounded-md border border-border bg-surface p-5"
              aria-label={`${d.os} — ${d.status}`}
            >
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[14px] font-medium text-fg">{d.os}</p>
                <Chip variant="neutral">{d.status}</Chip>
              </div>
              <p className="mt-1 font-mono text-[10px] text-fg-muted">{d.arch}</p>
              <p className="mt-3 text-[12px] leading-5 text-fg-muted">
                The Tauri desktop shell is in the repo — installers publish once
                signing is wired into the release pipeline.
              </p>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-16 border-t border-border pt-12">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
          Included with every install
        </p>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <div>
            <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg">
              Local web app
            </h2>
            <p className="mt-3 text-sm leading-6 text-fg-muted">
              The dev app ships inside every install and binds to loopback —{" "}
              <span className="font-mono text-[12px] text-fg">localhost:8787</span>.
              No account, no cloud dependency.
            </p>
          </div>
          <div>
            <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg">
              Uninstall
            </h2>
            <p className="mt-3 text-sm leading-6 text-fg-muted">
              <span className="font-mono text-[12px] text-fg">install.sh --uninstall</span>{" "}
              removes the runtime and CLI symlink;{" "}
              <span className="font-mono text-[12px] text-fg">--purge</span> also
              removes local data. Your tapes stay yours either way.
            </p>
          </div>
        </div>
      </div>

      <div className="mt-16 flex flex-wrap items-center gap-5 border-t border-border pt-10">
        <Link href="/docs" className="text-sm text-fg-muted transition-colors hover:text-fg">
          Read the quickstart →
        </Link>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener"
          className="text-sm text-fg-muted transition-colors hover:text-fg"
        >
          Build from source →
        </a>
      </div>
    </main>
  );
}
