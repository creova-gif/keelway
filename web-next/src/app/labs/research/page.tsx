import type { Metadata } from "next";
import { ResearchGateFigure } from "@/components/labs/labs-figures";
import { Reveal } from "@/components/motion/reveal";

export const metadata: Metadata = {
  alternates: { canonical: "/labs/research" },
  title: "Research — Sorvex Labs",
  description:
    "Small, sovereign, domain-adapted models. The Sorvex Labs research program: evaluation harness, gated LoRA adaptation, speculative edge inference.",
};

const PHASES = [
  {
    id: "A",
    name: "Data & evaluation harness",
    window: "Days 1–45",
    status: "Harness in build",
    scope: [
      "Five seed task families: engineering briefs, PR review, ADR synthesis, test triage, African-language Q&A",
      "Dataset governance under research/datasets/ — zero private user data",
      "Standardized benchmark harness (EVAL-COMPARE-001)",
    ],
    recipe: "Verified, sanitized engineering traces only. No foundation pre-training without explicit executive scope and budget authorization.",
    gate: "Harness must score the same task families across every candidate base before adaptation begins.",
  },
  {
    id: "B",
    name: "Supervised LoRA / QLoRA adaptation",
    window: "Days 30–90",
    status: "Gated — not started",
    scope: [
      "Base models: Qwen2.5-Coder-7B-Instruct and Llama-3.1-8B-Instruct",
      "Training: Unsloth / Axolotl on a single 24–48GB GPU, rank 16/32",
      "Metrics: task accuracy, citation accuracy, P95 latency vs the Claude 3.5 baseline",
    ],
    recipe: "Domain adaptation on verified Keelway engineering traces — architecture briefs, code reviews, and receipts — with complete PII and credential stripping.",
    gate: "Must achieve ≥ base-model accuracy and close 60%+ of the gap to the frontier baseline. Fail the gate, stop the track.",
  },
  {
    id: "C",
    name: "Speculative edge inference & deployment",
    window: "Day 90+",
    status: "Planned",
    scope: [
      "4-bit AWQ / GGUF quantization for Apple Silicon and edge workstations",
      "Speculative draft decoding — 1.5–3B drafts verifying 7–32B targets",
      "KHub air-gapped model bundle packaging",
    ],
    recipe: "Small draft models paired with larger local models to roughly double inference throughput on commodity hardware — inside the air gap, not around it.",
    gate: "Phase C only begins after Phase B clears its decision gate. No exceptions.",
  },
] as const;

export default function ResearchPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">
      <section className="pt-20 sm:pt-28">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent">Research</p>
        <h1 className="mt-5 max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight text-fg sm:text-6xl">
          Small, sovereign, do-able.
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-7 text-fg-muted">
          Rather than pre-training frontier models, we adapt open-weight
          foundations on verified engineering traces — and let benchmarks, not
          enthusiasm, decide what ships.
        </p>
      </section>

      <Reveal className="mt-14">
        <div className="rounded-md border border-border bg-surface px-6 py-8 sm:px-10">
          <ResearchGateFigure />
        </div>
      </Reveal>

      <section className="mt-16 space-y-6" aria-label="Research phases">
        {PHASES.map((phase) => (
          <article
            key={phase.id}
            className="rounded-md border border-border bg-surface p-8 sm:p-10"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div className="flex items-baseline gap-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
                  Phase {phase.id}
                </span>
                <h2 className="text-2xl font-semibold tracking-tight text-fg">{phase.name}</h2>
              </div>
              <div className="flex items-center gap-4">
                <span className="font-mono text-[10px] text-fg-muted">{phase.window}</span>
                <span className="rounded-sm border border-border-strong px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-fg-muted">
                  {phase.status}
                </span>
              </div>
            </div>

            <div className="mt-8 grid gap-8 md:grid-cols-3">
              <div>
                <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-muted">Scope</h3>
                <ul className="mt-3 space-y-2.5">
                  {phase.scope.map((item) => (
                    <li key={item} className="flex gap-2.5 text-sm leading-6 text-fg-muted">
                      <span aria-hidden="true" className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-accent" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-muted">Recipe</h3>
                <p className="mt-3 text-sm leading-6 text-fg-muted">{phase.recipe}</p>
              </div>
              <div>
                <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-fg-muted">Decision gate</h3>
                <p className="mt-3 text-sm leading-6 text-fg-muted">{phase.gate}</p>
              </div>
            </div>
          </article>
        ))}
      </section>

      <section className="mt-16" aria-label="Checkpoint ledger">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
            Checkpoint ledger
          </h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-fg-muted">
            No adapted checkpoints published — first gate record lands after Phase A
          </span>
        </div>
        <div className="mt-6 overflow-x-auto rounded-md border border-border">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-surface">
                <th scope="col" className="px-5 py-3 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-fg-muted">Checkpoint</th>
                <th scope="col" className="w-44 px-5 py-3 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-fg-muted">Role</th>
                <th scope="col" className="w-36 px-5 py-3 text-right font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-fg-muted">Status</th>
              </tr>
            </thead>
            <tbody>
              {[
                { name: "qwen2.5-coder-7b-instruct", role: "Base — Phase B candidate", status: "reference" },
                { name: "llama-3.1-8b-instruct", role: "Base — Phase B candidate", status: "reference" },
                { name: "keelway-adapted · r16", role: "LoRA — gated on Phase A", status: "not yet run" },
                { name: "keelway-adapted · qlora", role: "QLoRA — gated on Phase A", status: "not yet run" },
              ].map((row) => (
                <tr key={row.name} className="border-b border-border last:border-b-0">
                  <td className="px-5 py-3.5 font-mono text-[12px] text-fg">{row.name}</td>
                  <td className="px-5 py-3.5 text-[12px] text-fg-muted">{row.role}</td>
                  <td className="px-5 py-3.5 text-right">
                    <span className={`rounded-sm border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] ${
                      row.status === "reference"
                        ? "border-border text-fg-muted"
                        : "border-accent/40 text-accent"
                    }`}>
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-fg-muted">
          We publish gate records, not vibes — adapted checkpoints appear here only after clearing their decision gate.
        </p>
      </section>

      <Reveal className="mt-16">
      <section
        aria-label="What a decision-gate record looks like"
        className="rounded-md border border-border bg-surface p-8 sm:p-10"
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
          What a decision-gate record looks like
        </p>
        <h2 className="mt-4 max-w-2xl text-2xl font-semibold tracking-tight text-fg">
          Every phase ends in a record, not a vibe.
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-fg-muted">
          When a phase reaches its gate, the harness emits a structured record —
          this is the shape it takes (illustrative fields; no results exist yet
          to publish):
        </p>
        <dl className="mt-8 grid gap-x-10 gap-y-5 sm:grid-cols-2">
          {[
            ["candidate", "qwen2.5-coder-7b + LoRA r16, epoch 3"],
            ["baselines", "base instruct · claude-3.5-sonnet reference"],
            ["task families", "5 seeds × held-out split, n=200 each"],
            ["metrics", "task acc · citation acc · P95 latency"],
            ["verdict", "pass / fail / inconclusive — inconclusive extends the window, never ships"],
            ["trace", "dataset hashes + eval run IDs — reproducible from the repo"],
          ].map(([k, v]) => (
            <div key={k} className="border-l border-border pl-4">
              <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-accent">{k}</dt>
              <dd className="mt-1.5 font-mono text-[12px] leading-5 text-fg">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      </Reveal>

      <Reveal className="mt-16">
      <section className="rounded-md border border-border bg-surface p-8 sm:p-10">
        <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">Why this track</h2>
        <p className="mt-4 max-w-3xl text-sm leading-7 text-fg-muted">
          Multilingual technical capability — including Swahili, French, and
          Arabic in software-engineering contexts — and sovereign privacy
          training on consented, sanitized flight tapes. Adapted checkpoints
          register under <code className="font-mono text-[13px] text-fg">ModelFamily.KEELWAY_ADAPTED</code> and are
          scored by <code className="font-mono text-[13px] text-fg">evals/eval_compare.py</code> against canonical baselines.
        </p>
      </section>
      </Reveal>
    </main>
  );
}
