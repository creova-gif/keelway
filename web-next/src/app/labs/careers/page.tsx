import type { Metadata } from "next";
import { CareerNotifyForm } from "@/components/labs/career-notify-form";
import { LabsConstellation } from "@/components/labs/labs-constellation";
import { Reveal } from "@/components/motion/reveal";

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

const ROLE_AREAS = [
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
      <section className="labs-grid-bg relative overflow-hidden pt-20 sm:pt-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-48 -top-48 hidden h-[520px] w-[520px] opacity-70 lg:block"
        >
          <LabsConstellation className="h-full w-full" />
        </div>
        <div className="relative max-w-2xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent">Careers</p>
          <h1 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-tight text-fg sm:text-6xl">
            Small team. Serious instrument.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-fg-muted">
            Sorvex Labs builds Keelway. We hire for roles where proof beats
            promises — if you want your work auditable end-to-end, this is the lab.
          </p>
        </div>
      </section>

      <Reveal className="mt-16">
        <section className="grid gap-5 md:grid-cols-3" aria-label="Principles">
          {PRINCIPLES.map((p) => (
            <div key={p.title} className="rounded-md border border-border bg-surface p-6">
              <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-muted">Principle</p>
              <h2 className="mt-3 text-lg font-semibold tracking-tight text-fg">{p.title}</h2>
              <p className="mt-2.5 text-sm leading-6 text-fg-muted">{p.body}</p>
            </div>
          ))}
        </section>
      </Reveal>

      <Reveal className="mt-16">
        <section aria-label="Role areas">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
            What we hire for
          </h2>
          <div className="mt-4 divide-y divide-border rounded-md border border-border">
            {ROLE_AREAS.map((job) => (
              <div
                key={job.title}
                className="flex flex-col gap-3 px-7 py-7 sm:flex-row sm:items-center sm:justify-between sm:gap-10"
              >
                <div>
                  <h3 className="text-lg font-semibold tracking-tight text-fg">{job.title}</h3>
                  <p className="mt-1.5 max-w-2xl text-sm leading-6 text-fg-muted">{job.body}</p>
                </div>
                <span className="w-fit shrink-0 rounded-sm border border-border px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted">
                  Not open — notify me
                </span>
              </div>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal className="mt-16">
        <section
          className="rounded-md border border-accent/25 bg-accent-subtle p-8 sm:p-10"
          aria-labelledby="notify-heading"
        >
          <div className="max-w-2xl">
            <h2 id="notify-heading" className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-accent">
              No open roles right now
            </h2>
            <p className="mt-4 text-sm leading-7 text-fg-muted">
              We&apos;re a small lab and we hire slowly and deliberately — there are
              no live postings today. If Keelway or the research program is the
              kind of work you want to be part of, leave your email and we&apos;ll
              reach out when a role opens. No newsletters, no spam — one note,
              when it matters.
            </p>
          </div>
          <CareerNotifyForm />
        </section>
      </Reveal>
    </main>
  );
}
