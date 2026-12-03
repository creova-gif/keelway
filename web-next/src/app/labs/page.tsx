import type { Metadata } from "next";
import Link from "next/link";
import { LabsAurora } from "@/components/labs/labs-aurora";
import { LabsMark } from "@/components/labs/labs-mark";
import { AgentLoopFigure } from "@/components/labs/labs-figures";
import { Reveal } from "@/components/motion/reveal";

export const metadata: Metadata = {
  alternates: { canonical: "/labs" },
  title: "Sorvex Labs",
  description:
    "Sorvex Labs builds the instruments engineers trust — Keelway, sovereign AI research, and a security posture enforced in code.",
};

const PHASES = [
  {
    id: "A",
    name: "Data & evaluation harness",
    window: "Days 1–45",
    body: "Five seed task families and a standardized benchmark harness — before any weights move.",
  },
  {
    id: "B",
    name: "Supervised LoRA / QLoRA",
    window: "Days 30–90",
    body: "Domain adaptation on verified engineering traces. Gated: must beat the base model and close 60%+ of the frontier gap.",
  },
  {
    id: "C",
    name: "Speculative edge inference",
    window: "Day 90+",
    body: "4-bit quantization and draft-model verification for air-gapped workstations and edge hardware.",
  },
] as const;

const POSTURE = [
  { id: "P-10", label: "Human approval gate", body: "Every high-risk action waits for a person. No bulk approve, no agent self-approval." },
  { id: "INV", label: "12 enforced invariants", body: "Deny-by-default policy, hash-chained audit, credential fencing — each proven by a named test suite." },
  { id: "NET", label: "0 bytes egress", body: "Private payloads route to local models or fail closed. Cloud egress is a policy decision, never an accident." },
] as const;

export default function LabsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">
      <section className="labs-grid-bg relative overflow-hidden pt-20 sm:pt-28">
        <LabsAurora className="absolute inset-0 opacity-80" />
        <div className="relative grid items-center gap-12 lg:grid-cols-[1fr_1.15fr]">
        <div className="max-w-2xl">
          <p className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.2em] text-accent">
            <LabsMark size={18} /> Sorvex Labs
          </p>
          <h1 className="mt-5 text-4xl font-semibold leading-[1.05] tracking-tight text-fg sm:text-6xl">
            The lab behind the product.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-fg-muted">
            Sorvex Labs is the research company. Keelway is what it builds —
            sovereign agent infrastructure, honest security research, and the
            team that ships both.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href="/product"
              className="rounded-sm bg-accent px-4 py-2.5 text-sm font-medium text-accent-ink transition-opacity hover:opacity-90"
            >
              Explore Keelway
            </Link>
            <Link
              href="/labs/research"
              className="rounded-sm border border-border-strong px-4 py-2.5 font-mono text-[12px] uppercase tracking-[0.1em] text-fg-muted transition-colors hover:border-accent hover:text-accent"
            >
              Research program
            </Link>
          </div>
        </div>
        <AgentLoopFigure />
        </div>
      </section>

      <Reveal className="mt-20">
        <section aria-labelledby="house-heading">
          <h2 id="house-heading" className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
            01 · One house, two sites
          </h2>
          <div className="mt-6 grid gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-[1fr_auto_1fr]">
            <Link
              href="/"
              className="group bg-canvas p-7 transition-colors hover:bg-surface"
            >
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-fg-muted">Product</p>
              <p className="mt-3 text-xl font-semibold tracking-tight text-fg">Keelway</p>
              <p className="mt-2 text-sm leading-6 text-fg-muted">
                The sovereign agent platform — local inference, governed routing,
                a signed receipt for every action.
              </p>
            </Link>
            <div className="flex items-center justify-center bg-canvas px-4" aria-hidden="true">
              <svg width="44" height="20" viewBox="0 0 44 20" fill="none">
                <path d="M2 10h34M30 4l8 6-8 6" stroke="var(--accent)" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="bg-canvas p-7">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">Company</p>
              <p className="mt-3 text-xl font-semibold tracking-tight text-fg">Sorvex Labs</p>
              <p className="mt-2 text-sm leading-6 text-fg-muted">
                The lab — research, posture, and the team. You&apos;re here.
              </p>
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal delay={1} className="mt-20">
        <section aria-labelledby="ship-heading">
          <h2 id="ship-heading" className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
            02 · What we ship
          </h2>
          <div className="mt-6 grid gap-5 md:grid-cols-2">
            <Link
              href="/product"
              className="group rounded-md border border-border bg-surface p-8 transition-all hover:border-border-strong motion-safe:hover:-translate-y-0.5"
            >
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">Product</p>
              <h3 className="mt-4 text-2xl font-semibold tracking-tight text-fg">Keelway</h3>
              <p className="mt-3 text-sm leading-6 text-fg-muted">
                Sovereign agent infrastructure — local inference, governed cloud
                routing, and a signed receipt for every action. Apache-2.0 open core.
              </p>
              <p className="mt-6 font-mono text-[11px] tracking-[0.08em] text-accent">
                Explore Keelway →
              </p>
            </Link>
            <div className="rounded-md border border-border bg-surface p-8">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-fg-muted">In the works</p>
              <h3 className="mt-4 text-2xl font-semibold tracking-tight text-fg">Domain-adapted open-weight models</h3>
              <p className="mt-3 text-sm leading-6 text-fg-muted">
                LoRA and QLoRA adaptation of Qwen2.5-Coder and Llama-3.1 bases on
                verified engineering traces — gated by benchmarks, never hype.
              </p>
              <Link
                href="/labs/research"
                className="mt-6 inline-block font-mono text-[11px] tracking-[0.08em] text-accent transition-colors hover:text-fg"
              >
                Read the research →
              </Link>
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal className="mt-20">
        <section aria-labelledby="research-heading">
          <h2 id="research-heading" className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
            03 · Research program
          </h2>
          <div className="mt-6 grid gap-px overflow-hidden rounded-md border border-border bg-border md:grid-cols-3">
            {PHASES.map((phase) => (
              <div key={phase.id} className="bg-canvas p-7">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
                    Phase {phase.id}
                  </span>
                  <span className="font-mono text-[10px] text-fg-muted">{phase.window}</span>
                </div>
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-fg">{phase.name}</h3>
                <p className="mt-3 text-sm leading-6 text-fg-muted">{phase.body}</p>
              </div>
            ))}
          </div>
        </section>
      </Reveal>

      <Reveal delay={1} className="mt-20">
        <section aria-labelledby="posture-heading">
          <h2 id="posture-heading" className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
            04 · Security posture
          </h2>
          <div className="mt-6 divide-y divide-border rounded-md border border-border">
            {POSTURE.map((item) => (
              <div key={item.id} className="flex flex-col gap-2 px-7 py-6 sm:flex-row sm:gap-10">
                <p className="w-24 shrink-0 pt-0.5 font-mono text-[11px] uppercase tracking-wide text-accent">{item.id}</p>
                <div>
                  <h3 className="text-base font-semibold tracking-tight text-fg">{item.label}</h3>
                  <p className="mt-1.5 max-w-2xl text-sm leading-6 text-fg-muted">{item.body}</p>
                </div>
              </div>
            ))}
          </div>
          <Link
            href="/labs/posture"
            className="mt-6 inline-block font-mono text-[11px] tracking-[0.08em] text-accent transition-colors hover:text-fg"
          >
            Full invariant ledger →
          </Link>
        </section>
      </Reveal>
    </main>
  );
}
