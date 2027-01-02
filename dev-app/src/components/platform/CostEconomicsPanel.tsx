import React, { useEffect, useState } from "react";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import {
  fetchModelEconomics,
  fetchModelLedger,
  type EconomicsByBucket,
  type ModelEconomicsReport,
  type ModelLedgerEntry,
} from "@/lib/platformEconomicsApi";
import type { RbacRoleId } from "@/lib/platformRuntimeApi";

export interface CostEconomicsPanelProps {
  activeRbacRole?: RbacRoleId;
  fetchEconomicsFn?: typeof fetchModelEconomics;
  fetchLedgerFn?: typeof fetchModelLedger;
}

const usd = (n: number | null) => (n == null ? "unmeasured" : `$${n.toFixed(n < 0.01 && n !== 0 ? 4 : 2)}`);
const tokens = (n: number | null) => (n == null ? "—" : n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(1)}k` : String(n));

function BucketTable({ title, rows }: { title: string; rows: { key: string; bucket: EconomicsByBucket }[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <h4 className="font-mono text-[11px] font-semibold uppercase tracking-wide text-fg-muted">{title}</h4>
      <div className="overflow-x-auto rounded-sm border border-border">
        <table className="w-full text-left font-mono text-[11px]">
          <thead>
            <tr className="border-b border-border bg-chrome text-fg-muted">
              <th scope="col" className="px-3 py-1.5 font-medium">{title === "By provider" ? "provider" : "model"}</th>
              <th scope="col" className="px-3 py-1.5 text-right font-medium">inferences</th>
              <th scope="col" className="px-3 py-1.5 text-right font-medium">tokens</th>
              <th scope="col" className="px-3 py-1.5 text-right font-medium">billed</th>
              <th scope="col" className="px-3 py-1.5 text-right font-medium">saved</th>
              <th scope="col" className="px-3 py-1.5 text-right font-medium">p95</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ key, bucket }) => (
              <tr key={key} className="border-b border-border/60 last:border-b-0">
                <td className="px-3 py-1.5 text-fg">{key}</td>
                <td className="px-3 py-1.5 text-right text-fg-muted">{bucket.inferences ?? "—"}</td>
                <td className="px-3 py-1.5 text-right text-fg-muted">{tokens(bucket.total_tokens)}</td>
                <td className="px-3 py-1.5 text-right text-fg-muted">{usd(bucket.cost_usd)}</td>
                <td className="px-3 py-1.5 text-right text-ok">{usd(bucket.savings_usd)}</td>
                <td className="px-3 py-1.5 text-right text-fg-muted">{bucket.latency_p95_ms != null ? `${Math.round(bucket.latency_p95_ms)}ms` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function CostEconomicsPanel({
  activeRbacRole = "owner",
  fetchEconomicsFn = fetchModelEconomics,
  fetchLedgerFn = fetchModelLedger,
}: CostEconomicsPanelProps): React.JSX.Element {
  const [report, setReport] = useState<ModelEconomicsReport | null>(null);
  const [entries, setEntries] = useState<ModelLedgerEntry[] | null>(null);
  const [unreachable, setUnreachable] = useState(false);
  const econRef = React.useRef(fetchEconomicsFn);
  const ledgerRef = React.useRef(fetchLedgerFn);
  econRef.current = fetchEconomicsFn;
  ledgerRef.current = fetchLedgerFn;

  useEffect(() => {
    let cancelled = false;
    void econRef.current(activeRbacRole).then((r) => {
      if (cancelled) return;
      setReport(r);
      setUnreachable(r === null);
    });
    void ledgerRef.current(50, activeRbacRole).then((l) => {
      if (!cancelled) setEntries(l?.entries ?? null);
    });
    return () => { cancelled = true; };
  }, [activeRbacRole]);

  const providerRows = report
    ? Object.entries(report.by_provider).map(([key, bucket]) => ({ key, bucket })).sort((a, b) => (b.bucket.inferences ?? -1) - (a.bucket.inferences ?? -1))
    : [];
  const modelRows = report
    ? Object.entries(report.by_model).map(([key, bucket]) => ({ key, bucket })).sort((a, b) => (b.bucket.inferences ?? -1) - (a.bucket.inferences ?? -1)).slice(0, 12)
    : [];

  return (
    <section aria-label="Model cost economics and savings ledger" className="space-y-4 rounded-md border border-border-strong bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div>
          <h2 className="text-sm font-semibold text-fg">Cost Economics &amp; Savings Ledger</h2>
          <p className="text-xs text-fg-muted">
            {report
              ? `Live ledger · ${report.savings_baseline_model || "cloud baseline"} · price source ${report.price_source_version || "unversioned"}`
              : "Per-inference token, spend, and open-weight-vs-cloud savings accounting."}
          </p>
        </div>
        {report ? <SemanticBadge kind="live" labelOverride="live ledger" /> : null}
      </div>

      {unreachable ? (
        <div role="status" className="rounded-xs border border-warning/45 bg-warning-subtle px-3 py-2 font-mono text-xs text-fg">
          Cost ledger unreachable — economics are unmeasured, not zero. Check runtime health.
        </div>
      ) : null}

      {report ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <article className="space-y-1 rounded-sm border border-border bg-chrome p-3">
              <h3 className="font-mono text-[11px] uppercase tracking-wide text-fg-muted">Quantified savings</h3>
              <div className="font-mono text-lg font-semibold text-ok">{usd(report.quantified_local_savings_usd)}</div>
              <div className="font-mono text-[11px] text-fg-dim">vs {report.savings_baseline_model || "cloud baseline"}</div>
            </article>
            <article className="space-y-1 rounded-sm border border-border bg-chrome p-3">
              <h3 className="font-mono text-[11px] uppercase tracking-wide text-fg-muted">Billed cloud spend</h3>
              <div className="font-mono text-lg font-semibold text-fg">{usd(report.billed_cloud_expenditure_usd)}</div>
              <div className="font-mono text-[11px] text-fg-dim">{report.cloud_inferences ?? "—"} cloud inferences</div>
            </article>
            <article className="space-y-1 rounded-sm border border-border bg-chrome p-3">
              <h3 className="font-mono text-[11px] uppercase tracking-wide text-fg-muted">Net benefit / ROI</h3>
              <div className={`font-mono text-lg font-semibold ${(report.net_economic_benefit_usd ?? 0) >= 0 ? "text-ok" : "text-danger"}`}>
                {usd(report.net_economic_benefit_usd)} · {report.sovereign_roi_percent != null ? `${report.sovereign_roi_percent.toFixed(0)}%` : "—"}
              </div>
              <div className="font-mono text-[11px] text-fg-dim">SEI {report.sovereign_efficiency_index != null ? `${report.sovereign_efficiency_index.toFixed(0)}/100` : "unmeasured"}</div>
            </article>
            <article className="space-y-1 rounded-sm border border-border bg-chrome p-3">
              <h3 className="font-mono text-[11px] uppercase tracking-wide text-fg-muted">Local ratio / projection</h3>
              <div className="font-mono text-lg font-semibold text-fg">{report.local_inference_ratio != null ? `${(report.local_inference_ratio * 100).toFixed(0)}%` : "unmeasured"}</div>
              <div className="font-mono text-[11px] text-fg-dim">
                {`~${usd(report.projections.projected_monthly_savings_usd)}/mo · ${usd(report.projections.projected_annual_savings_usd)}/yr`}
              </div>
            </article>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <BucketTable title="By provider" rows={providerRows} />
            <BucketTable title="By model" rows={modelRows} />
          </div>
        </>
      ) : null}

      {entries && entries.length > 0 ? (
        <div className="space-y-1.5">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wide text-fg-muted">Recent ledger entries</h3>
          <div className="overflow-x-auto rounded-sm border border-border">
            <table className="w-full text-left font-mono text-[11px]">
              <thead>
                <tr className="border-b border-border bg-chrome text-fg-muted">
                  <th scope="col" className="px-3 py-1.5 font-medium">time</th>
                  <th scope="col" className="px-3 py-1.5 font-medium">model</th>
                  <th scope="col" className="px-3 py-1.5 text-right font-medium">tokens</th>
                  <th scope="col" className="px-3 py-1.5 text-right font-medium">cost</th>
                  <th scope="col" className="px-3 py-1.5 text-right font-medium">saved</th>
                </tr>
              </thead>
              <tbody>
                {entries.slice(0, 10).map((e) => (
                  <tr key={e.id || `${e.timestamp}-${e.model}`} className="border-b border-border/60 last:border-b-0">
                    <td className="px-3 py-1.5 text-fg-muted">{e.timestamp ? new Date(e.timestamp).toLocaleTimeString() : "—"}</td>
                    <td className="px-3 py-1.5 text-fg">{`${e.provider}/${e.model}`}</td>
                    <td className="px-3 py-1.5 text-right text-fg-muted">{tokens(e.total_tokens)}</td>
                    <td className="px-3 py-1.5 text-right text-fg-muted">{usd(e.estimated_external_cost_usd)}</td>
                    <td className="px-3 py-1.5 text-right text-ok">{usd(e.estimated_cloud_savings_usd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
