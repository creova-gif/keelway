import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TaskQueueView } from "@/components/screens/TaskQueueView";
import { TasksWorkspace } from "@/components/screens/TasksWorkspace";
import { EMPTY_TASK_QUEUE_FILTERS } from "@/lib/types";
import type {
  FileDiffHunk,
  P10ApprovalProposal,
  SidebarTaskItem,
  StepReceiptItem,
} from "@/lib/types";
import { axe } from "@/test/setup";
import "@/styles/tokens.css";

const QUEUE_TASKS: SidebarTaskItem[] = [
  {
    id: "task_approve",
    title: "Harden loopback CSP headers",
    status: "needs_approval",
    branch: "feat/csp",
    agentLabel: "review-bot",
    updatedAt: "5m ago",
    updatedAtTs: 1765000000,
    stepsDone: 2,
    stepsTotal: 4,
    runStatus: "awaiting_approval",
  },
  {
    id: "task_run",
    title: "Audit SHA-256 Merkle chain",
    status: "running",
    branch: "main",
    agentLabel: "audit-agent",
    updatedAt: "1m ago",
    updatedAtTs: 1765000100,
    stepsDone: 1,
    stepsTotal: 3,
    runStatus: "running",
    live: true,
  },
  {
    id: "task_done",
    title: "Ship onboarding copy pass",
    status: "done",
    updatedAt: "2h ago",
    updatedAtTs: 1764990000,
    ended: true,
  },
];

function QueueHarness(): React.JSX.Element {
  const [filters, setFilters] = React.useState(EMPTY_TASK_QUEUE_FILTERS);
  return (
    <TaskQueueView
      tasks={QUEUE_TASKS}
      filters={filters}
      onFiltersChange={setFilters}
      onSelectTask={() => {}}
      onNewTask={() => {}}
    />
  );
}

const HUNK: FileDiffHunk = {
  path: "core/main.py",
  oldStart: 4,
  newStart: 4,
  additions: 3,
  deletions: 1,
  lines: [],
};

const RECEIPT: StepReceiptItem = {
  id: "r1",
  kind: "read",
  title: "Read file",
  target: "core/csp.py",
  status: "ready",
};

const PROPOSAL: P10ApprovalProposal = {
  id: "prop-1",
  taskId: "task-1",
  kind: "command",
  title: "Run Vitest unit suite in Seatbelt",
  summary: "Execute unit tests inside workspace-scoped sandbox.",
  whyReason: "Verify P-10 approval invariants before patching main.py.",
  command: "npm test",
  workingDir: "/workspace/keelway/dev-app",
  previewStatus: "ready",
  modelId: "coder-7b",
  modelVersion: "2.5.1",
  promptVersion: "p-14",
  confidence: "Medium",
  createdAt: "2026-12-14T03:00:00Z",
};

function WorkspaceHarness({ theme = "dark" }: { theme?: "dark" | "light" }): React.JSX.Element {
  React.useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    return () => document.documentElement.setAttribute("data-theme", "dark");
  }, [theme]);
  return (
    <TasksWorkspace
      taskId="task-1"
      taskTitle="Fix CSP test"
      taskStatus="needs_approval"
      taskUpdatedAtLabel="5m ago"
      agentLabel="review-bot"
      workspaceBranch="feat/csp-fix"
      initialMessages={[{ id: "m1", role: "user", content: "Fix the flaky test" }]}
      diffHunks={[HUNK]}
      stepReceipts={[RECEIPT]}
      proposals={[PROPOSAL]}
      onSubmitDecision={vi.fn()}
    />
  );
}

describe("Task surfaces accessibility (axe-core WCAG)", () => {
  it("TaskQueueView: table, facets, search, and bulk actions pass axe in dark + light + RTL", async () => {
    for (const theme of ["dark", "light"] as const) {
      document.documentElement.setAttribute("data-theme", theme);
      const { container, unmount } = render(<QueueHarness />);
      expect(await screen.findByRole("heading", { name: /Everything your agents are doing/i })).toBeInTheDocument();
      expect(await axe(container)).toHaveNoViolations();
      unmount();
    }
    document.documentElement.setAttribute("dir", "rtl");
    const { container, unmount } = render(<QueueHarness />);
    expect(await axe(container)).toHaveNoViolations();
    unmount();
    document.documentElement.setAttribute("dir", "ltr");
    document.documentElement.setAttribute("data-theme", "dark");
  });

  it("TaskQueueView: filtered-empty state and selection bar pass axe", async () => {
    const user = userEvent.setup();
    render(<QueueHarness />);
    await user.click(screen.getByRole("checkbox", { name: /select all visible tasks/i }));
    const filters = screen.getByRole("complementary", { name: /Task filters/i });
    await user.click(within(filters).getByRole("button", { name: /Failed/i }));
    expect(await screen.findByText(/No tasks match the current filters/)).toBeInTheDocument();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("TasksWorkspace: Timeline tab with P-10 gate card passes axe (dark + light)", async () => {
    for (const theme of ["dark", "light"] as const) {
      const { container, unmount } = render(<WorkspaceHarness theme={theme} />);
      expect(await screen.findByText(/P-10 gate/i)).toBeInTheDocument();
      expect(await axe(container)).toHaveNoViolations();
      unmount();
    }
  });

  it("TasksWorkspace: every tab pane passes axe", async () => {
    const user = userEvent.setup();
    const { container } = render(<WorkspaceHarness />);
    const tablist = await screen.findByRole("tablist", { name: /Task workspace views/i });

    for (const name of ["Timeline", "Conversation", "Review", "Logs"] as const) {
      await user.click(within(tablist).getByRole("tab", { name }));
      expect(await axe(container)).toHaveNoViolations();
    }
  });

  it("TasksWorkspace: inspector open and closed states pass axe", async () => {
    const user = userEvent.setup();
    const { container } = render(<WorkspaceHarness />);

    const inspector = await screen.findByRole("complementary", { name: /Task inspector/i });
    expect(await axe(container)).toHaveNoViolations();

    await user.keyboard("{Meta>}\\{/Meta}");
    expect(screen.queryByRole("complementary", { name: /Task inspector/i })).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
    void inspector;
  });
});
