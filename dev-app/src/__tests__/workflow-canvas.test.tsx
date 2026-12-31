import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { WorkflowCanvasPanel } from "@/components/platform/WorkflowCanvasPanel";
import type { KflowDagCreateInput, KflowRun } from "@/lib/api";

const CREATED: KflowRun = {
  flowId: "ledger-migration",
  goal: "Migrate ledger writes to v2",
  status: "pending",
  createdAtEpoch: 1_700_000_000,
  checkpointSha256: "abc123",
  maxFanout: 4,
  nodes: [],
};

async function buildTwoNodeDag(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Flow id"), "ledger-migration");
  await user.type(screen.getByLabelText("Workflow goal"), "Migrate ledger writes to v2");
  await user.click(screen.getByRole("button", { name: "Add node" }));
  await user.click(screen.getByRole("button", { name: "Add node" }));
  await user.type(screen.getByLabelText("Node 1 name"), "scan");
  await user.type(screen.getByLabelText("Node 1 role"), "core_engineer");
  await user.type(screen.getByLabelText("Node 1 tool"), "bash");
  await user.type(screen.getByLabelText("Node 2 name"), "migrate");
  await user.type(screen.getByLabelText("Node 2 role"), "core_engineer");
  await user.type(screen.getByLabelText("Node 2 tool"), "bash");
  // node 2 depends on node 1 (the "scan" checkbox in node 2's dep fieldset)
  await user.click(screen.getByRole("checkbox", { name: "scan" }));
}

describe("WorkflowCanvasPanel", () => {
  it("validates a DAG and registers it via the kflow API", async () => {
    const createDag = vi.fn(async (_input: KflowDagCreateInput) => CREATED);
    const onCreated = vi.fn();
    render(<WorkflowCanvasPanel createDag={createDag} onCreated={onCreated} />);
    const user = userEvent.setup();
    await buildTwoNodeDag(user);

    await user.click(screen.getByRole("button", { name: "Register workflow" }));
    await waitFor(() => expect(createDag).toHaveBeenCalledTimes(1));
    const payload = createDag.mock.calls[0][0];
    expect(payload.flowId).toBe("ledger-migration");
    expect(payload.nodes).toHaveLength(2);
    expect(payload.nodes[1].dependencies).toEqual(["n1"]);
    expect(onCreated).toHaveBeenCalledWith(CREATED);
    expect(await screen.findByText(/flow ledger-migration registered/)).toBeInTheDocument();
  });

  it("blocks submission with an honest error when required fields are missing", async () => {
    const createDag = vi.fn(async () => CREATED);
    render(<WorkflowCanvasPanel createDag={createDag} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Register workflow" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Flow id is required/);
    expect(createDag).not.toHaveBeenCalled();
  });

  it("rejects dependency cycles client-side", async () => {
    const createDag = vi.fn(async () => CREATED);
    render(<WorkflowCanvasPanel createDag={createDag} />);
    const user = userEvent.setup();
    await buildTwoNodeDag(user);
    // also make node 1 depend on node 2 → cycle
    await user.click(screen.getByRole("checkbox", { name: "migrate" }));
    await user.click(screen.getByRole("button", { name: "Register workflow" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/cycle/);
    expect(createDag).not.toHaveBeenCalled();
  });

  it("removes a node and strips it from other nodes' dependencies", async () => {
    render(<WorkflowCanvasPanel createDag={vi.fn(async () => CREATED)} />);
    const user = userEvent.setup();
    await buildTwoNodeDag(user);
    await user.click(screen.getAllByRole("button", { name: "Remove node" })[0]);
    expect(screen.getAllByLabelText(/^Node \d+ id$/)).toHaveLength(1);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });
});
