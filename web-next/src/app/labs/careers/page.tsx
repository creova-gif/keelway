import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  alternates: { canonical: "/labs/careers" },
  title: "Careers — Sorvex Labs",
  description:
    "Small team. Serious instrument. Join Sorvex Labs — the company behind Keelway — building proof-backed AI infrastructure.",
};

const PRINCIPLES = [
  {
    title: "Proof over promise",
    body: "Every claim ships with a test or a receipt. Marketing pages cite conformance suites, not adjectives.",
  },
  {
    title: "Sovereign by default",
    body: "Customer-owned keys, local-first audit, zero mandatory telemetry. Trust is architecture.",
  },
  {
    title: "Small & sharp",
    body: "Lean team, deep ownership. Everyone ships to production with receipts attached.",
  },
] as const;

const OPENINGS = [
  {
    title: "Founding ML engineer — fine-tuning & evaluation",
    body: "Own Phase A–C research: adapter training, eval harness, decision gates. QLoRA/LoRA on 7–8B bases.",
  },
  {
    title: "Platform engineer — sandbox & policy runtime",
    body: "Build the execution substrate: sandbox.workspace, policy.engine, the receipt chain, quota enforcement.",
  },
  {
    title: "Developer relations — CLI, desktop & docs",
    body: "Own the Bosun CLI, desktop surfaces, and the docs that teach engineers to verify, not trust.",
  },
] as const;

export default function CareersPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">
      <section className="pt-20 sm:pt-28">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent">Careers</p>
        <h1 className="mt-5 max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight text-fg sm:text-6xl">
          Small team. Serious instrument.
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-7 text-fg-muted">
          Sorvex Labs builds Keelway. We&apos;re hiring for roles where proof
          beats promises — if you want your work to be auditable end-to-end,
          this is the lab.
        </p>
      </section>

      <section className="mt-16 grid gap-5 md:grid-cols-3" aria-label="Principles">
        {PRINCIPLES.map((p) => (
          <div key={p.title} className="rounded-md border border-border bg-surface p-6">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-muted">Principle</p>
            <h2 className="mt-3 text-lg font-semibold tracking-tight text-fg">{p.title}</h2>
            <p className="mt-2.5 text-sm leading-6 text-fg-muted">{p.body}</p>
          </div>
        ))}
      </section>

      <section className="mt-16" aria-label="Open roles">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">Open roles</h2>
        <div className="mt-4 divide-y divide-border rounded-md border border-border">
          {OPENINGS.map((job) => (
            <div key={job.title} className="flex flex-col gap-3 px-7 py-7 sm:flex-row sm:items-center sm:justify-between sm:gap-10">
              <div>
                <h3 className="text-lg font-semibold tracking-tight text-fg">{job.title}</h3>
                <p className="mt-1.5 max-w-2xl text-sm leading-6 text-fg-muted">{job.body}</p>
              </div>
              <Link
                href="/contact"
                className="shrink-0 rounded-sm border border-border-strong px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.1em] text-fg-muted transition-colors hover:border-accent hover:text-accent"
              >
                Apply →
              </Link>
            </div>
          ))}
        </div>
        <p className="mt-8 text-sm text-fg-muted">
          No postings fit?{" "}
          <Link href="/contact" className="text-accent transition-colors hover:text-fg">
            Write to us anyway →
          </Link>
        </p>
      </section>
    </main>
  );
}
