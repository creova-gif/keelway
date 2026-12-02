import type { Metadata } from "next";
import Link from "next/link";
import { Chip } from "@/components/ui/chip";

export const metadata: Metadata = {
  alternates: { canonical: "/security" },
  title: "Security & Sovereignty — Keelway",
  description:
    "Your agents. Your machine. Your rules. Air-gap mode, egress allowlists, P-10 human approvals, and a Merkle receipt chain you can verify offline.",
};

const LOCAL_ZONE = [
  {
    label: "Local models",
    note: "Ollama · vLLM · llama.cpp",
  },
  {
    label: "Policy engine",
    note: "Cedar-style permit/forbid · P-10 approvals",
  },
  {
    label: "Vault",
    note: "AES-256-GCM · BYOK keys · OS keychain optional",
  },
  {
    label: "Receipt chain",
    note: "Merkle · append-only · offline verifiable",
  },
  {
    label: "Surfaces",
    note: "desktop · CLI · local web (loopback)",
  },
] as const;

const EXTERNAL_ZONE = [
  {
    label: "BYOK cloud providers",
    note: "Anthropic · OpenAI · others — only if you enable",
  },
  {
    label: "Model updates & telemetry",
    note: "opt-in only · telemetry off by default",
  },
] as const;

const CONTROLS = [
  {
    title: "P-10 human approval",
    body: "Any action classified as high-risk — payments, sends, deletes, prod deploys — pauses until a named human approves it. Policies are Cedar-style rules; you write them.",
  },
  {
    title: "Verifiable receipts",
    body: "Every decision, tool call, and model call is hashed into a Merkle chain stored locally. Audit without trusting us — verification runs offline against the tape.",
  },
  {
    title: "Secret hygiene",
    body: "BYOK keys live in an AES-256-GCM vault and are injected at the gateway — agent context never sees raw credentials.",
  },
] as const;

const SHIPS_TODAY = [
  "RBAC roles — viewer / builder / operator / admin / owner, approvals attributed to named humans",
  "OIDC federation — self-issued HS256 for sovereign deployments, external-IdP RS256 via JWKS",
  "SCIM 2.0 directory provisioning",
  "Dual-human P-10 quorum for high-risk approvals",
  "SIEM audit export — DLP-redacted OCSF, CEF, and JSONL, receipt-signed",
  "OpenTelemetry OTLP traces + Prometheus metrics",
] as const;

const PLANNED = [
  "SAML — not implemented; OIDC covers federation today",
  "Full organization-directory synchronization",
  "Org-wide central policy console",
] as const;

function ZoneCard({ label, note }: { label: string; note: string }) {
  return (
    <li className="rounded-md border border-border bg-surface px-4 py-3.5">
      <p className="text-[13px] font-medium text-fg">{label}</p>
      <p className="mt-1 font-mono text-[10px] leading-4 text-fg-muted">{note}</p>
    </li>
  );
}

export default function SecurityPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-16 sm:px-8 sm:py-24">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
        Security &amp; sovereignty
      </p>
      <h1 className="mt-6 max-w-3xl text-5xl font-semibold tracking-tight text-fg sm:text-6xl">
        Your agents. Your machine.
        <br />
        Your rules.
      </h1>
      <p className="mt-6 max-w-xl text-base leading-7 text-fg-muted">
        Keelway is designed for environments where data cannot leave: air-gapped
        labs, regulated workloads, and teams that need provable governance over
        autonomous agents — not promises.
      </p>

      <div className="mt-16 grid gap-6 lg:grid-cols-2">
        <section aria-label="Local zone — never leaves" className="rounded-md border border-border bg-surface p-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-accent">
            Local zone — never leaves
          </p>
          <ul className="mt-5 space-y-3">
            {LOCAL_ZONE.map((z) => (
              <ZoneCard key={z.label} {...z} />
            ))}
          </ul>
        </section>
        <section aria-label="External — gated egress" className="rounded-md border border-danger/30 bg-surface p-6">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-fg-muted">
            External — gated egress
          </p>
          <ul className="mt-5 space-y-3">
            {EXTERNAL_ZONE.map((z) => (
              <ZoneCard key={z.label} {...z} />
            ))}
          </ul>
          <div className="mt-5 space-y-2 border-t border-border pt-5 font-mono text-[11px] leading-5 text-fg-muted">
            <p>
              Cloud egress = allowlist. Every outbound request passes the policy
              engine first. Deny by default.
            </p>
            <p>
              Air-gap mode: no egress path exists at all. Local models only.
            </p>
          </div>
        </section>
      </div>

      <div className="mt-20">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
          Controls that matter
        </p>
        <div className="mt-8 grid gap-10 border-t border-border pt-12 sm:grid-cols-3">
          {CONTROLS.map((c) => (
            <div key={c.title}>
              <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg">
                {c.title}
              </h2>
              <p className="mt-3 text-sm leading-6 text-fg-muted">{c.body}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-20">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
          Enterprise
        </p>
        <h2 className="mt-4 text-2xl font-semibold tracking-tight text-fg">
          For teams running agents where audit and control are non-negotiable.
        </h2>
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <section aria-label="Ships today" className="rounded-md border border-ok/30 bg-surface p-6">
            <Chip variant="sealed">Ships today</Chip>
            <ul className="mt-5 space-y-3">
              {SHIPS_TODAY.map((s) => (
                <li key={s} className="flex gap-3 text-sm leading-6 text-fg-muted">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ok" aria-hidden="true" />
                  {s}
                </li>
              ))}
            </ul>
          </section>
          <section aria-label="Planned" className="rounded-md border border-border bg-surface p-6">
            <Chip variant="neutral">Planned</Chip>
            <ul className="mt-5 space-y-3">
              {PLANNED.map((s) => (
                <li key={s} className="flex gap-3 text-sm leading-6 text-fg-muted">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-fg-muted" aria-hidden="true" />
                  {s}
                </li>
              ))}
            </ul>
          </section>
        </div>
        <p className="mt-6 text-sm text-fg-muted">
          Enterprise deployments — Sovereign VPC, air-gap, dedicated support —{" "}
          <Link href="/contact" className="text-fg underline underline-offset-2 transition-colors hover:text-accent">
            talk to a human
          </Link>
          .
        </p>
      </div>

      <div className="mt-20 border-t border-border pt-10">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
          Compliance posture
        </p>
        <p className="mt-4 max-w-2xl text-sm leading-6 text-fg-muted">
          Keelway is designed for data-residency and auditability requirements —
          local execution, egress allowlists, human approval gates, and
          verifiable receipts support common control objectives. We do not claim
          certifications we have not earned; compliance mappings and audit
          documentation are available for enterprise evaluations on request.
        </p>
        <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.18em] text-fg-muted">
          Invariants enforced in code — see{" "}
          <a
            href="https://github.com/creova-gif/keelway/blob/main/docs/SECURITY_INVARIANTS_AND_AUDIT_REPORT.md"
            target="_blank"
            rel="noopener"
            className="text-fg underline underline-offset-2 transition-colors hover:text-accent"
          >
            the audit report
          </a>{" "}
          and{" "}
          <Link href="/labs/posture" className="text-fg underline underline-offset-2 transition-colors hover:text-accent">
            Sorvex Labs posture
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
