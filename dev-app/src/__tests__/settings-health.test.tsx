import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsWorkspace } from "@/components/screens/SettingsWorkspace";
import { readInitialUrlState } from "@/lib/appStateHelpers";
import { runAxe } from "@/test/setup";
import "@/styles/tokens.css";
import type { RuntimeHealthInfo } from "@/lib/api";
import type { ChainVerificationState, DoctorCheckItem } from "@/lib/types";

const HEALTHY_RUNTIME: RuntimeHealthInfo = {
  status: "ok",
  version: "0.9.0",
  environment: "development",
  databaseConnected: true,
};

const DOCTOR_CHECKS: DoctorCheckItem[] = [
  {
    id: "sandbox",
    label: "Execution sandbox",
    status: "ok",
    detail: "Seatbelt profile active on macOS.",
  },
  {
    id: "audit",
    label: "Audit ledger",
    status: "warning",
    detail: "Ledger writable but chain head is stale.",
    remediation: "Run `keelway doctor --repair`.",
  },
  {
    id: "models",
    label: "Model runtime",
    status: "failed",
    detail: "No local model endpoint reachable.",
    remediation: "Start Ollama or configure a vLLM endpoint.",
  },
];

const VERIFIED_CHAIN: ChainVerificationState = {
  status: "verified",
  totalEntries: 128,
  verifiedAt: "2026-01-01T00:00:00Z",
};

function renderHealthPanel(overrides?: {
  runtime?: RuntimeHealthInfo | null;
  doctor?: DoctorCheckItem[] | (() => Promise<DoctorCheckItem[]>);
  chain?: ChainVerificationState;
}) {
  const fetchRuntimeHealthFn = vi.fn(async () =>
    overrides && "runtime" in overrides ? overrides.runtime ?? null : HEALTHY_RUNTIME,
  );
  const fetchDoctorFn = vi.fn(async () => {
    const doctor = overrides?.doctor ?? DOCTOR_CHECKS;
    return typeof doctor === "function" ? doctor() : doctor;
  });
  const verifyChainFn = vi.fn(async () => overrides?.chain ?? VERIFIED_CHAIN);
  render(
    <SettingsWorkspace
      defaultSubSection="health"
      fetchRuntimeHealthFn={fetchRuntimeHealthFn}
      fetchDoctorFn={fetchDoctorFn}
      verifyChainFn={verifyChainFn}
    />,
  );
  return { fetchRuntimeHealthFn, fetchDoctorFn, verifyChainFn };
}

afterEach(() => {
  window.history.replaceState({}, "", "/app/");
});

describe("Settings → Runtime Health (artboard 25.18)", () => {
  it("renders runtime probe, audit chain, and the component health grid honestly", async () => {
    renderHealthPanel();

    expect(await screen.findByTestId("health-runtime-status")).toHaveTextContent("ok");
    expect(screen.getByTestId("health-runtime-card")).toHaveTextContent("0.9.0");
    expect(screen.getByTestId("health-runtime-card")).toHaveTextContent("connected");
    expect(screen.getByTestId("health-chain-status")).toHaveTextContent("verified · 128 entries");

    expect(await screen.findByTestId("health-check-sandbox")).toHaveTextContent("Passed");
    expect(screen.getByTestId("health-check-audit")).toHaveTextContent("Warning");
    expect(screen.getByTestId("health-check-audit")).toHaveTextContent("keelway doctor --repair");
    expect(screen.getByTestId("health-check-models")).toHaveTextContent("Failed");
    expect(screen.getByTestId("health-check-models")).toHaveTextContent("Ollama");

    expect(screen.getByTestId("health-summary")).toHaveTextContent("1 component check failed");
    expect(await runAxe(document.body)).toHaveNoViolations();
  });

  it("reports an unreachable runtime as unreachable, never as healthy", async () => {
    renderHealthPanel({ runtime: null });

    expect(await screen.findByTestId("health-runtime-status")).toHaveTextContent("unreachable");
    expect(screen.getByTestId("health-runtime-card")).toHaveTextContent("did not answer GET /health");
    expect(screen.getByTestId("health-summary")).toHaveTextContent("runtime unreachable");
  });

  it("surfaces doctor failures and broken audit chains without fabricating state", async () => {
    renderHealthPanel({
      doctor: () => Promise.reject(new Error("doctor endpoint 503")),
      chain: { status: "broken", totalEntries: 42, brokenAtSeq: 17 },
    });

    expect(await screen.findByText(/System doctor unavailable: doctor endpoint 503/)).toBeInTheDocument();
    expect(screen.getByTestId("health-chain-status")).toHaveTextContent("broken at seq 17");
    expect(screen.getByTestId("health-chain-card")).toHaveTextContent("Hash-chain verification failed");
    expect(screen.getByTestId("health-summary")).toHaveTextContent("audit chain broken");
  });

  it("re-runs all three probes when Run diagnostics is clicked", async () => {
    const user = userEvent.setup();
    const { fetchRuntimeHealthFn, fetchDoctorFn, verifyChainFn } = renderHealthPanel();

    await screen.findByTestId("health-runtime-status");
    expect(fetchRuntimeHealthFn).toHaveBeenCalledTimes(1);
    expect(fetchDoctorFn).toHaveBeenCalledTimes(1);
    expect(verifyChainFn).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "Run diagnostics" }));
    await waitFor(() => {
      expect(fetchRuntimeHealthFn).toHaveBeenCalledTimes(2);
      expect(fetchDoctorFn).toHaveBeenCalledTimes(2);
      expect(verifyChainFn).toHaveBeenCalledTimes(2);
    });
  });

  it("renders ordered recovery steps with a real action while the runtime is unreachable (25.22)", async () => {
    renderHealthPanel({ runtime: null });

    const card = await screen.findByTestId("recovery-card-runtime-unreachable");
    expect(card).toHaveTextContent("keelway serve");
    expect(within(card).getByRole("list")).toBeInTheDocument();
    expect(within(card).getAllByRole("listitem").length).toBeGreaterThanOrEqual(3);
    // Real remediation control, not decoration
    expect(within(card).getByRole("button", { name: /re-run diagnostics/i })).toBeInTheDocument();
  });

  it("renders no recovery cards when every probe is nominal", async () => {
    renderHealthPanel({ doctor: [] });
    await screen.findByTestId("health-runtime-status");
    await waitFor(() => {
      expect(screen.queryByLabelText("Recovery guidance")).not.toBeInTheDocument();
    });
  });

  it("exposes Runtime Health in the settings nav and accepts it as a URL sub-section", async () => {
    const user = userEvent.setup();
    render(<SettingsWorkspace defaultSubSection="permissions" />);

    const nav = screen.getByRole("navigation", { name: /Settings sections/i });
    await user.click(within(nav).getByRole("button", { name: "Runtime Health" }));
    expect(await screen.findByTestId("health-runtime-card")).toBeInTheDocument();

    window.history.replaceState({}, "", "/app/?section=settings&settings=health");
    expect(readInitialUrlState().settings).toBe("health");
  });
});
