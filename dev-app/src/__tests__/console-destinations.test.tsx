import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/App";
import "@/styles/tokens.css";

function setUrl(url: string) {
  window.history.replaceState({}, "", url);
}

function viewNav() {
  return within(screen.getByRole("navigation", { name: "Unified platform views" }));
}

// P4 console IA is the default posture — the freeze flag key is absent.
beforeEach(() => {
  window.localStorage.removeItem("kw.frozen_views");
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.removeItem("kw.frozen_views");
  setUrl("/app/");
  document.documentElement.setAttribute("data-theme", "dark");
  document.documentElement.setAttribute("data-density", "default");
});

describe("P4 console — five-destination information architecture", () => {
  it("renders exactly five destinations in IA order under WORKSPACE and zero frozen labels", async () => {
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Unified platform views" });
    expect(within(nav).getByText(/^WORKSPACE$/i)).toBeInTheDocument();
    expect(within(nav).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Overview",
      "Runs",
      "Approvals",
      "Evidence",
      "Environment",
    ]);
    for (const frozenLabel of [
      "Chat",
      "Project Manager",
      "Product",
      "Automation",
      "Marketplace",
      "Documentation",
      "No-Code Builder",
      "Agents",
      "Security",
      "Operations",
      "Home",
      "Workspace",
    ]) {
      expect(
        within(nav).queryByRole("button", { name: new RegExp(`^${frozenLabel}$`, "i") }),
      ).toBeNull();
    }
    // Default landing is the Runs destination (level-1 task queue).
    expect(viewNav().getByRole("button", { name: "Runs" })).toHaveAttribute("aria-current", "page");
    expect(document.title).toBe("Keelway — Runs · 2 gates");
  });

  it("deep link: ?view=approvals renders the P-10 approvals queue and marks Approvals current", async () => {
    setUrl("/app/?view=approvals");
    render(<App />);
    await screen.findByRole("heading", { name: "Approvals" });
    expect(screen.getByRole("listbox", { name: "Pending approval gates" })).toBeInTheDocument();
    expect(viewNav().getByRole("button", { name: "Approvals" })).toHaveAttribute("aria-current", "page");
    // The canonical query model wins — the alias rewrites to the composite.
    expect(window.location.search).toContain("view=ide");
    expect(window.location.search).toContain("section=tasks");
    expect(window.location.search).toContain("pane=approvals");
    expect(document.title).toBe("Keelway — Approvals · 2 gates");
  });

  it("deep link: ?view=evidence selects the record section", async () => {
    setUrl("/app/?view=evidence");
    render(<App />);
    // T3: the Evidence destination mounts the flagship Evidence workspace
    // (bundles + tape + verdict ladder), not the legacy audit ledger.
    await screen.findByRole("heading", { name: /EVIDENCE · \d+ records?/i });
    expect(viewNav().getByRole("button", { name: "Evidence" })).toHaveAttribute("aria-current", "page");
    expect(window.location.search).toContain("section=record");
    expect(document.title).toBe("Keelway — Evidence · 2 gates");
  });

  it("deep link: ?view=pm renders the restricted surface state, never the PM content", async () => {
    setUrl("/app/?view=pm");
    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(/Project Manager is frozen in the P4 console/i)).toBeInTheDocument();
    expect(within(alert).getByText(/kw\.frozen_views=off/i)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Linear-Style Issues & Sprints/i })).toBeNull();
    // Route stays live — the URL still names the frozen view.
    expect(window.location.search).toContain("view=pm");
  });

  it("deep link: ?view=runs&task=<id> opens that task's session workspace", async () => {
    setUrl("/app/?view=runs&task=task-merkle-audit");
    render(<App />);
    await screen.findByRole("main");
    expect(window.location.search).toContain("task=task-merkle-audit");
    expect(screen.getAllByText(/Audit SHA-256 Merkle inclusion proofs/i).length).toBeGreaterThan(0);
    expect(viewNav().getByRole("button", { name: "Runs" })).toHaveAttribute("aria-current", "page");
  });

  it("destination nav clicks write composite params and move aria-current", async () => {
    const user = userEvent.setup();
    render(<App />);
    await viewNav().findByRole("button", { name: "Runs" });

    await user.click(viewNav().getByRole("button", { name: "Approvals" }));
    expect(window.location.search).toContain("pane=approvals");
    expect(viewNav().getByRole("button", { name: "Approvals" })).toHaveAttribute("aria-current", "page");
    expect(document.title).toBe("Keelway — Approvals · 2 gates");

    await user.click(viewNav().getByRole("button", { name: "Environment" }));
    expect(window.location.search).toContain("section=settings");
    expect(viewNav().getByRole("button", { name: "Environment" })).toHaveAttribute("aria-current", "page");
    expect(document.title).toBe("Keelway — Environment · 2 gates");
  });

  it("kw.frozen_views=off restores the legacy grouped 12-view nav and PM content", async () => {
    window.localStorage.setItem("kw.frozen_views", "off");
    const user = userEvent.setup();
    setUrl("/app/?view=pm");
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Unified platform views" });
    expect(within(nav).getByText(/^Sessions$/i)).toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: /^Project Manager$/i })).toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: /^Marketplace$/i })).toBeInTheDocument();
    // Frozen route renders the real surface, not the restricted state.
    await screen.findByRole("heading", { name: /Linear-Style Issues & Sprints/i });
    expect(screen.queryByText(/is frozen in the P4 console/i)).toBeNull();
    await user.click(within(nav).getByRole("button", { name: /^Marketplace$/i }));
    await screen.findByRole("heading", { name: /Keelway Marketplace & Security Validator/i });
  });

  it("posture chip is absent while egress telemetry is unmeasured", async () => {
    render(<App />);
    const header = await screen.findByRole("region", { name: /Workspace & session/i });
    expect(within(header).queryByText(/^(Restricted|Local verification|Connected)$/)).toBeNull();
  });
});
