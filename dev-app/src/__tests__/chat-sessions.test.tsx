import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChatWorkspaceView } from "@/components/screens/ChatWorkspaceView";
import type { SidebarTaskItem } from "@/lib/types";
import "@/styles/tokens.css";

const TASKS: SidebarTaskItem[] = [
  {
    id: "task-linked",
    title: "Session bound to agent run",
    status: "running",
    updatedAt: "2m ago",
    agentLabel: "sentinel-4b",
    receiptSealed: true,
  },
  {
    id: "task-plain",
    title: "Session without coverage data",
    status: "queued",
    updatedAt: "9m ago",
    modelLabel: "coder-7b v2.5.1",
  },
];

describe("ChatWorkspaceView session rail (25.7)", () => {
  it("shows agent linkage and receipt coverage per session, honestly absent when unknown", async () => {
    const user = userEvent.setup();
    const onSelectTask = vi.fn();
    render(
      <ChatWorkspaceView tasks={TASKS} activeTaskId="task-linked" onSelectTask={onSelectTask}>
        <div>thread</div>
      </ChatWorkspaceView>,
    );

    const rail = screen.getByRole("navigation", { name: "Chat sessions" });
    const linked = within(rail).getByRole("option", { name: /Session bound to agent run/i });
    expect(linked).toHaveTextContent("sentinel-4b");
    expect(linked).toHaveTextContent("chain ✓");

    const plain = within(rail).getByRole("option", { name: /Session without coverage data/i });
    expect(plain).toHaveTextContent("coder-7b v2.5.1");
    expect(plain).not.toHaveTextContent("chain ✓");

    await user.click(plain);
    expect(onSelectTask).toHaveBeenCalledWith("task-plain");
  });
});
