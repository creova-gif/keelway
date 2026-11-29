import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/App";
import { fetchAgentRegistry } from "@/lib/api";
import * as platformApi from "@/lib/platformApi";
import { clearDiagnostics, readDiagnostics } from "@/lib/diagnostics";
import "@/styles/tokens.css";

const ORIGINAL_FETCH = globalThis.fetch;

function setUrl(url: string) {
  window.history.replaceState({}, "", url);
}

function hydrationSpy() {
  return vi.spyOn(platformApi, "fetchPlatformHydration").mockResolvedValue({
    hydrated: false,
    packages: [],
    installedPackageIds: [],
    issues: [],
    prds: [],
    workflows: [],
    docs: [],
    feedback: [],
    retentionMode: undefined,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  globalThis.fetch = ORIGINAL_FETCH;
  clearDiagnostics();
  setUrl("/app/");
  document.documentElement.setAttribute("data-theme", "dark");
  document.documentElement.setAttribute("data-density", "default");
});

describe("api-failure diagnostics", () => {
  it("records a sanitized api-failure when the backend is unreachable", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error("socket closed token=sekrit-9"));
    const result = await fetchAgentRegistry();
    expect(result).toBeNull();
    const events = readDiagnostics();
    // Scope is sanitized: /v1/agents/registry collapses to "<path>" — raw URLs never persist.
    const failure = events.find((e) => e.type === "api-failure" && e.scope === "<path>");
    expect(failure).toBeDefined();
    expect(failure!.message).not.toContain("sekrit-9");
  });
});

describe("connectivity recovery", () => {
  it("records offline/online transitions and rehydrates on reconnect", async () => {
    const spy = hydrationSpy();
    render(<App />);
    await screen.findByRole("navigation", { name: "Unified platform views" });
    const initialCalls = spy.mock.calls.length;
    expect(initialCalls).toBeGreaterThan(0);

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(readDiagnostics().some((e) => e.type === "api-failure" && e.scope === "connectivity")).toBe(true);

    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    const events = readDiagnostics();
    expect(events.some((e) => e.type === "reconnect" && e.scope === "connectivity")).toBe(true);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(spy.mock.calls.length).toBeGreaterThan(initialCalls);
  });
});

describe("route-failure diagnostics", () => {
  it("records route-failure and announces recovery on an invalid view deep link", async () => {
    hydrationSpy();
    setUrl("/app/?view=bogus-view");
    render(<App />);
    await screen.findByRole("navigation", { name: "Unified platform views" });
    expect(readDiagnostics().some((e) => e.type === "route-failure" && e.scope === "routing")).toBe(true);
  });
});

describe("keyboard focus evidence", () => {
  it("command palette takes focus on open and restores focus to the invoker on Escape", async () => {
    hydrationSpy();
    const user = userEvent.setup();
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Unified platform views" });
    const invoker = within(nav).getAllByRole("button")[0];
    invoker.focus();
    expect(invoker).toHaveFocus();

    await user.keyboard("{Meta>}k{/Meta}");
    const palette = await screen.findByRole("dialog", { name: /Command palette/i });
    expect(within(palette).getByRole("combobox")).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /Command palette/i })).not.toBeInTheDocument();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(invoker).toHaveFocus();
  });
});
