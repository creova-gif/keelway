import React, { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { FlightTapeRecord, WorkspaceRbacRole } from "@/lib/platformDevxApi";
import {
  evaluatePromptGate,
  fetchBlastRadiusAudits,
  fetchPromptGateRuns,
  recordBlastRadius,
  type BlastRadiusAuditRecord,
  type BlastRadiusRiskTier,
  type PromptGateEvaluationRecord,
  type PromptGateVerdict,
} from "@/lib/platformStudioApi";

export interface FlightTapeScrubberAndRadarProps {
  workspaceId: string;
  activeRbacRole: WorkspaceRbacRole;
  canMutate: boolean;
  activeTape: FlightTapeRecord | null;
  forkStepIndex: number;
  onChangeForkStepIndex: (stepIndex: number) => void;
  overrideModel: string;
  overridePrompt: string;
  onStudioError?: (msg: string | null) => void;
}

function resolveRiskBadgeStyle(tier: BlastRadiusRiskTier): { classes: string; label: string } {
  switch (tier) {
    case "nominal_confined":
      return { classes: "border-ok/45 bg-ok-subtle text-ok", label: "nominal_confined" };
    case "contained_guarded":
      return { classes: "border-accent/50 bg-accent-subtle text-accent", label: "contained_guarded" };
    case "elevated_review":
      return { classes: "border-danger/55 bg-danger-subtle text-danger", label: "elevated_review" };
    case "elevated_unblocked_egress":
      return { classes: "border-danger/55 bg-danger-subtle text-danger", label: "elevated_unblocked_egress" };
    case "unreported":
      return { classes: "border-border bg-canvas text-fg-muted", label: "unreported" };
    default: {
      const _exhaustive: never = tier;
      return _exhaustive;
    }
  }
}

function resolveVerdictStyle(verdict: PromptGateVerdict): string {
  switch (verdict) {
    case "PASS":
      return "border-ok/50 bg-ok-subtle text-ok";
    case "BLOCK":
      return "border-danger/55 bg-danger-subtle text-danger";
    case "UNREPORTED":
      return "border-border bg-canvas text-fg-muted";
    default: {
      const _exhaustive: never = verdict;
      return _exhaustive;
    }
  }
}

export function FlightTapeScrubberAndRadar({
  workspaceId,
  activeRbacRole,
  canMutate,
  activeTape,
  forkStepIndex,
  onChangeForkStepIndex,
  overrideModel,
  overridePrompt,
  onStudioError,
}: FlightTapeScrubberAndRadarProps): React.JSX.Element {
  const [audits, setAudits] = useState<BlastRadiusAuditRecord[]>([]);
  const [gateRuns, setGateRuns] = useState<PromptGateEvaluationRecord[]>([]);
  const [busyBlast, setBusyBlast] = useState<boolean>(false);
  const [busyGate, setBusyGate] = useState<boolean>(false);

  const traceId = activeTape?.trace_id ?? "unreported";

  useEffect(() => {
    let cancelled = false;
    void fetchBlastRadiusAudits(workspaceId, activeRbacRole, traceId)
      .then((res) => {
        if (!cancelled && res.audits.length > 0) setAudits(res.audits);
      })
      .catch((err) => { if (!cancelled) onStudioError?.(err instanceof Error ? err.message : "Failed to load blast-radius audits."); });
    void fetchPromptGateRuns(workspaceId, activeRbacRole)
      .then((res) => {
        if (!cancelled) setGateRuns(res.runs);
      })
      .catch((err) => { if (!cancelled) onStudioError?.(err instanceof Error ? err.message : "Failed to load prompt gate runs."); });
    return () => {
      cancelled = true;
    };
  }, [activeRbacRole, traceId, workspaceId]);

  const steps = activeTape?.steps ?? [];
  const maxStepIndex = Math.max(0, steps.length - 1);
  const clampedPlayhead = Math.min(Math.max(0, forkStepIndex), Math.max(2, maxStepIndex));

  const waterfallMetrics = useMemo(() => {
    const totalMs = Math.max(
      1,
      steps.reduce((acc, s) => acc + (s.duration_ms ?? 0), 0),
    );
    let elapsedMs = 0;
    return steps.map((st) => {
      const dur = st.duration_ms ?? 0;
      const startPct = Math.min(82, Math.round((elapsedMs / totalMs) * 100));
      const widthPct = Math.max(1.5, Math.min(100 - startPct, Math.round((dur / totalMs) * 100)));
      elapsedMs += dur;
      return { step: st, startPct, widthPct, totalMs };
    });
  }, [steps]);

  const cachedCount = steps.filter((s) => s.step_index < forkStepIndex).length;
  const forkedCount = steps.filter((s) => s.step_index >= forkStepIndex).length;
  const forkTargetNode = steps.find((s) => s.step_index === forkStepIndex)?.node_name ?? "node unreported";

  const activeAudit = audits[0] ?? null;
  const riskStyle = activeAudit ? resolveRiskBadgeStyle(activeAudit.risk_tier) : null;
  const latestGate = gateRuns[0] ?? null;

  const handleAuditBlastRadius = async () => {
    if (!canMutate || busyBlast) return;
    setBusyBlast(true);
    onStudioError?.(null);
    try {
      const created = await recordBlastRadius(
        {
          workspace_id: workspaceId,
          trace_id: traceId,
        },
        activeRbacRole,
      );
      const refreshed = await fetchBlastRadiusAudits(workspaceId, activeRbacRole, traceId);
      const merged = [created, ...refreshed.audits.filter((a) => a.audit_id !== created.audit_id)];
      setAudits(merged);
    } catch (err) {
      onStudioError?.(err instanceof Error ? err.message : "Failed to audit sandbox blast-radius.");
    } finally {
      setBusyBlast(false);
    }
  };

  const handleRunPromptGate = async () => {
    if (!canMutate || busyGate) return;
    setBusyGate(true);
    onStudioError?.(null);
    try {
      const evaluated = await evaluatePromptGate(
        {
          workspace_id: workspaceId,
          candidate_prompt_version: `fork-s${forkStepIndex}-v1`,
          candidate_prompt_text: overridePrompt,
          candidate_model_id: overrideModel,
          min_pass_rate: 0.95,
          baseline_cost_usd: activeTape?.total_cost_usd ?? undefined,
        },
        activeRbacRole,
      );
      const refreshed = await fetchPromptGateRuns(workspaceId, activeRbacRole);
      setGateRuns([evaluated, ...refreshed.runs.filter((r) => r.gate_run_id !== evaluated.gate_run_id)]);
    } catch (err) {
      onStudioError?.(err instanceof Error ? err.message : "Failed to run prompt regression gate.");
    } finally {
      setBusyGate(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* 1. Interactive Waterfall Timeline Scrubber + 2-Branch Split Preview */}
      <div
        role="region"
        aria-label="Flight-tape waterfall timeline scrubber"
        className="space-y-3 rounded-sm border border-border-strong bg-chrome p-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xs font-semibold text-fg">
              Tactile Flame Waterfall &amp; Time-Travel Scrubber
            </h3>
            <span className="rounded-xs border border-accent/45 bg-accent-subtle px-1.5 py-0.5 font-mono text-[11px] font-semibold text-accent">
              {`Playhead @ Step #${forkStepIndex}`}
            </span>
          </div>

          <label className="inline-flex items-center gap-2 font-mono text-[11px] text-fg-muted">
            <span>Scrub Playhead</span>
            <input
              type="range"
              aria-label="Time-travel playhead step"
              min={0}
              max={Math.max(2, maxStepIndex)}
              step={1}
              value={clampedPlayhead}
              disabled={!canMutate}
              onChange={(e) => onChangeForkStepIndex(Number(e.target.value))}
              className="w-28 accent-accent disabled:opacity-55"
            />
          </label>
        </div>

        {waterfallMetrics.length > 0 ? (
          <div className="space-y-1.5">
            {waterfallMetrics.map(({ step, startPct, widthPct }) => {
              const isCachedUpstream = step.step_index < forkStepIndex;
              const isForkAnchor = step.step_index === forkStepIndex;
              return (
                <button
                  key={`wf-bar-${step.span_id}-${step.step_index}`}
                  type="button"
                  disabled={!canMutate}
                  aria-label={`Scrub waterfall to step ${step.step_index} ${step.node_name}`}
                  aria-pressed={isForkAnchor}
                  onClick={() => onChangeForkStepIndex(step.step_index)}
                  className={`group flex w-full flex-col gap-1 rounded-xs border p-1.5 text-left transition-colors duration-fast ease-state focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-75 ${
                    isForkAnchor
                      ? "border-ochre bg-ochre-subtle/60"
                      : isCachedUpstream
                        ? "border-accent/40 bg-canvas hover:border-accent"
                        : "border-ochre/40 bg-canvas hover:border-ochre"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono text-[11px]">
                    <span className="font-semibold text-fg">
                      {`Span #${step.step_index} · ${step.node_name} (${step.duration_ms != null ? `${step.duration_ms}ms` : "unmeasured"})`}
                    </span>
                    <span
                      className={`rounded-xs border px-1.5 py-0.2 text-[11px] font-semibold ${
                        isCachedUpstream
                          ? "border-accent/45 bg-accent-subtle text-accent"
                          : "border-ochre/50 bg-ochre-subtle text-ochre"
                      }`}
                    >
                      {isCachedUpstream ? "Cached Upstream · $0.00" : "Counterfactual Fork Branch"}
                    </span>
                  </div>

                  <div className="relative h-3 w-full overflow-hidden rounded-xs bg-surface">
                    <div
                      style={{ marginLeft: `${startPct}%`, width: `${widthPct}%` }}
                      className={`h-full rounded-xs transition-all duration-base ease-settle ${
                        isCachedUpstream ? "bg-accent/80" : "bg-ochre/85"
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xs border border-border bg-canvas px-2.5 py-2 font-mono text-[11px] text-fg-muted">
            Ingest an OTel GenAI trace above to populate proportional flame waterfall bars.
          </div>
        )}

        {/* 2-Branch Counterfactual Split Preview */}
        <div className="grid gap-2 pt-1 sm:grid-cols-2">
          <div className="rounded-xs border border-border bg-canvas p-2 font-mono text-[11px]">
            <div className="flex items-center justify-between text-fg">
              <span className="font-semibold">Original Trunk</span>
              <span className="text-fg-muted">{activeTape?.total_cost_usd != null ? `$${activeTape.total_cost_usd.toFixed(4)}` : "cost unmeasured"}</span>
            </div>
            <div className="mt-0.5 truncate text-[11px] text-fg-muted">
              {`Linear replay across ${steps.length} recorded OTel spans`}
            </div>
          </div>

          <div className="rounded-xs border border-ochre/45 bg-ochre-subtle/40 p-2 font-mono text-[11px]">
            <div className="flex items-center justify-between text-ochre">
              <span className="font-semibold">{`Forked Branch @ Step #${forkStepIndex}`}</span>
              <span>{`${cachedCount} cached ($0.00) · ${forkedCount} forked`}</span>
            </div>
            <div className="mt-0.5 truncate text-[11px] text-fg-muted">
              {`⑂ Diverges at ${forkTargetNode} → ${overrideModel}`}
            </div>
          </div>
        </div>
      </div>

      {/* 2 & 3. Sandbox Blast-Radius Radar + Inline Prompt & Schema Regression Gate */}
      <div className="grid gap-3 lg:grid-cols-2">
        <div
          role="region"
          aria-label="Sandbox blast-radius radar"
          className="space-y-2.5 rounded-sm border border-border-strong bg-chrome p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <svg
                role="img"
                aria-label="Seatbelt containment perimeter radar"
                viewBox="0 0 36 36"
                className="h-7 w-7 shrink-0"
              >
                <circle cx="18" cy="18" r="16" fill="none" stroke="var(--accent)" strokeOpacity="0.3" strokeWidth="1.5" />
                <circle cx="18" cy="18" r="10" fill="none" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="1.5" />
                <circle cx="18" cy="18" r="3.5" fill="var(--accent)" />
                <line x1="18" y1="18" x2="31" y2="10" stroke="var(--fg-primary)" strokeWidth="1.5" />
              </svg>
              <div>
                <h3 className="text-xs font-semibold text-fg">Live Sandbox Blast-Radius Radar</h3>
                <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                  <span className="text-fg-muted">Seatbelt Confinement:</span>
                  <span className={`rounded-xs border px-1.5 py-0.2 font-semibold ${riskStyle ? riskStyle.classes : "border-border text-fg-muted"}`}>
                    {riskStyle ? riskStyle.label : "UNAUDITED"}
                  </span>
                </div>
              </div>
            </div>

            <Button
              size="sm"
              variant="secondary"
              aria-label="Audit sandbox blast-radius"
              loading={busyBlast}
              disabled={!canMutate}
              onClick={() => { void handleAuditBlastRadius(); }}
            >
              Audit Trace Blast-Radius
            </Button>
          </div>

          {activeAudit === null ? (
            <p className="rounded-xs border border-border bg-canvas px-3 py-2 font-mono text-[11px] text-fg-muted">
              No blast-radius audit recorded for this trace yet. Run "Audit Trace Blast-Radius" to produce a real audit; nothing is claimed until then.
            </p>
          ) : (
          <>
          <div className="grid gap-1.5 font-mono text-[11px] sm:grid-cols-2">
            <div className="rounded-xs border border-border bg-canvas p-2">
              <div className="text-[11px] text-fg-muted">FS Reads &amp; Writes</div>
              <div className="mt-0.5 truncate text-fg">{activeAudit.fs_reads.length > 0 ? activeAudit.fs_reads.join(", ") : "fs reads unreported"}</div>
              <div className="truncate text-[11px] text-accent">{`write: ${activeAudit.fs_writes.length > 0 ? activeAudit.fs_writes.join(", ") : "unreported"}`}</div>
            </div>

            <div className="rounded-xs border border-border bg-canvas p-2">
              <div className="text-[11px] text-fg-muted">Blocked Escape Paths</div>
              <div className="mt-0.5 flex flex-wrap gap-1">
                {activeAudit.blocked_paths.length === 0 ? <span className="text-[11px] text-fg-muted">none reported</span> : null}
                {activeAudit.blocked_paths.map((bp) => (
                  <span
                    key={bp}
                    className="rounded-xs border border-danger/45 bg-danger-subtle px-1.5 py-0.2 text-[11px] font-semibold text-danger"
                  >
                    {`✕ ${bp}`}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xs border border-border bg-canvas px-2.5 py-1.5 font-mono text-[11px]">
            <span className={activeAudit.zero_unapproved_egress === false ? "font-semibold text-danger" : "font-semibold text-ok"}>
              {activeAudit.zero_unapproved_egress == null ? "Egress policy unreported" : activeAudit.zero_unapproved_egress ? "✓ Zero Unapproved Egress" : "! Egress Review Needed"}
            </span>
            <span className="text-fg-muted">{`${activeAudit.audit_id} · Syscalls Audited: ${activeAudit.syscalls_audited ?? "unmeasured"}`}</span>
            <code title={activeAudit.audit_sha256 ?? "audit digest unreported"} className="max-w-[220px] truncate text-accent">
              {activeAudit.audit_sha256 ?? "audit digest unreported"}
            </code>
          </div>
          </>
          )}
        </div>

        <div
          role="region"
          aria-label="Inline prompt regression gate"
          className="flex flex-col justify-between gap-2.5 rounded-sm border border-border-strong bg-chrome p-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5">
              <h3 className="text-xs font-semibold text-fg">Inline Prompt &amp; Schema Regression Gate</h3>
              <p className="text-[11px] text-fg-muted">
                Validate counterfactual prompt &amp; model overrides against Golden Eval contracts, JSON schema, and DLP guardrails before shipping.
              </p>
            </div>
            <Button
              size="sm"
              variant="primary"
              aria-label="Run prompt regression gate"
              loading={busyGate}
              disabled={!canMutate}
              onClick={() => { void handleRunPromptGate(); }}
            >
              Run Prompt Regression Gate
            </Button>
          </div>

          {latestGate ? (
            <div className="space-y-1.5 rounded-xs border border-border bg-canvas p-2.5 font-mono text-[11px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`rounded-xs border px-2 py-0.5 text-xs font-[640] ${resolveVerdictStyle(latestGate.verdict)}`}>
                    {latestGate.verdict}
                  </span>
                  <span className="font-semibold text-fg">
                    {latestGate.pass_rate != null
                      ? `Pass Rate: ${Math.round(latestGate.pass_rate * 100)}% (${latestGate.passed_cases ?? "?"}/${latestGate.cases_evaluated ?? "?"})`
                      : "Pass rate unreported"}
                  </span>
                </div>
                <span className="text-accent">
                  {latestGate.cost_delta_usd != null
                    ? `cost_delta_usd: ${latestGate.cost_delta_usd >= 0 ? "+" : ""}${latestGate.cost_delta_usd.toFixed(4)}`
                    : "cost_delta_usd: unreported"}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-muted">
                <span>{`${latestGate.gate_run_id} · Schema Valid: ${latestGate.schema_valid_count ?? "?"}/${latestGate.cases_evaluated ?? "?"} · DLP Violations: ${latestGate.dlp_violations ?? "unreported"}${latestGate.simulated ? " · simulated" : ""}`}</span>
                <code title={latestGate.gate_sha256 ?? "gate digest unreported"} className="max-w-[220px] truncate text-accent">
                  {latestGate.gate_sha256 ?? "gate digest unreported"}
                </code>
              </div>
            </div>
          ) : (
            <div className="rounded-xs border border-border bg-canvas px-2.5 py-2 font-mono text-[11px] text-fg-muted">
              {`Ready to gate "${overrideModel}" candidate prompt against workspace Golden Evals (min_pass_rate: 95%).`}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
