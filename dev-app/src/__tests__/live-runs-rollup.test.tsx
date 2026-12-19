import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LiveRunsRollup } from "@/components/platform/LiveRunsRollup";
import type { KflowRun } from "@/lib/api";

const RUN: KflowRun = {
  flowId: "flow-abc",
  goal: "Migrate ledger writes to v2",
  status: "running",
  createdAtEpoch: 1_700_000_000,
  checkpointSha256: "deadbeefcafe1234",
  maxFanout: 4,
  nodes: [
    { nodeId: "n1", name: "scan schema", assignedRole: "explorer", status: "completed", startedAtEpoch: 1_700_000_000, completedAtEpoch: 1_700_000_100 },
    { nodeId: "n2", name: "apply migration", assignedRole: "builder", status: "running", startedAtEpoch: 1_700_000_100, completedAtEpoch: null },
    { nodeId: "n3", name: "verify writes", assignedRole: "reviewer", status: "pending", startedAtEpoch: null, completedAtEpoch: null },
  ],
};

describe("LiveRunsRollup", () => {
  it("renders live runs with per-node state chips and expands to node rows", async () => {
    render(<LiveRunsRollup fetchRuns={vi.fn(async () => [RUN])} pollMs={0} />);
    expect(await screen.findByText("Migrate ledger writes to v2")).toBeInTheDocument();
    expect(screen.getByText(/1 running/)).toBeInTheDocument();
    expect(screen.getByText(/1 completed/)).toBeInTheDocument();
    expect(screen.getByText(/1 pending/)).toBeInTheDocument();
    expect(screen.getByText(/1 active/)).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Migrate ledger writes/ }));
    expect(await screen.findByText("verify writes")).toBeInTheDocument();
    expect(screen.getByText("reviewer")).toBeInTheDocument();
  });

  it("shows an honest idle line when no runs exist", async () => {
    render(<LiveRunsRollup fetchRuns={vi.fn(async () => [])} pollMs={0} />);
    expect(await screen.findByText(/No workflow runs recorded/)).toBeInTheDocument();
    expect(screen.getByText(/idle/)).toBeInTheDocument();
  });

  it("shows an unreachable notice instead of synthetic data on failure", async () => {
    render(<LiveRunsRollup fetchRuns={vi.fn(async () => { throw new Error("network"); })} pollMs={0} />);
    expect(await screen.findByText(/orchestration registry is unreachable/)).toBeInTheDocument();
    expect(screen.getByText(/runtime unreachable/)).toBeInTheDocument();
  });

  it("polls on the configured interval", async () => {
    const fetchRuns = vi.fn(async () => [RUN]);
    render(<LiveRunsRollup fetchRuns={fetchRuns} pollMs={30} />);
    await waitFor(() => expect(fetchRuns).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(fetchRuns.mock.calls.length).toBeGreaterThan(1), { timeout: 1000 });
  });
});
