import React from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TasksWorkspace } from "@/components/screens/TasksWorkspace";
import type { FileDiffHunk, StepReceiptItem } from "@/lib/types";
import "@/styles/tokens.css";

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

describe("TasksWorkspace Paper 25.3 body (tabs + inspector)", () => {
  it("renders the tab strip and inspector, and switches panes", async () => {
    const user = userEvent.setup();
    render(
      <TasksWorkspace
        taskId="task-1"
        taskTitle="Fix CSP test"
        taskStatus="running"
        taskUpdatedAtLabel="5m ago"
        agentLabel="review-bot"
        workspaceBranch="feat/csp-fix"
        initialMessages={[{ id: "m1", role: "user", content: "Fix the flaky test" }]}
        diffHunks={[HUNK]}
        stepReceipts={[RECEIPT]}
      />,
    );

    const tablist = screen.getByRole("tablist", { name: /Task workspace views/i });
    expect(within(tablist).getByRole("tab", { name: "Timeline" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText(/Execution timeline — receipt-anchored/i)).toBeInTheDocument();
    expect(screen.getByTestId("step-receipt-r1")).toBeInTheDocument();

    const inspector = screen.getByRole("complementary", { name: /Task inspector/i });
    expect(within(inspector).getByText("review-bot")).toBeInTheDocument();
    expect(within(inspector).getByText("feat/csp-fix")).toBeInTheDocument();
    expect(within(inspector).getByText("task-1")).toBeInTheDocument();
    expect(within(inspector).getByText("Updated 5m ago")).toBeInTheDocument();

    await user.click(within(tablist).getByRole("tab", { name: "Conversation" }));
    expect(await screen.findByText("Fix the flaky test")).toBeInTheDocument();
    expect(screen.queryByText(/Execution timeline — receipt-anchored/i)).toBeNull();

    await user.click(within(tablist).getByRole("tab", { name: "Review" }));
    const reviewPanel = await screen.findByRole("tabpanel");
    expect(within(reviewPanel).getByText("core/main.py")).toBeInTheDocument();

    await user.click(within(tablist).getByRole("tab", { name: "Logs" }));
    expect(
      await screen.findByRole("region", { name: /Logs and terminal/i }),
    ).toBeInTheDocument();
  });

  it("⌘\\ toggles the inspector and the close button works", async () => {
    const user = userEvent.setup();
    render(<TasksWorkspace taskId="task-1" taskTitle="T" />);

    const inspector = screen.getByRole("complementary", { name: /Task inspector/i });
    expect(inspector).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "\\", metaKey: true });
    expect(screen.queryByRole("complementary", { name: /Task inspector/i })).toBeNull();

    fireEvent.keyDown(window, { key: "\\", metaKey: true });
    expect(screen.getByRole("complementary", { name: /Task inspector/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Close inspector/i }));
    expect(screen.queryByRole("complementary", { name: /Task inspector/i })).toBeNull();
  });
});
