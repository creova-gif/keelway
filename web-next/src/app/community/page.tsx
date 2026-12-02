import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  alternates: { canonical: "/community" },
  title: "Community — Keelway",
  description:
    "Where to find Keelway — source-available core on GitHub, issues and releases, docs, and a direct line to the team.",
};

const REPO_URL = "https://github.com/creova-gif/keelway";
const ISSUES_URL = "https://github.com/creova-gif/keelway/issues";
const RELEASES_URL = "https://github.com/creova-gif/keelway/releases";
const ADVISORIES_URL = "https://github.com/creova-gif/keelway/security/advisories";

const CHANNELS = [
  {
    title: "GitHub",
    body: "The source-available core — Apache-2.0, every commit on the record. Issues for bugs, discussions in pull requests, releases with signed checksums and SBOMs.",
    links: [
      { label: "Repository", href: REPO_URL },
      { label: "Issues", href: ISSUES_URL },
      { label: "Releases", href: RELEASES_URL },
    ],
  },
  {
    title: "Documentation",
    body: "Everything is versioned in the repo — quickstart, architecture, security standards, and the agent engineering contract. Nothing lives only in a chat.",
    links: [
      { label: "Docs index", href: "/docs" },
      { label: "Changelog", href: "/changelog" },
      { label: "Status", href: "/status" },
    ],
  },
  {
    title: "Security disclosure",
    body: "Found a vulnerability? Report it through GitHub Security Advisories or the contact form — do not open a public issue. We acknowledge receipts on the tape either way.",
    links: [
      { label: "Advisories", href: ADVISORIES_URL },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    title: "The lab",
    body: "Keelway is built by Sorvex Labs — research notes, security posture, and the principles behind the platform live on the Labs site.",
    links: [{ label: "Sorvex Labs", href: "/labs" }],
  },
] as const;

export default function CommunityPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-16 sm:px-8 sm:py-24">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
        Community
      </p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight text-fg">
        Pull up a chair.
      </h1>
      <p className="mt-4 max-w-xl text-sm leading-6 text-fg-muted">
        No paid community tier, no walled garden — the repository is the
        community. Feedback, bugs, and contributions all land in the same place:
        the record.
      </p>

      <div className="mt-14 grid gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-2">
        {CHANNELS.map((c) => (
          <section key={c.title} aria-label={c.title} className="bg-surface p-6">
            <h2 className="text-[15px] font-semibold tracking-tight text-fg">{c.title}</h2>
            <p className="mt-3 text-sm leading-6 text-fg-muted">{c.body}</p>
            <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
              {c.links.map((l) =>
                l.href.startsWith("http") ? (
                  <li key={l.label}>
                    <a
                      href={l.href}
                      target="_blank"
                      rel="noopener"
                      className="text-sm text-fg-muted transition-colors hover:text-fg"
                    >
                      {l.label} ↗
                    </a>
                  </li>
                ) : (
                  <li key={l.label}>
                    <Link href={l.href} className="text-sm text-fg-muted transition-colors hover:text-fg">
                      {l.label} →
                    </Link>
                  </li>
                ),
              )}
            </ul>
          </section>
        ))}
      </div>

      <p className="mt-10 font-mono text-[10px] uppercase tracking-[0.18em] text-fg-muted">
        Contributing — read{" "}
        <a
          href={`${REPO_URL}/blob/main/AGENTS.md`}
          target="_blank"
          rel="noopener"
          className="text-fg underline underline-offset-2 transition-colors hover:text-accent"
        >
          AGENTS.md
        </a>{" "}
        first; it is the engineering contract, machine- and human-readable.
      </p>
    </main>
  );
}
