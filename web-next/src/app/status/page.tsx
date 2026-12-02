import type { Metadata } from "next";
import Link from "next/link";
import { StatusBoard } from "@/components/site/status-board";

export const metadata: Metadata = {
  alternates: { canonical: "/status" },
  title: "Status — Keelway",
  description:
    "Live status for Keelway's hosted surfaces. The desktop app, CLI, and local runtime run on your machine — their status is yours.",
};

const RELEASES_URL = "https://github.com/creova-gif/keelway/releases";
const ADVISORIES_URL = "https://github.com/creova-gif/keelway/security/advisories";

export default function StatusPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-16 sm:px-8 sm:py-24">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
        Status
      </p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight text-fg">
        What we can actually see.
      </h1>
      <p className="mt-4 max-w-xl text-sm leading-6 text-fg-muted">
        Keelway is local-first: the desktop app, CLI, and runtime execute on your
        machine, so there is no hosted fleet to report on. This page monitors the
        surfaces we operate — this site and its API — live from your browser.
      </p>

      <div className="mt-12">
        <StatusBoard />
      </div>

      <div className="mt-14 grid gap-6 border-t border-border pt-10 sm:grid-cols-3">
        <div>
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg">
            Update feed
          </h2>
          <p className="mt-3 text-sm leading-6 text-fg-muted">
            Every release is tagged and checksum-signed on GitHub — that is the
            update channel, and it is the record.
          </p>
          <a
            href={RELEASES_URL}
            target="_blank"
            rel="noopener"
            className="mt-3 inline-block text-sm text-fg-muted transition-colors hover:text-fg"
          >
            GitHub Releases →
          </a>
        </div>
        <div>
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg">
            Incidents &amp; postmortems
          </h2>
          <p className="mt-3 text-sm leading-6 text-fg-muted">
            Security issues are disclosed through GitHub Security Advisories and
            summarized in the changelog — nothing is buried.
          </p>
          <a
            href={ADVISORIES_URL}
            target="_blank"
            rel="noopener"
            className="mt-3 inline-block text-sm text-fg-muted transition-colors hover:text-fg"
          >
            Security advisories →
          </a>
        </div>
        <div>
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg">
            Something broken?
          </h2>
          <p className="mt-3 text-sm leading-6 text-fg-muted">
            File an issue on the repository or{" "}
            <Link href="/contact" className="text-fg underline underline-offset-2 transition-colors hover:text-accent">
              contact us
            </Link>{" "}
            — include what you ran and what the tape recorded.
          </p>
        </div>
      </div>
    </main>
  );
}
