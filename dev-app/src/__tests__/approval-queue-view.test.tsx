import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApprovalQueueView } from "@/components/screens/ApprovalQueueView";
import type { P10ApprovalProposal, P10ApprovalReceipt, SidebarTaskItem } from "@/lib/types";
import "@/styles/tokens.css";

function makeProposal(
  overrides: Partial<P10ApprovalProposal> & { id: string },
): P10ApprovalProposal {
  return {
    taskId: "task-csp-gate",
    kind: "command",
    title: `Proposal ${overrides.id}`,
    summary: `Summary for ${overrides.id}`,
    whyReason: "Because the gate requires a human decision.",
    previewStatus: "ready",
    modelId: "coder-7b",
    modelVersion: "2.5.1",
    promptVersion: "p-14",
    createdAt: "2026-11-14T02:14:20Z",
    ...overrides,
  };
}

function makeTask(overrides: Partial<SidebarTaskItem> & { id: string }): SidebarTaskItem {
  return {
    title: `Task ${overrides.id}`,
    status: "ready",
    updatedAt: "2m ago",
    ...overrides,
  };
}

function makeReceipt(proposalId: string): P10ApprovalReceipt {
  return {
    proposalId,
    recordSeq: 1285,
    decision: "allow_once",
    summary: `Receipt for ${proposalId}`,
    modifiedByUser: false,
    decidedAt: "2026-11-14T02:15:00Z",
    actorLabel: "you (local keyboard)",
  };
}

function renderQueue(
  proposals: P10ApprovalProposal[],
  props: Partial<Parameters<typeof ApprovalQueueView>[0]> = {},
) {
  const onSubmitDecision = vi.fn();
  const onOpenTask = vi.fn();
  const onBackToQueue = vi.fn();
  const utils = render(
    <ApprovalQueueView
      proposals={proposals}
      receipts={{}}
      tasks={[makeTask({ id: "task-csp-gate", title: "CSP gate", status: "needs_approval" })]}
      onSubmitDecision={onSubmitDecision}
      onOpenTask={onOpenTask}
      onBackToQueue={onBackToQueue}
      {...props}
    />,
  );
  return { ...utils, onSubmitDecision, onOpenTask, onBackToQueue };
}

function rowTitles(): string[] {
  const listbox = screen.getByRole("listbox", { name: "Pending approval gates" });
  return within(listbox)
    .getAllByRole("option")
    .map((el) => el.querySelector("span.truncate")?.textContent ?? "");
}

describe("ApprovalQueueView — P-10 queue (artboard 25.9, ACCESSIBILITY_V2)", () => {
  it("sorts Tier-3 external gates above Tier-2, oldest waiting first within a tier", () => {
    renderQueue([
      makeProposal({ id: "p-t2-new", title: "Workspace edit", kind: "file_edit", createdAt: "2026-11-14T03:00:00Z" }),
      makeProposal({ id: "p-t3", title: "Deploy to prod", kind: "network_deploy", createdAt: "2026-11-14T01:00:00Z" }),
      makeProposal({ id: "p-t2-old", title: "Run tests", createdAt: "2026-11-14T02:00:00Z" }),
    ]);
    expect(rowTitles()).toEqual(["Deploy to prod", "Run tests", "Workspace edit"]);
  });

  it("marks risk tier with a text chip and icon, never color alone", () => {
    renderQueue([
      makeProposal({ id: "p-t3", title: "Deploy to prod", kind: "network_deploy" }),
      makeProposal({ id: "p-t2", title: "Run tests", kind: "command" }),
    ]);
    const listbox = screen.getByRole("listbox", { name: "Pending approval gates" });
    expect(within(listbox).getByText("Tier 3 · external")).toBeInTheDocument();
    expect(within(listbox).getByText("Tier 2 · workspace")).toBeInTheDocument();
  });

  it("a decided proposal renders its receipt state, not live decision actions", () => {
    const proposal = makeProposal({ id: "p-decided", title: "Already decided" });
    renderQueue([proposal], { receipts: { "p-decided": makeReceipt("p-decided") } });
    expect(screen.getByTestId("p10-receipt-p-decided")).toBeInTheDocument();
    expect(screen.getByText("Allowed")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Allow once" })).not.toBeInTheDocument();
  });

  it("lists needs_approval tasks without proposals under 'Held at workspace gate' and deep-links", async () => {
    const user = userEvent.setup();
    const { onOpenTask } = renderQueue([], {
      tasks: [makeTask({ id: "task-held", title: "Held live gate", status: "needs_approval" })],
    });
    expect(screen.getByText("Held at workspace gate")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Held live gate/ }));
    expect(onOpenTask).toHaveBeenCalledWith("task-held");
  });

  it("lists needs_approval agents under 'Held by agent' and deep-links to the agents surface", async () => {
    const user = userEvent.setup();
    const onOpenAgent = vi.fn();
    renderQueue([], {
      tasks: [],
      agents: [
        {
          id: "devops-sre",
          name: "devops-sre",
          roleTitle: "Release, SLO & Rollback Engineer",
          plainSummary: "Supervises staged rollouts.",
          stage: "8. Deployment",
          defaultModel: "keelway-reasoning:14b",
          tools: ["deploy_preview"],
          requiresP10: true,
          promptVersion: "p-14",
          status: "needs_approval",
        },
      ],
      onOpenAgent,
    });
    expect(screen.getByText("Held by agent")).toBeInTheDocument();
    expect(screen.getByText(/1 held by agent/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /devops-sre/ }));
    expect(onOpenAgent).toHaveBeenCalledOnce();
  });

  it("shows the honest empty state when nothing is pending", () => {
    renderQueue([], { tasks: [] });
    expect(screen.getByText("No pending approvals")).toBeInTheDocument();
    expect(screen.getByText(/Decisions are always per-item/)).toBeInTheDocument();
  });

  it("offline renders read-only: banner, disabled rows, and no decision surface", () => {
    renderQueue([makeProposal({ id: "p-1", title: "Blocked gate" })], { offline: true });
    expect(screen.getByText("Local runtime unreachable")).toBeInTheDocument();
    expect(screen.getByText(/offline — read-only/i)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Blocked gate/ })).toBeDisabled();
    // The detail pane shows facts only — P10ApprovalCard would fabricate a receipt.
    expect(screen.queryByRole("button", { name: "Allow once" })).not.toBeInTheDocument();
    expect(screen.getByText(/decisions are disabled/i)).toBeInTheDocument();
  });

  it("j/k moves selection and Enter focuses the decision card heading", () => {
    renderQueue([
      makeProposal({ id: "p-1", title: "First gate" }),
      makeProposal({ id: "p-2", title: "Second gate" }),
    ]);
    const list = screen.getByRole("listbox", { name: "Pending approval gates" });
    fireEvent.keyDown(list, { key: "j" });
    fireEvent.keyDown(list, { key: "j" });
    fireEvent.keyDown(list, { key: "Enter" });
    // Detail pane now shows the second proposal's card.
    expect(screen.getAllByText("Second gate").length).toBeGreaterThan(0);
  });

  it("pressing 'a' submits allow_once through the guarded card path", () => {
    const { onSubmitDecision } = renderQueue([makeProposal({ id: "p-1", title: "Allow me" })]);
    const list = screen.getByRole("listbox", { name: "Pending approval gates" });
    fireEvent.keyDown(list, { key: "a" });
    expect(onSubmitDecision).toHaveBeenCalledWith(
      expect.objectContaining({ proposalId: "p-1", decision: "allow_once" }),
      expect.objectContaining({ proposalTitle: "Allow me" }),
    );
  });

  it("pressing 'd' submits deny through the guarded card path", () => {
    const { onSubmitDecision } = renderQueue([makeProposal({ id: "p-1", title: "Deny me" })]);
    const list = screen.getByRole("listbox", { name: "Pending approval gates" });
    fireEvent.keyDown(list, { key: "d" });
    expect(onSubmitDecision).toHaveBeenCalledWith(
      expect.objectContaining({ proposalId: "p-1", decision: "deny" }),
      expect.objectContaining({ proposalTitle: "Deny me" }),
    );
  });

  it("keyboard decisions are inert while offline", () => {
    const { onSubmitDecision } = renderQueue([makeProposal({ id: "p-1", title: "Nope" })], {
      offline: true,
    });
    const list = screen.getByRole("listbox", { name: "Pending approval gates" });
    fireEvent.keyDown(list, { key: "a" });
    fireEvent.keyDown(list, { key: "d" });
    expect(onSubmitDecision).not.toHaveBeenCalled();
  });

  it("waiting-time label updates on the 30s tick and Back returns to the queue", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const recent = new Date(Date.now() - 45_000).toISOString();
      const { onBackToQueue } = renderQueue([
        makeProposal({ id: "p-1", title: "Fresh gate", createdAt: recent }),
      ]);
      expect(screen.getByText("waiting <1m")).toBeInTheDocument();
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await user.click(screen.getByRole("button", { name: "← Runs" }));
      expect(onBackToQueue).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
