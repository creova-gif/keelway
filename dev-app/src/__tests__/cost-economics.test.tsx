import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CostEconomicsPanel } from "@/components/platform/CostEconomicsPanel";
import type { ModelEconomicsReport, ModelLedgerResponse } from "@/lib/platformEconomicsApi";

const REPORT: ModelEconomicsReport = {
  price_source_version: "2025-06",
  savings_baseline_model: "claude-sonnet-4 (2025-06)",
  total_inferences: 10,
  local_inferences: 8,
  cloud_inferences: 2,
  local_inference_ratio: 0.8,
  total_tokens: 50000,
  billed_cloud_expenditure_usd: 1.25,
  quantified_local_savings_usd: 4.5,
  net_economic_benefit_usd: 3.25,
  sovereign_roi_percent: 260,
  sovereign_efficiency_index: 82.5,
  latency_percentiles: { p50_ms: 120, p90_ms: 300, p95_ms: 420, p99_ms: 900 },
  by_provider: {
    local: { inferences: 8, prompt_tokens: 30000, completion_tokens: 15000, total_tokens: 45000, cost_usd: 0, savings_usd: 4.0, latency_p50_ms: 110, latency_p95_ms: 400 },
    anthropic: { inferences: 2, prompt_tokens: 3000, completion_tokens: 2000, total_tokens: 5000, cost_usd: 1.25, savings_usd: 0.5, latency_p50_ms: 800, latency_p95_ms: 1200 },
  },
  by_model: {
    "local/qwen2.5-coder": { provider: "local", model: "qwen2.5-coder", inferences: 8, prompt_tokens: 30000, completion_tokens: 15000, total_tokens: 45000, cost_usd: 0, savings_usd: 4.0, latency_p50_ms: 110, latency_p95_ms: 400 },
  },
  projections: { run_rate_basis: "10 inference(s)", projected_monthly_savings_usd: 135, projected_annual_savings_usd: 1642.5 },
};

const LEDGER: ModelLedgerResponse = {
  summary: null,
  entries: [
    {
      id: "e1", timestamp: "2025-01-01T00:00:00Z", provider: "local", model: "qwen2.5-coder",
      prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500, latency_ms: 120,
      estimated_external_cost_usd: 0, estimated_cloud_savings_usd: 0.02,
    },
  ],
};

describe("CostEconomicsPanel (25.16)", () => {
  it("renders savings counter, ROI, provider/model breakdowns, and ledger entries", async () => {
    render(
      <CostEconomicsPanel
        fetchEconomicsFn={vi.fn().mockResolvedValue(REPORT)}
        fetchLedgerFn={vi.fn().mockResolvedValue(LEDGER)}
      />,
    );
    await waitFor(() => expect(screen.getByText("$4.50")).toBeInTheDocument());
    expect(screen.getAllByText("local/qwen2.5-coder").length).toBeGreaterThan(0);
    expect(screen.getByText("anthropic")).toBeInTheDocument();
    expect(screen.getByText("Recent ledger entries")).toBeInTheDocument();
    expect(screen.getByText("live ledger")).toBeInTheDocument();
  });

  it("reports unreachable honestly — unmeasured, not zero", async () => {
    render(
      <CostEconomicsPanel
        fetchEconomicsFn={vi.fn().mockResolvedValue(null)}
        fetchLedgerFn={vi.fn().mockResolvedValue(null)}
      />,
    );
    await waitFor(() =>
      expect(screen.getByText(/Cost ledger unreachable/i)).toBeInTheDocument(),
    );
    expect(screen.queryByText("Quantified savings")).not.toBeInTheDocument();
  });
});
