import type { Metadata } from "next";
import { PostureChainFigure } from "@/components/labs/labs-figures";
import { Reveal } from "@/components/motion/reveal";

export const metadata: Metadata = {
  alternates: { canonical: "/labs/posture" },
  title: "Posture — Sorvex Labs",
  description:
    "Security posture is a ledger, not a landing page. Twelve non-negotiable invariants enforced in code and proven by named conformance suites.",
};

const INVARIANTS = [
  { n: "01", name: "Zero unapproved repository mutations", enforcement: "sandbox.workspace", tests: "e2e_workflow" },
  { n: "02", name: "Deny-by-default policy pre-flight", enforcement: "policy.engine", tests: "policy_engine" },
  { n: "03", name: "Anti-rollback monotonic policy epochs", enforcement: "policy.bundle", tests: "policy_bundle" },
  { n: "04", name: "No agent self-approval", enforcement: "approvals.service", tests: "approvals" },
  { n: "05", name: "Two-human quorum for production", enforcement: "approvals.quorum", tests: "quorum · prod_quorum" },
  { n: "06", name: "Tamper-evident hash-chained audit trail", enforcement: "audit.recorder", tests: "audit_chain" },
  { n: "07", name: "Crash-resilient SQLite WAL storage", enforcement: "audit.store", tests: "audit_store" },
  { n: "08", name: "Sealed compliance export with redaction", enforcement: "audit.export", tests: "audit_export" },
  { n: "09", name: "Outbound-only cross-org runner isolation", enforcement: "runner.daemon", tests: "runner_daemon" },
  { n: "10", name: "Quarantine & credential fencing", enforcement: "security.quarantine", tests: "quarantine" },
  { n: "11", name: "No double tool execution", enforcement: "core.retry", tests: "retry" },
  { n: "12", name: "Hard token ceilings & budget caps", enforcement: "models.gateway", tests: "model_gateway" },
] as const;

export default function PosturePage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 pb-20 sm:px-8">
      <section className="pt-20 sm:pt-28">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-accent">Posture</p>
        <h1 className="mt-5 max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight text-fg sm:text-6xl">
          Security posture is a ledger, not a landing page.
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-7 text-fg-muted">
          Twelve non-negotiable invariants govern Keelway. Each one is enforced
          in code and proven by a named conformance test suite — fail-closed,
          with negative test vectors, not aspirational policy.
        </p>
      </section>

      <Reveal className="mt-14">
        <div className="rounded-md border border-border bg-surface px-6 py-8 sm:px-10">
          <PostureChainFigure />
        </div>
      </Reveal>

      <section className="mt-14" aria-label="Invariant ledger">
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-surface">
                <th scope="col" className="w-12 px-5 py-3 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-fg-muted">#</th>
                <th scope="col" className="px-5 py-3 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-fg-muted">Invariant</th>
                <th scope="col" className="w-56 px-5 py-3 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-fg-muted">Enforcement</th>
                <th scope="col" className="w-44 px-5 py-3 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-fg-muted">Tests</th>
              </tr>
            </thead>
            <tbody>
              {INVARIANTS.map((inv) => (
                <tr key={inv.n} className="border-b border-border last:border-b-0">
                  <td className="px-5 py-3.5 font-mono text-[12px] text-accent">{inv.n}</td>
                  <td className="px-5 py-3.5 text-sm font-medium text-fg">{inv.name}</td>
                  <td className="px-5 py-3.5 font-mono text-[11px] text-fg-muted">{inv.enforcement}</td>
                  <td className="px-5 py-3.5 font-mono text-[11px] text-fg-muted">{inv.tests}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10 rounded-md border border-accent/25 bg-accent-subtle p-8 sm:p-10">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-accent">
            Tier 2 — hardware attestation (HAL)
          </h2>
          <span className="font-mono text-[11px] text-fg-muted">ADR-076…083</span>
        </div>
        <p className="mt-5 max-w-3xl text-sm leading-7 text-fg-muted">
          We don&apos;t simulate hardware controls and call them certified. The{" "}
          <code className="font-mono text-[13px] text-fg">keelway.hal.*</code> layer ships
          fail-closed verifiers with strict negative test vectors: dual independent
          WORM receipts from separate customer-owned failure domains, measured-boot
          replay, non-exportable PIV keys with a hard 72-hour CRL cap, and
          two-of-three hardware-held custodian signatures for root-key replacement.
          Emulators are rejected in production —{" "}
          <code className="font-mono text-[12px] text-fg">ERR_WORM_UNQUALIFIED_EMULATOR_PROHIBITED_IN_PROD</code>.
        </p>
      </section>

      <p className="mt-10 max-w-3xl text-sm leading-7 text-fg-muted">
        The full audit methodology, evidence register, and per-invariant test
        mapping live in the repository:{" "}
        <code className="font-mono text-[13px] text-fg">docs/SECURITY_INVARIANTS_AND_AUDIT_REPORT.md</code>.
      </p>
    </main>
  );
}
