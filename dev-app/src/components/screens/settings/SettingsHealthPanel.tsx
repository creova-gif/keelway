import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import { SettingsPanelHeader } from "@/components/screens/settings/SettingsPanelHeader";
import {
  fetchRuntimeHealth,
  fetchSystemDoctor,
  verifyAuditChain,
  type RuntimeHealthInfo,
} from "@/lib/api";
import type { ChainVerificationState, DoctorCheckItem } from "@/lib/types";

export interface SettingsHealthPanelProps {
  fetchRuntimeHealthFn?: typeof fetchRuntimeHealth;
  fetchDoctorFn?: typeof fetchSystemDoctor;
  verifyChainFn?: typeof verifyAuditChain;
}

const DOCTOR_STATUS_SPEC: Record<
  DoctorCheckItem["status"],
  { dot: string; text: string; label: string }
> = {
  ok: { dot: "bg-ok", text: "text-ok", label: "Passed" },
  warning: { dot: "bg-warning", text: "text-warning", label: "Warning" },
  failed: { dot: "bg-danger", text: "text-danger", label: "Failed" },
};

function doctorStatusLabel(status: DoctorCheckItem["status"]): string {
  return DOCTOR_STATUS_SPEC[status].label;
}

export function SettingsHealthPanel({
  fetchRuntimeHealthFn = fetchRuntimeHealth,
  fetchDoctorFn = fetchSystemDoctor,
  verifyChainFn = verifyAuditChain,
}: SettingsHealthPanelProps): React.JSX.Element {
  const [runtime, setRuntime] = useState<RuntimeHealthInfo | null | undefined>(undefined);
  const [doctorChecks, setDoctorChecks] = useState<DoctorCheckItem[] | null>(null);
  const [doctorError, setDoctorError] = useState<string | null>(null);
  const [chain, setChain] = useState<ChainVerificationState | null>(null);
  const [chainFailed, setChainFailed] = useState(false);
  const [running, setRunning] = useState(false);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const runningRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const runtimeRef = useRef(fetchRuntimeHealthFn);
  runtimeRef.current = fetchRuntimeHealthFn;
  const doctorRef = useRef(fetchDoctorFn);
  doctorRef.current = fetchDoctorFn;
  const chainRef = useRef(verifyChainFn);
  chainRef.current = verifyChainFn;

  const runDiagnostics = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    setDoctorError(null);
    setChainFailed(false);
    try {
      const [runtimeResult, doctorResult, chainResult] = await Promise.allSettled([
        runtimeRef.current(),
        doctorRef.current(),
        chainRef.current(),
      ]);
      if (!mountedRef.current) return;
      setRuntime(runtimeResult.status === "fulfilled" ? runtimeResult.value : null);
      if (doctorResult.status === "fulfilled") {
        setDoctorChecks(doctorResult.value);
      } else {
        setDoctorChecks(null);
        setDoctorError(
          doctorResult.reason instanceof Error
            ? doctorResult.reason.message
            : "System doctor check failed.",
        );
      }
      if (chainResult.status === "fulfilled") {
        setChain(chainResult.value);
      } else {
        setChain(null);
        setChainFailed(true);
      }
      setLastRunAt(new Date().toISOString());
    } finally {
      runningRef.current = false;
      if (mountedRef.current) setRunning(false);
    }
  }, []);

  useEffect(() => {
    void runDiagnostics();
  }, [runDiagnostics]);

  const failedChecks = doctorChecks?.filter((c) => c.status === "failed").length ?? 0;
  const warningChecks = doctorChecks?.filter((c) => c.status === "warning").length ?? 0;
  const summary =
    runtime === undefined
      ? "checking…"
      : runtime === null
        ? "runtime unreachable"
        : failedChecks > 0
          ? `${failedChecks} component check${failedChecks === 1 ? "" : "s"} failed`
          : warningChecks > 0
            ? `${warningChecks} component warning${warningChecks === 1 ? "" : "s"}`
            : chain?.status === "broken"
              ? "audit chain broken"
              : "all probes nominal";

  const runtimeStatusLabel =
    runtime === undefined
      ? "probing…"
      : runtime === null
        ? "unreachable"
        : runtime.status;
  const runtimeStatusClass =
    runtime === undefined
      ? "text-fg-dim"
      : runtime === null || runtime.status !== "ok"
        ? "text-danger"
        : "text-ok";

  const chainLabel = chainFailed
    ? "unavailable"
    : chain === null
      ? "checking…"
      : chain.status === "verified"
        ? `verified · ${chain.totalEntries ?? "unreported"} entries`
        : chain.status === "broken"
          ? `broken at seq ${chain.brokenAtSeq ?? "?"}`
          : chain.status;
  const chainClass = chainFailed
    ? "text-danger"
    : chain === null
      ? "text-fg-dim"
      : chain.status === "verified"
        ? "text-ok"
        : chain.status === "broken"
          ? "text-danger"
          : "text-warning";

  /* 25.22 recovery cards — step lists derived from the live probe state.
     Rendered only while at least one real failure is active; every action is
     a real control, never decorative. */
  const recoveryCards: Array<{ id: string; title: string; steps: string[] }> = [];
  if (runtime === null) {
    recoveryCards.push({
      id: "runtime-unreachable",
      title: "Runtime unreachable",
      steps: [
        "Confirm the Keelway backend is running — start it with `keelway serve` or relaunch the desktop app.",
        "Check the terminal or service logs for a crash on startup.",
        "Re-run diagnostics below once the process answers GET /health.",
      ],
    });
  } else if (runtime !== undefined && runtime !== null && !runtime.databaseConnected) {
    recoveryCards.push({
      id: "database-disconnected",
      title: "Database disconnected",
      steps: [
        "Check free disk space — the SQLite WAL under `.keelway/` cannot grow when the volume is full.",
        "Confirm no other process holds an exclusive lock on the database file.",
        "Restart the runtime, then re-run diagnostics.",
      ],
    });
  }
  if (chain?.status === "broken") {
    recoveryCards.push({
      id: "audit-chain-broken",
      title: "Audit chain broken",
      steps: [
        "Stop writes immediately — every new entry extends a chain that already fails verification.",
        "Preserve `.keelway/` as-is; do not delete or compact the ledger.",
        "Export the audit record from the Record view for forensic comparison before any repair attempt.",
      ],
    });
  }
  if (failedChecks > 0) {
    recoveryCards.push({
      id: "component-failures",
      title: `${failedChecks} component check${failedChecks === 1 ? "" : "s"} failed`,
      steps: [
        "Review each failed component card above — it carries its own remediation note.",
        "Fix the underlying component, then re-run diagnostics to confirm.",
      ],
    });
  }

  return (
    <section aria-label="Runtime health diagnostics" className="space-y-5 text-ui text-fg">
      <SettingsPanelHeader
        title="Runtime Health"
        purpose="Live diagnostics against this machine's Keelway runtime: the unauthenticated /health probe, the system doctor component checks, and audit-tape chain verification. Nothing here is cached — every value reflects the last diagnostics run."
        status={
          <span data-testid="health-summary" className="font-mono text-[11px] text-fg-dim">
            {summary}
            {lastRunAt ? ` · ${new Date(lastRunAt).toLocaleTimeString()}` : ""}
          </span>
        }
      />

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-fg-muted">
          Diagnostics query the loopback runtime directly. An unreachable probe is reported as
          unreachable — never assumed healthy.
        </p>
        <Button
          size="sm"
          variant="secondary"
          disabled={running}
          onClick={() => void runDiagnostics()}
        >
          {running ? "Running…" : "Run diagnostics"}
        </Button>
      </div>

      <div className="grid gap-3.5 md:grid-cols-2">
        <section
          aria-label="Runtime probe"
          data-testid="health-runtime-card"
          className="rounded-md border border-border-strong bg-surface p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-fg">Runtime probe</h3>
            <span className={`font-mono text-[11px] ${runtimeStatusClass}`} data-testid="health-runtime-status">
              {runtimeStatusLabel}
            </span>
          </div>
          {runtime === undefined ? (
            <p className="mt-2 text-xs text-fg-muted">Probing GET /health…</p>
          ) : runtime === null ? (
            <p className="mt-2 text-xs text-fg-muted">
              The runtime did not answer GET /health. Treat all other probes as stale until it
              responds.
            </p>
          ) : (
            <dl className="mt-3 divide-y divide-border rounded-sm border border-border bg-canvas">
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <dt className="text-fg-muted">Version</dt>
                <dd className="font-mono text-fg">
                  <code dir="ltr" className="unicode-bidi-isolate">{runtime.version || "unknown"}</code>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <dt className="text-fg-muted">Environment</dt>
                <dd className="font-mono text-fg">
                  <code dir="ltr" className="unicode-bidi-isolate">{runtime.environment || "unknown"}</code>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <dt className="text-fg-muted">Database</dt>
                <dd className={`font-mono ${runtime.databaseConnected ? "text-ok" : "text-danger"}`}>
                  {runtime.databaseConnected ? "connected" : "disconnected"}
                </dd>
              </div>
            </dl>
          )}
        </section>

        <section
          aria-label="Audit chain verification"
          data-testid="health-chain-card"
          className="rounded-md border border-border-strong bg-surface p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-fg">Audit chain</h3>
            <span className={`font-mono text-[11px] ${chainClass}`} data-testid="health-chain-status">
              {chainLabel}
            </span>
          </div>
          {chain && chain.status === "broken" ? (
            <p className="mt-2 text-xs text-danger">
              Hash-chain verification failed
              {chain.brokenAtSeq !== undefined ? ` at sequence ${chain.brokenAtSeq}` : ""}. The
              ledger may have been truncated or modified — investigate before trusting entries
              after that point.
            </p>
          ) : (
            <p className="mt-2 text-xs text-fg-muted">
              Verifies the append-only Merkle hash chain over the audit ledger via{" "}
              <code dir="ltr" className="unicode-bidi-isolate font-mono">GET /v1/audit/verify</code>.
            </p>
          )}
        </section>
      </div>

      <section aria-label="Component health" className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
          Component checks
        </h3>
        {doctorError ? (
          <p className="rounded-md border border-danger/40 bg-danger-subtle px-3 py-2 text-xs text-danger">
            System doctor unavailable: {doctorError}
          </p>
        ) : doctorChecks === null ? (
          <p className="text-xs text-fg-muted">Running component checks…</p>
        ) : doctorChecks.length === 0 ? (
          <p className="text-xs text-fg-muted">No component checks reported.</p>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {doctorChecks.map((check) => {
              const spec = DOCTOR_STATUS_SPEC[check.status];
              return (
                <article
                  key={check.id}
                  data-testid={`health-check-${check.id}`}
                  className="rounded-md border border-border bg-surface p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold text-fg">{check.label}</h4>
                    {check.seeded ? <SemanticBadge kind="seeded" /> : null}
                    <span className={`inline-flex items-center gap-1.5 font-mono text-[11px] ${spec.text}`}>
                      <span
                        aria-hidden="true"
                        className={`inline-block h-1.5 w-1.5 rounded-full ${spec.dot}`}
                      />
                      {doctorStatusLabel(check.status)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-fg-muted">{check.detail}</p>
                  {check.remediation ? (
                    <p className="mt-1.5 text-[11px] text-fg-dim">
                      Remediation: {check.remediation}
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {recoveryCards.length > 0 ? (
        <section aria-label="Recovery guidance" className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
            Recovery guidance
          </h3>
          <div className="grid gap-2.5 md:grid-cols-2">
            {recoveryCards.map((card) => (
              <article
                key={card.id}
                data-testid={`recovery-card-${card.id}`}
                className="rounded-md border border-danger/40 bg-danger-subtle/60 p-3.5"
              >
                <h4 className="text-xs font-semibold text-fg">{card.title}</h4>
                <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-xs text-fg-muted marker:text-fg-dim">
                  {card.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                {card.id !== "audit-chain-broken" ? (
                  <div className="mt-2.5">
                    <Button size="sm" variant="secondary" disabled={running} onClick={() => void runDiagnostics()}>
                      {running ? "Running…" : "Re-run diagnostics"}
                    </Button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}
