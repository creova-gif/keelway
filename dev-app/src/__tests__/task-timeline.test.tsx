import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { buildTaskTimeline } from "@/lib/taskTimeline";
import { TaskTimeline } from "@/components/screens/TaskTimeline";
import type { AgentLoopEvent, AgentRunState } from "@/lib/agentLoopApi";
import type { P10ApprovalProposal } from "@/lib/types";
import "@/styles/tokens.css";
import { axe } from "@/test/setup";

function ev(ts: number, event_type: string, data: Record<string, unknown> = {}): AgentLoopEvent {
  return { timestamp: ts, event_type, data };
}

function state(overrides: Partial<AgentRunState> = {}): AgentRunState {
  return {
    task_id: "task-1",
    goal: "Audit CSP",
    status: "awaiting_steps",
    policy: "confirm_mutation",
    plan: [
      { id: "s1", description: "Inspect headers", status: "completed", observation: "done" },
      { id: "s2", description: "Patch header", status: "pending", observation: null },
    ],
    pending_approval: null,
    events_count: 0,
    recent_events: [],
    ...overrides,
  };
}

const PROPOSAL: P10ApprovalProposal = {
  id: "live-task-1-edit_file",
  taskId: "task-1",
  kind: "file_edit",
  title: "edit_file requires approval",
  summary: "Workspace file: core/main.py",
  whyReason: "Autonomy policy gates mutating tool calls.",
  targetPath: "core/main.py",
  previewStatus: "ready",
  modelId: "agent-loop",
  modelVersion: "unbound",
  promptVersion: "unbound",
  createdAt: new Date(1700000000 * 1000).toISOString(),
};

describe("buildTaskTimeline", () => {
  it("merges messages, plan, receipts, and gate events chronologically", () => {
    const entries = buildTaskTimeline({
      state: state({
        recent_events: [
          ev(1700000000, "plan_initialized", { goal: "g", step_count: 2 }),
          ev(1700000001, "tool_call", { tool: "read_file", arguments: { path: "a.py" } }),
          ev(1700000002, "tool_success", { tool: "read_file", duration_ms: 5, result: { stdout: "ok" } }),
          ev(1700000003, "approval_granted", { tool_name: "edit_file" }),
        ],
      }),
      messages: [
        { id: "m1", role: "user", content: "Audit CSP", timestamp: new Date(1699999999 * 1000).toISOString() },
        { id: "m2", role: "agent", content: "Run started", timestamp: new Date(1700000000.5 * 1000).toISOString() },
      ],
    });

    expect(entries.map((e) => e.kind)).toEqual([
      "message", // 1699999999
      "plan", // 1700000000 (plan_initialized anchor)
      "message", // 1700000000.5
      "receipt", // paired read_file call at 1700000001
      "gate_event", // approval_granted at 1700000003
    ]);
    // tool_call + tool_success collapse into ONE receipt.
    expect(entries.filter((e) => e.kind === "receipt")).toHaveLength(1);
    const receipt = entries.find((e) => e.kind === "receipt");
    if (receipt?.kind === "receipt") {
      expect(receipt.item.title).toBe("read_file succeeded");
      // tool_success payload carries no exit_code -> status is honestly unreported.
      expect(receipt.item.status).toBe("unreported");
      expect(receipt.item.durationMs).toBe(5);
      expect(receipt.item.output).toBe("ok");
    }
    const gate = entries.find((e) => e.kind === "gate_event");
    if (gate?.kind === "gate_event") {
      expect(gate.label).toBe("Approved · edit_file");
      expect(gate.tone).toBe("ok");
    }
  });

  it("places the interactive P-10 card at its approval_requested event", () => {
    const pending = {
      task_id: "task-1",
      tool_name: "edit_file",
      arguments: { path: "core/main.py" },
      is_mutation: true,
      step_id: "s2",
    };
    const entries = buildTaskTimeline({
      state: state({
        status: "awaiting_approval",
        pending_approval: pending,
        recent_events: [
          ev(1700000000, "plan_initialized"),
          ev(1700000005, "tool_call", { tool: "read_file", arguments: {} }),
          ev(1700000010, "approval_requested", pending),
        ],
      }),
      pendingApproval: pending,
      pendingProposal: PROPOSAL,
    });

    const gateEntries = entries.filter((e) => e.kind === "gate_proposal");
    expect(gateEntries).toHaveLength(1);
    const card = gateEntries[0]!;
    if (card.kind === "gate_proposal") {
      expect(card.proposal.id).toBe(PROPOSAL.id);
      expect(card.live).toBe(true);
      expect(card.ts).toBe(1700000010 * 1000);
    }
    // Exactly one request row — the card replaces the plain event row.
    expect(entries.filter((e) => e.kind === "gate_event")).toHaveLength(0);
  });

  it("appends the pending card at now when its request event scrolled off", () => {
    const pending = {
      task_id: "task-1",
      tool_name: "edit_file",
      arguments: {},
      is_mutation: true,
    };
    const entries = buildTaskTimeline({
      state: state({ status: "awaiting_approval", pending_approval: pending, recent_events: [ev(1700000000, "plan_initialized")] }),
      pendingApproval: pending,
      pendingProposal: PROPOSAL,
    });
    const card = entries.find((e) => e.kind === "gate_proposal");
    expect(card).toBeDefined();
    expect(card!.ts).toBe(1700000000 * 1000); // card carries the proposal's own createdAt, never a minted now
  });

  it("renders resolved gates and policy denials as compact event rows", () => {
    const entries = buildTaskTimeline({
      state: state({
        recent_events: [
          ev(1700000001, "policy_denied", { tool_name: "run_command", reason_code: "network_egress_blocked" }),
          ev(1700000002, "approval_denied", { tool_name: "edit_file" }),
          ev(1700000003, "task_cancelled", { task_id: "task-1" }),
          ev(1700000004, "some_future_event", { x: 1 }),
        ],
      }),
    });
    const gates = entries.filter((e) => e.kind === "gate_event");
    expect(gates.map((g) => (g.kind === "gate_event" ? g.label : ""))).toEqual([
      "Denied by policy · run_command",
      "Denied · edit_file",
      "Run cancelled",
    ]);
    const denied = gates[0]!;
    if (denied.kind === "gate_event") {
      expect(denied.tone).toBe("danger");
      expect(denied.detail).toBe("network_egress_blocked");
    }
    // Unknown event types are skipped, never fabricated.
    expect(entries.some((e) => e.id.includes("some_future"))).toBe(false);
  });

  it("pairs FIFO per tool and keeps unpaired calls running", () => {
    const entries = buildTaskTimeline({
      state: state({
        recent_events: [
          ev(1700000001, "tool_call", { tool: "read_file", arguments: { path: "a.py" } }),
          ev(1700000002, "tool_call", { tool: "read_file", arguments: { path: "b.py" } }),
          ev(1700000003, "tool_error", { tool: "read_file", error: "missing", duration_ms: 9 }),
        ],
      }),
    });
    const receipts = entries.filter((e) => e.kind === "receipt");
    expect(receipts).toHaveLength(2);
    const items = receipts.map((r) => (r.kind === "receipt" ? r.item : null));
    expect(items[0]!.title).toBe("read_file failed");
    expect(items[0]!.target).toBe("a.py"); // earliest unmatched call resolved
    expect(items[0]!.detail).toBe("missing");
    expect(items[1]!.status).toBe("running");
    expect(items[1]!.target).toBe("b.py");
  });

  it("interleaves static proposals and timestamped receipts by time", () => {
    const entries = buildTaskTimeline({
      state: state({ recent_events: [ev(1700000005, "plan_initialized")] }),
      extraProposals: [PROPOSAL],
      extraReceipts: [
        {
          id: "sr-1",
          kind: "command",
          title: "Ran pytest",
          target: "pytest -q",
          status: "passed",
          timestamp: new Date(1700000002 * 1000).toISOString(),
        },
      ],
    });
    expect(entries.map((e) => e.kind)).toEqual(["gate_proposal", "receipt", "plan"]);
    const proposal = entries.find((e) => e.kind === "gate_proposal");
    if (proposal?.kind === "gate_proposal") expect(proposal.live).toBe(false);
  });
});

describe("TaskTimeline", () => {
  it("renders merged entries and the inline approval card", () => {
    const entries = buildTaskTimeline({
      state: state({
        recent_events: [
          ev(1700000000, "plan_initialized"),
          ev(1700000001, "approval_requested", {
            task_id: "task-1",
            tool_name: "edit_file",
            arguments: { path: "core/main.py" },
            is_mutation: true,
          }),
        ],
        pending_approval: {
          task_id: "task-1",
          tool_name: "edit_file",
          arguments: { path: "core/main.py" },
          is_mutation: true,
        },
      }),
      messages: [{ id: "m1", role: "user", content: "Audit CSP", timestamp: new Date(1699999999 * 1000).toISOString() }],
      pendingApproval: {
        task_id: "task-1",
        tool_name: "edit_file",
        arguments: { path: "core/main.py" },
        is_mutation: true,
      },
      pendingProposal: PROPOSAL,
    });

    const { container } = render(
      <TaskTimeline
        entries={entries}
        pendingApprovalCount={1}
        renderApprovalCard={(p) => <div data-testid="approval-card">{p.title}</div>}
      />,
    );

    expect(screen.getByRole("list", { name: "Session timeline" })).toBeInTheDocument();
    expect(screen.getByText("Audit CSP")).toBeInTheDocument();
    expect(screen.getByText(/Plan · 1\/2 steps/)).toBeInTheDocument();
    expect(screen.getByTestId("approval-card")).toHaveTextContent("edit_file requires approval");
    expect(screen.getByText("Collapsed while approval pending · Expand")).toBeInTheDocument();
    return axe(container).then((r) => expect(r).toHaveNoViolations());
  });

  it("shows an honest empty state", () => {
    render(<TaskTimeline entries={[]} />);
    expect(screen.getByText(/No timeline events recorded yet/)).toBeInTheDocument();
  });
});
