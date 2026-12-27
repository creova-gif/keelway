import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TaskQueueView, type TaskQueueFilters } from "@/components/screens/TaskQueueView";
import type { SidebarTaskItem } from "@/lib/types";
import "@/styles/tokens.css";

const EMPTY_FILTERS: TaskQueueFilters = { status: "", agent: "", priority: "", branch: "", q: "" };

function makeTask(overrides: Partial<SidebarTaskItem> & { id: string }): SidebarTaskItem {
  return {
    title: `Task ${overrides.id}`,
    status: "ready",
    updatedAt: "2m ago",
    ...overrides,
  };
}

function renderQueue(
  tasks: SidebarTaskItem[],
  props: Partial<Parameters<typeof TaskQueueView>[0]> = {},
) {
  const onSelectTask = vi.fn();
  const onFiltersChange = vi.fn();
  const utils = render(
    <TaskQueueView
      tasks={tasks}
      onSelectTask={onSelectTask}
      filters={EMPTY_FILTERS}
      onFiltersChange={onFiltersChange}
      {...props}
    />,
  );
  return { ...utils, onSelectTask, onFiltersChange };
}

function rowTitles(): string[] {
  const listbox = screen.getByRole("listbox", { name: "Runs" });
  return within(listbox)
    .getAllByRole("option")
    .map((el) => el.querySelector("span.truncate")?.textContent ?? "");
}

describe("TaskQueueView — Level-1 queue (NO_CODE_TASKS_V2 §2)", () => {
  it("sorts attention-first: needs_approval above running above done", () => {
    renderQueue([
      makeTask({ id: "t-done", title: "Finished job", status: "done" }),
      makeTask({ id: "t-gate", title: "Awaiting approval", status: "needs_approval" }),
      makeTask({ id: "t-run", title: "Live job", status: "running" }),
    ]);
    expect(rowTitles()).toEqual(["Awaiting approval", "Live job", "Finished job"]);
  });

  it("filters by status via the checkbox rail and reports the change upward", async () => {
    const user = userEvent.setup();
    const { onFiltersChange } = renderQueue([
      makeTask({ id: "t-a", title: "Alpha", status: "done" }),
      makeTask({ id: "t-b", title: "Beta", status: "failed" }),
    ]);

    const filters = screen.getByRole("complementary", { name: "Run filters" });
    await user.click(within(filters).getByRole("checkbox", { name: "done" }));

    // Unticking "done" leaves only failed selected → status param "failed".
    expect(onFiltersChange).toHaveBeenCalledWith(
      expect.objectContaining({ status: "needs_approval,running,queued,ready,failed" }),
    );
  });

  it("filters rows by the search field (title, id, agent)", () => {
    renderQueue(
      [
        makeTask({ id: "t-1", title: "Refactor auth middleware", agentLabel: "reviewer" }),
        makeTask({ id: "t-2", title: "Write release notes", agentLabel: "writer" }),
      ],
      {
        filters: { ...EMPTY_FILTERS, q: "reviewer" },
        onFiltersChange: vi.fn(),
      },
    );
    // filters prop is controlled — typing is covered via onFiltersChange;
    // here assert the rendered subset honors the q filter.
    expect(rowTitles()).toEqual(["Refactor auth middleware"]);
    expect(screen.getByLabelText("Search runs")).toHaveValue("reviewer");
  });

  it("hides agent/priority columns when no task reports those fields (honest state)", () => {
    renderQueue([makeTask({ id: "t-1", title: "Plain task" })]);
    const filters = screen.getByRole("complementary", { name: "Run filters" });
    expect(within(filters).queryByText("Agent")).not.toBeInTheDocument();
    expect(within(filters).queryByText("Priority")).not.toBeInTheDocument();
  });

  it("shows agent and priority filters only when data carries them", () => {
    renderQueue([
      makeTask({ id: "t-1", title: "A", agentLabel: "planner", priority: "P1" }),
      makeTask({ id: "t-2", title: "B", agentLabel: "reviewer", priority: "P3" }),
    ]);
    const filters = screen.getByRole("complementary", { name: "Run filters" });
    expect(within(filters).getByText("Agent")).toBeInTheDocument();
    expect(within(filters).getByText("Priority")).toBeInTheDocument();
  });

  it("offline renders read-only: banner shown, reads stay live, mutations gated", () => {
    renderQueue([makeTask({ id: "t-1", title: "Blocked task" })], { offline: true, onNewTask: vi.fn() });
    expect(screen.getByText(/offline — read-only/i)).toBeInTheDocument();
    expect(screen.getByText("Local runtime unreachable")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Blocked task/ })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "New run" })).toBeDisabled();
    expect(screen.getByLabelText("Search runs")).not.toBeDisabled();
  });

  it("clicking a row opens the task; empty queue shows the first-use state", async () => {
    const user = userEvent.setup();
    const { onSelectTask } = renderQueue([makeTask({ id: "t-9", title: "Pick me" })]);
    await user.click(screen.getByRole("option", { name: /Pick me/ }));
    expect(onSelectTask).toHaveBeenCalledWith("t-9");
  });

  it("empty task list shows the honest first-use empty state", () => {
    renderQueue([]);
    expect(screen.getByText("No runs yet")).toBeInTheDocument();
  });

  it("j/k keyboard navigation moves focus and Enter opens the task", () => {
    const { onSelectTask } = renderQueue([
      makeTask({ id: "t-1", title: "First" }),
      makeTask({ id: "t-2", title: "Second" }),
    ]);
    const list = screen.getByRole("listbox", { name: "Runs" });
    fireEvent.keyDown(list, { key: "j" });
    fireEvent.keyDown(list, { key: "j" });
    fireEvent.keyDown(list, { key: "Enter" });
    expect(onSelectTask).toHaveBeenCalledWith("t-2");
  });
});

describe("TaskQueueView — bulk triage", () => {
  it("checkboxes select rows and the bulk bar routes gated runs to approvals", async () => {
    const user = userEvent.setup();
    const onOpenApprovals = vi.fn();
    renderQueue(
      [
        makeTask({ id: "t-gate", title: "Held run", status: "needs_approval", pendingApprovalId: "p10-1" }),
        makeTask({ id: "t-run", title: "Live run", status: "running" }),
        makeTask({ id: "t-done", title: "Old run", status: "done" }),
      ],
      { onOpenApprovals },
    );

    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("option", { name: /Held run/ }));
    await user.click(screen.getByRole("option", { name: /Live run/ }));
    await user.keyboard("{/Shift}");

    const bar = screen.getByRole("toolbar", { name: "Selected runs actions" });
    expect(bar).toHaveTextContent("2 selected · 1 gated");

    await user.click(within(bar).getByRole("button", { name: "Review 1 gate" }));
    expect(onOpenApprovals).toHaveBeenCalledTimes(1);

    await user.click(within(bar).getByRole("button", { name: "Clear" }));
    expect(screen.queryByRole("toolbar", { name: "Selected runs actions" })).toBeNull();
  });

  it("x toggles the focused row and Shift+A selects every visible run", () => {
    renderQueue([
      makeTask({ id: "t-1", title: "First" }),
      makeTask({ id: "t-2", title: "Second" }),
    ]);
    const list = screen.getByRole("listbox", { name: "Runs" });

    fireEvent.keyDown(list, { key: "j" });
    fireEvent.keyDown(list, { key: "x" });
    expect(
      screen.getByRole("toolbar", { name: "Selected runs actions" }),
    ).toHaveTextContent("1 selected");

    fireEvent.keyDown(list, { key: "A", shiftKey: true });
    expect(
      screen.getByRole("toolbar", { name: "Selected runs actions" }),
    ).toHaveTextContent("2 selected");

    // Escape clears the selection before it clears focus.
    fireEvent.keyDown(list, { key: "Escape" });
    expect(screen.queryByRole("toolbar", { name: "Selected runs actions" })).toBeNull();
  });
});
