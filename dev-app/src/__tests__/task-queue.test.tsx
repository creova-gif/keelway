import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/App";
import "@/styles/tokens.css";

function setUrl(url: string) {
  window.history.replaceState({}, "", url);
}

function railNav() {
  return within(screen.getByRole("navigation", { name: "Primary navigation" }));
}

afterEach(() => {
  vi.restoreAllMocks();
  setUrl("/app/");
  document.documentElement.setAttribute("data-theme", "dark");
  document.documentElement.setAttribute("data-density", "default");
});

describe("Task queue (Paper 25.2)", () => {
  it("opens the queue from the Tasks rail, filters by status + search, and syncs filters to the URL", async () => {
    const user = userEvent.setup();
    render(<App />);

    // Test env boots into the workspace detail; the rail lands on the queue.
    await user.click(railNav().getByRole("button", { name: "Tasks" }));

    expect(
      await screen.findByRole("heading", { name: /Everything your agents are doing/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Tasks · Level 1 queue")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Harden loopback CSP/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Audit SHA-256 Merkle/i })).toBeInTheDocument();
    expect(screen.getByText(/End of queue — 2 of 2 tasks/)).toBeInTheDocument();

    // Status facet narrows the table and writes status= to the URL.
    const filters = screen.getByRole("complementary", { name: /Task filters/i });
    await user.click(within(filters).getByRole("button", { name: /Needs approval/i }));
    expect(screen.queryByRole("button", { name: /Audit SHA-256 Merkle/i })).toBeNull();
    expect(screen.getByRole("button", { name: /Harden loopback CSP/i })).toBeInTheDocument();
    expect(window.location.search).toContain("status=needs_approval");

    // Search narrows further and writes q= to the URL.
    await user.type(screen.getByLabelText(/Search tasks/i), "merkle");
    expect(screen.getByText(/No tasks match the current filters/)).toBeInTheDocument();
    expect(window.location.search).toContain("q=merkle");

    // Clearing filters restores both rows.
    await user.click(screen.getByRole("button", { name: /Clear filters/i }));
    expect(screen.getByRole("button", { name: /Audit SHA-256 Merkle/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Harden loopback CSP/i })).toBeInTheDocument();
  });

  it("row click opens the task workspace detail with a back link to the queue", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(railNav().getByRole("button", { name: "Tasks" }));
    await user.click(await screen.findByRole("button", { name: /Audit SHA-256 Merkle/i }));

    // Detail pane: workspace header with queue back link and status pill.
    const back = await screen.findByRole("button", { name: /← Task queue/i });
    expect(window.location.search).toContain("task=task-merkle-audit");
    expect(window.location.search).not.toContain("status=");

    await user.click(back);
    expect(
      await screen.findByRole("heading", { name: /Everything your agents are doing/i }),
    ).toBeInTheDocument();
    expect(window.location.search).not.toContain("task=");
  });

  it("hydrates queue filters from the URL (?status=&q=) on the queue pane", async () => {
    setUrl("/app/?view=ide&section=tasks&status=ready&q=merkle");
    render(<App />);

    // Queue pane with both filters pre-applied from the URL.
    expect(
      await screen.findByRole("heading", { name: /Everything your agents are doing/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Audit SHA-256 Merkle/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Harden loopback CSP/i })).toBeNull();
    expect(screen.getByLabelText(/Search tasks/i)).toHaveValue("merkle");
  });
});
