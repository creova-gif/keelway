import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/App";
import "@/styles/tokens.css";

function setUrl(url: string) {
  window.history.replaceState({}, "", url);
}

// P4 console freeze: this suite assumes the legacy Tasks landing
// (workspace first, queue via "← Queue"), so it runs unfrozen.
beforeEach(() => {
  window.localStorage.setItem("kw.frozen_views", "off");
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.removeItem("kw.frozen_views");
  setUrl("/app/");
  document.documentElement.setAttribute("data-theme", "dark");
  document.documentElement.setAttribute("data-density", "default");
});

async function openQueue(user: ReturnType<typeof userEvent.setup>) {
  // The workspace is the default landing; the queue is reached via the
  // workspace header's "← Queue" escape hatch.
  await user.click(await screen.findByRole("button", { name: /← Queue/i }));
  await screen.findByRole("heading", { name: "Tasks" });
}

describe("Task queue (Paper 25.2)", () => {
  it("opens the queue from the workspace, filters by status + search, and syncs filters to the URL", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openQueue(user);

    expect(screen.getByText(/2 of 2 tasks/)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Harden loopback CSP/i })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Audit SHA-256 Merkle/i })).toBeInTheDocument();

    // Unchecking the "needs approval" status box hides the gated row and
    // writes the remaining statuses to task_status= in the URL.
    const filters = screen.getByRole("complementary", { name: /Task filters/i });
    await user.click(within(filters).getByRole("checkbox", { name: /needs approval/i }));
    expect(screen.queryByRole("option", { name: /Harden loopback CSP/i })).toBeNull();
    expect(screen.getByRole("option", { name: /Audit SHA-256 Merkle/i })).toBeInTheDocument();
    expect(window.location.search).toContain("task_status=");
    expect(window.location.search).not.toContain("needs_approval");

    // Search narrows further and writes task_q= to the URL.
    await user.type(screen.getByLabelText(/Search tasks/i), "nomatch");
    expect(screen.getByText(/No tasks match these filters/i)).toBeInTheDocument();
    expect(window.location.search).toContain("task_q=nomatch");

    // Clearing filters restores both rows.
    await user.click(screen.getByRole("button", { name: /Clear filters/i }));
    expect(screen.getByRole("option", { name: /Audit SHA-256 Merkle/i })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Harden loopback CSP/i })).toBeInTheDocument();
  });

  it("row click opens the task workspace detail with a back link to the queue", async () => {
    const user = userEvent.setup();
    render(<App />);
    await openQueue(user);
    await user.click(await screen.findByRole("option", { name: /Audit SHA-256 Merkle/i }));

    // Detail pane: workspace header with queue back link.
    const back = await screen.findByRole("button", { name: /← Queue/i });
    expect(window.location.search).toContain("task=task-merkle-audit");
    expect(window.location.search).not.toContain("task_status=");

    await user.click(back);
    expect(
      await screen.findByRole("heading", { name: "Tasks" }),
    ).toBeInTheDocument();
    expect(window.location.search).not.toContain("task=");
  });

  it("hydrates queue filters from the URL (?task_status=&task_q=) on the queue pane", async () => {
    setUrl("/app/?view=ide&section=tasks&task_status=ready&task_q=merkle");
    render(<App />);
    const user = userEvent.setup();
    await openQueue(user);

    // Queue pane with both filters pre-applied from the URL.
    expect(screen.getByRole("option", { name: /Audit SHA-256 Merkle/i })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Harden loopback CSP/i })).toBeNull();
    expect(screen.getByLabelText(/Search tasks/i)).toHaveValue("merkle");
  });
});
