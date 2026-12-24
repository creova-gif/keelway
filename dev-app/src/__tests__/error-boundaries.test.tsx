import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/App";
import { ViewErrorBoundary } from "@/components/shell/ViewErrorBoundary";
import {
  clearDiagnostics,
  exportDiagnostics,
  installGlobalDiagnostics,
  readDiagnostics,
  recordDiagnostic,
  sanitizeDiagnosticText,
} from "@/lib/diagnostics";
import "@/styles/tokens.css";

function setUrl(url: string) {
  window.history.replaceState({}, "", url);
}

function setFaultView(view: string | undefined) {
  if (view === undefined) delete (globalThis as Record<string, unknown>).__KEELWAY_FAULT_VIEW__;
  else (globalThis as Record<string, unknown>).__KEELWAY_FAULT_VIEW__ = view;
}

// P4 console freeze: these suites exercise the legacy 12-view rail and
// frozen/fold-pending surface content, so they run unfrozen.
beforeEach(() => {
  window.localStorage.setItem("kw.frozen_views", "off");
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.removeItem("kw.frozen_views");
  setFaultView(undefined);
  clearDiagnostics();
  setUrl("/app/");
});

function Thrower(): never {
  throw new Error("token=sekrit-123 deliberate test crash /Users/me/repo/file.ts");
}

describe("ViewErrorBoundary — isolation and recovery", () => {
  it("isolates a render crash, shows sanitized fallback and recovery actions", async () => {
    render(
      <ViewErrorBoundary boundaryName="Test view">
        <Thrower />
      </ViewErrorBoundary>,
    );
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(/hit a rendering error/i)).toBeInTheDocument();
    expect(within(alert).getByRole("button", { name: /Retry view/i })).toBeInTheDocument();
    expect(within(alert).getByRole("button", { name: /Copy diagnostics/i })).toBeInTheDocument();
    // Sanitized: token value redacted, absolute path stripped
    const rendered = alert.textContent ?? "";
    expect(rendered).not.toContain("sekrit-123");
    expect(rendered).not.toContain("/Users/me");
  });

  it("records the crash into the local diagnostics buffer", () => {
    render(
      <ViewErrorBoundary boundaryName="Diag view">
        <Thrower />
      </ViewErrorBoundary>,
    );
    const events = readDiagnostics();
    expect(events.length).toBeGreaterThan(0);
    const evt = events[events.length - 1]!;
    expect(evt.type).toBe("render-error");
    expect(evt.scope).toBe("Diag view");
    expect(evt.message).not.toContain("sekrit-123");
  });

  it("resets and retries children when resetKey changes", async () => {
    let shouldThrow = true;
    function MaybeThrow() {
      if (shouldThrow) throw new Error("boom");
      return <p>recovered content</p>;
    }
    const { rerender } = render(
      <ViewErrorBoundary boundaryName="Keyed view" resetKey="a">
        <MaybeThrow />
      </ViewErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    shouldThrow = false;
    rerender(
      <ViewErrorBoundary boundaryName="Keyed view" resetKey="b">
        <MaybeThrow />
      </ViewErrorBoundary>,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText("recovered content")).toBeInTheDocument();
  });

  it("Retry view remounts children without navigation", async () => {
    let shouldThrow = true;
    function MaybeThrow() {
      if (shouldThrow) throw new Error("boom");
      return <p>retried content</p>;
    }
    const user = userEvent.setup();
    render(
      <ViewErrorBoundary boundaryName="Retry view">
        <MaybeThrow />
      </ViewErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    shouldThrow = false;
    await user.click(screen.getByRole("button", { name: /Retry view/i }));
    expect(screen.getByText("retried content")).toBeInTheDocument();
  });
});

describe("diagnostics — sanitization, buffer bounds and export", () => {
  it("sanitizeDiagnosticText redacts tokens, bearer values, secrets and paths", () => {
    const dirty =
      "GET /v1/x?token=abc123 failed; Authorization: Bearer eyJhbGciOiJ; key=zzz; /Users/j/documents/repo/core/api.ts:42";
    const clean = sanitizeDiagnosticText(dirty);
    expect(clean).not.toContain("abc123");
    expect(clean).not.toContain("eyJhbGciOiJ");
    expect(clean).not.toContain("zzz");
    expect(clean).not.toContain("/Users/j");
  });

  it("export produces sanitized JSON and never touches the network", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    recordDiagnostic("api-failure", "test-scope", new Error("token=hunter2 down"));
    const exported = exportDiagnostics();
    const parsed = JSON.parse(exported) as { format: string; events: Array<{ message: string }> };
    expect(parsed.format).toBe("keelway-diagnostics/v1");
    expect(parsed.events.some((e) => e.message.includes("hunter2"))).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("installGlobalDiagnostics records unhandled promise rejections", () => {
    const uninstall = installGlobalDiagnostics();
    const before = readDiagnostics().length;
    // jsdom lacks a PromiseRejectionEvent constructor — a plain Event with a
    // `reason` property exercises the same handler path.
    const evt = new Event("unhandledrejection") as Event & { reason?: unknown };
    evt.reason = new Error("async blew up token=zzz");
    act(() => {
      window.dispatchEvent(evt);
    });
    expect(readDiagnostics().length).toBe(before + 1);
    const last = readDiagnostics()[readDiagnostics().length - 1]!;
    expect(last.type).toBe("unhandled-rejection");
    expect(last.message).not.toContain("zzz");
    uninstall();
  });
});

describe("App-level fault injection — a view crash keeps the shell alive", () => {
  it("injected fault in the marketplace view shows fallback while navigation still works", async () => {
    setUrl("/app/");
    const user = userEvent.setup();
    setFaultView("marketplace");
    render(<App />);
    const nav = await screen.findByRole("navigation", { name: "Unified platform views" });
    await user.click(within(nav).getByRole("button", { name: "Marketplace" }));

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(/hit a rendering error/i)).toBeInTheDocument();
    expect(within(alert).getByRole("button", { name: /Return to Workspace/i })).toBeInTheDocument();

    // Shell stays alive: the view rail still navigates to an unaffected view
    await user.click(within(nav).getByRole("button", { name: "Documentation" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: "Documentation" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(readDiagnostics().some((e) => e.type === "render-error")).toBe(true);
  });

  it("Return to IDE recovery navigates to a working view", async () => {
    setUrl("/app/?view=marketplace");
    const user = userEvent.setup();
    setFaultView("marketplace");
    render(<App />);
    const alert = await screen.findByRole("alert");
    await user.click(within(alert).getByRole("button", { name: /Return to Workspace/i }));
    const nav = screen.getByRole("navigation", { name: "Unified platform views" });
    expect(within(nav).getByRole("button", { name: "Workspace" })).toHaveAttribute("aria-current", "page");
  });
});
