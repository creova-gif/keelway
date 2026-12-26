import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/App";
import {
  applyRouteToUrl,
  isPlatformViewId,
  parseKeelwayRoute,
  routeDocumentTitle,
} from "@/lib/routing";
import "@/styles/tokens.css";

function setUrl(url: string) {
  window.history.replaceState({}, "", url);
}

function viewNav() {
  return within(screen.getByRole("navigation", { name: "Unified platform views" }));
}

// P4 console freeze: the legacy-nav suites below exercise the 12-view rail,
// so they run unfrozen; the alias describe opts back into the console IA.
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

describe("routing — parse/serialize primitives", () => {
  it("recognizes all 12 primary view ids", () => {
    for (const id of ["home", "ide", "agents", "chat", "pm", "product", "automation", "marketplace", "security", "docs", "operations", "nocode"]) {
      expect(isPlatformViewId(id)).toBe(true);
    }
    expect(isPlatformViewId("admin")).toBe(false);
    expect(isPlatformViewId(null)).toBe(false);
  });

  it("parses view, task and seq params; flags invalid values", () => {
    const ok = parseKeelwayRoute("?view=agents&task=task-csp-gate&seq=1284");
    expect(ok).toMatchObject({ view: "agents", task: "task-csp-gate", seq: 1284, invalidView: false, invalidSeq: false });

    const bad = parseKeelwayRoute("?view=bogus&seq=abc");
    expect(bad.view).toBeUndefined();
    expect(bad.seq).toBeUndefined();
    expect(bad.invalidView).toBe(true);
    expect(bad.invalidSeq).toBe(true);
  });

  it("translates the five console destination aliases into composites; explicit params beat alias defaults", () => {
    expect(parseKeelwayRoute("?view=overview")).toMatchObject({ view: "home", invalidView: false });
    expect(parseKeelwayRoute("?view=runs")).toMatchObject({ view: "ide", section: "tasks" });
    expect(parseKeelwayRoute("?view=approvals")).toMatchObject({ view: "ide", section: "tasks", pane: "approvals" });
    expect(parseKeelwayRoute("?view=evidence")).toMatchObject({ view: "ide", section: "record" });
    expect(parseKeelwayRoute("?view=environment")).toMatchObject({ view: "ide", section: "settings" });
    // destination ids never surface as parsed.view
    expect(parseKeelwayRoute("?view=approvals").view).toBe("ide");
    // explicit section/pane win over the alias default
    expect(parseKeelwayRoute("?view=runs&section=files")).toMatchObject({ view: "ide", section: "files" });
    expect(parseKeelwayRoute("?view=approvals&pane=queue")).toMatchObject({ view: "ide", section: "tasks", pane: "queue" });
    expect(parseKeelwayRoute("?view=environment&settings=models")).toMatchObject({ view: "ide", section: "settings", settings: "models" });
    // truly unknown values still flag invalid
    const bad = parseKeelwayRoute("?view=banana");
    expect(bad.view).toBeUndefined();
    expect(bad.invalidView).toBe(true);
  });

  it("applyRouteToUrl sets owned params and preserves foreign params (token, chrome)", () => {
    const url = new URL("http://localhost/app/?token=abc&chrome=macos&view=agents&junk=1");
    applyRouteToUrl(url, { view: "ide", section: "tasks", task: "task-merkle-audit" });
    expect(url.searchParams.get("view")).toBe("ide");
    expect(url.searchParams.get("task")).toBe("task-merkle-audit");
    expect(url.searchParams.get("token")).toBe("abc");
    expect(url.searchParams.get("chrome")).toBe("macos");
    expect(url.searchParams.get("junk")).toBe("1");
  });

  it("drops the settings param when the section is not settings", () => {
    const url = new URL("http://localhost/app/?section=settings&settings=models");
    applyRouteToUrl(url, { view: "ide", section: "files", settings: "models" });
    expect(url.searchParams.get("section")).toBe("files");
    expect(url.searchParams.get("settings")).toBeNull();
  });
});

describe("routing — deep links, history and refresh-safe state", () => {
  it("deep link: ?view=agents opens the Agents view with a matching document title", async () => {
    setUrl("/app/?view=agents");
    render(<App />);
    await screen.findByRole("button", { name: "Agents" });
    expect(viewNav().getByRole("button", { name: "Agents" })).toHaveAttribute("aria-current", "page");
    expect(document.title).toBe(`${routeDocumentTitle("agents")} · 2 gates`);
  });

  it("deep link: ?view=ide&section=settings&settings=models lands in model settings", async () => {
    setUrl("/app/?view=ide&section=settings&settings=models");
    render(<App />);
    await screen.findByRole("main");
    expect(document.title).toBe("Keelway — Environment · 2 gates");
    expect(window.location.search).toContain("settings=models");
  });

  it("deep link: ?view=ide&task=<id> selects that task and keeps it in the URL", async () => {
    setUrl("/app/?view=ide&task=task-merkle-audit");
    render(<App />);
    await screen.findByRole("main");
    expect(window.location.search).toContain("task=task-merkle-audit");
    expect(screen.getAllByText(/Audit SHA-256 Merkle inclusion proofs/i).length).toBeGreaterThan(0);
  });

  it("invalid view falls back to the IDE workspace and announces the recovery", async () => {
    setUrl("/app/?view=bogus-view");
    render(<App />);
    await screen.findByRole("main");
    expect(viewNav().getByRole("button", { name: "Workspace" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText(/Unknown view in the URL/i)).toBeInTheDocument();
    expect(window.location.search).toContain("view=ide");
  });

  it("switching views writes ?view= into history and document.title follows", async () => {
    setUrl("/app/");
    const user = userEvent.setup();
    render(<App />);
    await viewNav().findByRole("button", { name: "Workspace" });

    await user.click(viewNav().getByRole("button", { name: "Marketplace" }));
    expect(window.location.search).toContain("view=marketplace");
    expect(document.title).toBe("Keelway — Marketplace · 2 gates");
    expect(viewNav().getByRole("button", { name: "Marketplace" })).toHaveAttribute("aria-current", "page");

    await user.click(viewNav().getByRole("button", { name: "Security" }));
    expect(window.location.search).toContain("view=security");
    expect(document.title).toBe("Keelway — Security · 2 gates");
  });

  it("browser back/forward replays view state from the URL", async () => {
    setUrl("/app/");
    const user = userEvent.setup();
    render(<App />);
    await viewNav().findByRole("button", { name: "Workspace" });

    await user.click(viewNav().getByRole("button", { name: "Documentation" }));
    expect(window.location.search).toContain("view=docs");

    // jsdom dispatches popstate asynchronously for history.back()/forward()
    await act(async () => {
      window.history.back();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(viewNav().getByRole("button", { name: "Workspace" })).toHaveAttribute("aria-current", "page");

    await act(async () => {
      window.history.forward();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(viewNav().getByRole("button", { name: "Documentation" })).toHaveAttribute("aria-current", "page");
  });

  it("refresh-safe state: URL params written by navigation rehydrate on remount", async () => {
    setUrl("/app/");
    const user = userEvent.setup();
    const first = render(<App />);
    await viewNav().findByRole("button", { name: "Workspace" });
    await user.click(viewNav().getByRole("button", { name: "Operations" }));
    const urlAfterNav = window.location.href;
    first.unmount();

    render(<App />);
    await viewNav().findByRole("button", { name: "Workspace" });
    expect(window.location.href).toBe(urlAfterNav);
    expect(viewNav().getByRole("button", { name: "Operations" })).toHaveAttribute("aria-current", "page");
  });
});

describe("routing — per-agent deep links (?agent=)", () => {
  it("parses the agent param and round-trips it through applyRouteToUrl", () => {
    expect(parseKeelwayRoute("?view=agents&agent=code-architect")).toMatchObject({
      view: "agents",
      agent: "code-architect",
    });
    const url = new URL("http://localhost/app/?token=abc");
    applyRouteToUrl(url, { view: "agents", agent: "code-architect" });
    expect(url.search).toContain("agent=code-architect");
    expect(url.search).toContain("token=abc");
  });

  it("deep link: ?view=agents&agent=<id> opens that agent's profile panel", async () => {
    setUrl("/app/?view=agents&agent=code-architect");
    render(<App />);
    await screen.findByLabelText(/Agent profile · code-architect/i);
    expect(window.location.search).toContain("agent=code-architect");
  });

  it("opening a profile writes ?agent= into the URL; closing drops it", async () => {
    setUrl("/app/?view=agents");
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("main");
    await user.click(await screen.findByRole("button", { name: /Open profile for code-architect/i }));
    await screen.findByLabelText(/Agent profile · code-architect/i);
    expect(window.location.search).toContain("agent=code-architect");

    await user.click(screen.getByRole("button", { name: /Close profile/i }));
    expect(window.location.search).not.toContain("agent=");
  });

  it("browser back closes the profile: URL state replays", async () => {
    setUrl("/app/?view=agents");
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("main");
    await user.click(await screen.findByRole("button", { name: /Open profile for pr-reviewer/i }));
    await screen.findByLabelText(/Agent profile · pr-reviewer/i);

    await act(async () => {
      window.history.back();
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(screen.queryByLabelText(/Agent profile ·/i)).not.toBeInTheDocument();
    expect(window.location.search).not.toContain("agent=");
  });

  it("unknown agent id falls back honestly with a route-failure notice", async () => {
    setUrl("/app/?view=agents&agent=bogus-agent");
    render(<App />);
    await screen.findByRole("main");
    expect(screen.getByText(/Unknown agent in the URL/i)).toBeInTheDocument();
    expect(window.location.search).not.toContain("agent=");
  });
});

describe("routing — task queue ↔ workspace composer", () => {
  it('"New task" from the queue reopens the workspace composer in a fresh draft', async () => {
    setUrl("/app/?view=ide&section=tasks");
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: "← Queue" }));
    await screen.findByRole("listbox", { name: "Tasks" });
    expect(screen.queryByLabelText(/Ask agent or follow up/i)).not.toBeInTheDocument();

    const main = screen.getByRole("main");
    await user.click(within(main).getByRole("button", { name: "New task" }));
    await screen.findByLabelText(/Ask agent or follow up/i);
    expect(screen.getByText("New agent run")).toBeInTheDocument();
  });
});
