import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TasksWorkspace } from "@/components/screens/TasksWorkspace";
import type { FileDiffHunk, SidebarTaskItem, StepReceiptItem } from "@/lib/types";
import { axe } from "@/test/setup";
import "@/styles/tokens.css";

const SESSIONS: SidebarTaskItem[] = [
  {
    id: "task-held",
    title: "Harden loopback CSP headers",
    status: "needs_approval",
    agentLabel: "review-bot",
    updatedAt: "2m ago",
    stepsDone: 2,
    stepsTotal: 4,
    runStatus: "awaiting_approval",
  },
  {
    id: "task-run",
    title: "Audit SHA-256 Merkle chain",
    status: "running",
    agentLabel: "audit-agent",
    updatedAt: "1m ago",
    stepsDone: 1,
    stepsTotal: 3,
    runStatus: "running",
    live: true,
  },
  {
    id: "task-failed",
    title: "Verify CSP header suite",
    status: "failed",
    updatedAt: "1h ago",
    ended: true,
  },
];

const HUNKS: FileDiffHunk[] = [
  { path: "core/main.py", oldStart: 4, newStart: 4, additions: 3, deletions: 1, lines: [] },
  { path: "core/csp.py", oldStart: 1, newStart: 1, additions: 8, deletions: 0, lines: [] },
];

const RECEIPTS: StepReceiptItem[] = [
  {
    id: "step-read-1",
    kind: "read",
    title: "Read file",
    target: "core/csp.py",
    status: "ready",
    recordSeq: 1280,
  },
  {
    id: "step-test-fail",
    kind: "test",
    title: "Ran CSP header check",
    target: "pytest tests/test_csp.py -q",
    status: "failed",
    exitCode: 1,
    recordSeq: 1284,
  },
];

const PLAN = [
  { id: "p1", label: "Inspect core/main.py headers", done: true },
  { id: "p2", label: "Patch _STUDIO_CSP self policy", done: false },
];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Sessions rail (Paper 12.13)", () => {
  it("renders the real session list with status lines and accent-selected card", async () => {
    const user = userEvent.setup();
    const onSelectSession = vi.fn();
    const { container } = render(
      <TasksWorkspace
        taskId="task-held"
        taskTitle="Harden loopback CSP headers"
        sessions={SESSIONS}
        onSelectSession={onSelectSession}
      />,
    );

    const rail = screen.getByRole("navigation", { name: "Sessions" });
    const held = within(rail).getByRole("option", { name: /Harden loopback CSP headers/ });
    expect(held).toHaveTextContent("held · P-10 gate");
    expect(held).toHaveAttribute("aria-selected", "true");
    expect(held).toHaveClass("border-s-accent");

    const running = within(rail).getByRole("option", { name: /Audit SHA-256 Merkle chain/ });
    expect(running).toHaveTextContent("running · step 1/3");
    expect(running).toHaveAttribute("aria-selected", "false");

    expect(
      within(rail).getByRole("option", { name: /Verify CSP header suite/ }),
    ).toHaveTextContent("failed");

    await user.click(running);
    expect(onSelectSession).toHaveBeenCalledWith("task-run");
    expect(await axe(container)).toHaveNoViolations();
  });

  it("shows an honest empty rail when no sessions exist", () => {
    render(<TasksWorkspace taskId="task-held" sessions={[]} onSelectSession={vi.fn()} />);
    const rail = screen.getByRole("navigation", { name: "Sessions" });
    expect(within(rail).getByText(/No sessions yet/)).toBeInTheDocument();
  });
});

describe("SESSION CONTEXT panel (Paper 12.13)", () => {
  it("Files tab aggregates real diff hunks and opens the Review changes drawer", async () => {
    const user = userEvent.setup();
    render(
      <TasksWorkspace
        taskId="task-held"
        taskTitle="Harden CSP"
        diffHunks={HUNKS}
        stepReceipts={RECEIPTS}
        planSteps={PLAN}
      />,
    );

    const panel = screen.getByRole("complementary", { name: "Session context" });
    expect(within(panel).getByText("Changed · 2")).toBeInTheDocument();
    expect(within(panel).getByText("core/main.py")).toBeInTheDocument();
    expect(within(panel).getByText("+3")).toBeInTheDocument();
    expect(within(panel).getByText("-1")).toBeInTheDocument();

    // The control opens the existing Review changes drawer (keep/revert flow).
    expect(
      screen.queryByRole("complementary", { name: "Review changes" }),
    ).not.toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: /Review diffs/i }));
    expect(
      await screen.findByRole("complementary", { name: "Review changes" }),
    ).toBeInTheDocument();
  });

  it("Activity and Plan tabs switch and render only real session data", async () => {
    const user = userEvent.setup();
    render(
      <TasksWorkspace
        taskId="task-held"
        taskTitle="Harden CSP"
        diffHunks={HUNKS}
        stepReceipts={RECEIPTS}
        planSteps={PLAN}
      />,
    );

    const panel = screen.getByRole("complementary", { name: "Session context" });
    const activityTab = within(panel).getByRole("tab", { name: "Activity" });
    const planTab = within(panel).getByRole("tab", { name: "Plan" });
    expect(within(panel).getByRole("tab", { name: "Files" })).toHaveAttribute(
      "aria-selected",
      "true",
    );

    await user.click(activityTab);
    expect(activityTab).toHaveAttribute("aria-selected", "true");
    // Receipts render as timestamped mono tape rows.
    expect(within(panel).getByText(/Read file · core\/csp\.py/)).toBeInTheDocument();
    expect(within(panel).getByText(/Ran CSP header check/)).toBeInTheDocument();

    await user.click(planTab);
    expect(planTab).toHaveAttribute("aria-selected", "true");
    expect(within(panel).getByText("Inspect core/main.py headers")).toBeInTheDocument();
    expect(within(panel).getByText("Patch _STUDIO_CSP self policy")).toBeInTheDocument();

    // LAST RECEIPT card shows the newest real receipt.
    const card = screen.getByTestId("session-last-receipt");
    expect(card).toHaveTextContent("Record #1284");
    expect(card).toHaveTextContent(/step\.failed/);
  });

  it("draft sentinel renders honest empty states and omits LAST RECEIPT", () => {
    render(
      <TasksWorkspace
        taskId=""
        taskTitle="New agent run"
        sessions={SESSIONS}
        diffHunks={[]}
        stepReceipts={[]}
        planSteps={[]}
      />,
    );

    // The rail still lists the real sessions; none is selected for a draft.
    const rail = screen.getByRole("navigation", { name: "Sessions" });
    expect(within(rail).getAllByRole("option")).toHaveLength(3);
    expect(within(rail).queryByRole("option", { selected: true })).toBeNull();

    const panel = screen.getByRole("complementary", { name: "Session context" });
    expect(within(panel).getByText(/No files changed yet/)).toBeInTheDocument();
    expect(screen.queryByTestId("session-last-receipt")).toBeNull();
  });

  it("draft Activity and Plan tabs show honest empty lines", async () => {
    const user = userEvent.setup();
    render(
      <TasksWorkspace
        taskId=""
        taskTitle="New agent run"
        sessions={[]}
        diffHunks={[]}
        stepReceipts={[]}
        planSteps={[]}
        defaultLogsOpen={false}
      />,
    );

    const panel = screen.getByRole("complementary", { name: "Session context" });
    await user.click(within(panel).getByRole("tab", { name: "Plan" }));
    expect(within(panel).getByText(/No plan yet/)).toBeInTheDocument();
  });

  it("hydrates the Activity tape from the real /v1/agent/status event log", async () => {
    const heldState = {
      task_id: "task-live-1",
      goal: "Audit CSP headers",
      status: "awaiting_approval",
      policy: "confirm_mutation",
      plan: [{ id: "s1", description: "Inspect", status: "pending", observation: null }],
      pending_approval: {
        task_id: "task-live-1",
        tool_name: "edit_file",
        arguments: { path: "core/main.py" },
        is_mutation: true,
      },
      events_count: 3,
      recent_events: [
        { timestamp: 1700000000, event_type: "plan_initialized", data: { step_count: 1 } },
        { timestamp: 1700000001, event_type: "tool_call", data: { tool: "read_file", arguments: { path: "core/main.py" } } },
        { timestamp: 1700000002, event_type: "approval_requested", data: { task_id: "task-live-1", tool_name: "edit_file", arguments: { path: "core/main.py" }, is_mutation: true } },
      ],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url.includes("/v1/agent/status/")) return jsonResponse(heldState);
        return jsonResponse({ detail: "unmocked" }, 404);
      }),
    );

    render(<TasksWorkspace taskId="task-live-1" taskTitle="Held run" />);
    await waitFor(() => expect(screen.getByTestId("live-agent-run")).toBeInTheDocument());

    const panel = screen.getByRole("complementary", { name: "Session context" });
    const user = userEvent.setup();
    await user.click(within(panel).getByRole("tab", { name: "Activity" }));
    expect(within(panel).getByText(/1 steps planned/)).toBeInTheDocument();
    expect(within(panel).getByText(/read_file core\/main\.py/)).toBeInTheDocument();
    // The held gate lands on the tape as p10.held.
    expect(within(panel).getAllByText("p10.held").length).toBeGreaterThan(0);
  });
});

describe("Workspace chrome (Paper 12.13)", () => {
  it("renders the SESSION eyebrow above the title and the session composer", () => {
    render(
      <TasksWorkspace
        taskId="task-held"
        taskTitle="Harden loopback CSP headers"
        activeModelLabel="coder-7b v2.5.1"
        sessions={SESSIONS}
      />,
    );
    expect(screen.getByText("Session · coder-7b v2.5.1")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Message the session…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Send$/ })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Session event stream" })).toBeInTheDocument();
  });

  it("STREAM renders real event rows and honest empty state", async () => {
    render(
      <TasksWorkspace taskId="task-held" stepReceipts={RECEIPTS} />,
    );
    const stream = screen.getByRole("region", { name: "Session event stream" });
    expect(within(stream).getByText(/Read file · core\/csp\.py/)).toBeInTheDocument();

    const empty = render(
      <TasksWorkspace taskId="task-x" diffHunks={[]} stepReceipts={[]} planSteps={[]} />,
    );
    const emptyStream = within(empty.container).getByRole("region", {
      name: "Session event stream",
    });
    // Test-env log seed still counts as a real row — the honest line is the
    // "log" tag, never a fabricated session event.
    expect(within(emptyStream).queryAllByText(/receipt|p10\.held/)).toHaveLength(0);
  });
});
