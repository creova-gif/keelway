import { beforeEach, describe, expect, it, vi } from "vitest";
import * as runtimeApi from "@/lib/platformRuntimeApi";
import { render, screen, within } from "@testing-library/react";
import { App } from "@/App";
import {
  initialAgentPool,
  isKnownAgentId,
  persistCustomAgent,
  readPersistedCustomAgents,
} from "@/lib/customAgents";
import type { LifecycleAgentItem } from "@/lib/platformData";
import "@/styles/tokens.css";

const STORAGE_KEY = "keelway.custom-agents";

const customAgent: LifecycleAgentItem = {
  id: "custom-qa-sentinel-1",
  name: "QA Sentinel",
  roleTitle: "Automated QA reviewer",
  plainSummary: "Reviews changes against the test plan",
  stage: "Custom Lifecycle",
  defaultModel: "qwen2.5-coder",
  tools: ["shell", "read"],
  requiresP10: false,
  promptVersion: "p-14",
  status: "ready",
  isCustom: true,
  instructions: "Run the suite, flag regressions",
  registration: "registered",
  manifestDigest: "sha256:test",
};

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/app/");
});

describe("custom-agent persistence", () => {
  it("round-trips persisted agents and drops corrupt entries", () => {
    persistCustomAgent(customAgent);
    expect(readPersistedCustomAgents().map((a) => a.id)).toEqual([customAgent.id]);
    window.localStorage.setItem(STORAGE_KEY, '[{"id":"broken"}, 42, null]');
    expect(readPersistedCustomAgents()).toEqual([]);
    window.localStorage.setItem(STORAGE_KEY, "not json{{");
    expect(readPersistedCustomAgents()).toEqual([]);
  });

  it("isKnownAgentId covers static and persisted agents only", () => {
    expect(isKnownAgentId("code-architect")).toBe(true);
    expect(isKnownAgentId(customAgent.id)).toBe(false);
    persistCustomAgent(customAgent);
    expect(isKnownAgentId(customAgent.id)).toBe(true);
    expect(isKnownAgentId("nonexistent-agent")).toBe(false);
    expect(initialAgentPool()[0]!.id).toBe(customAgent.id); // customs lead the pool
  });
});

describe("runtime custom-agent deep links (?agent=)", () => {
  it("opens a persisted custom agent's profile from a boot deep link", async () => {
    persistCustomAgent(customAgent);
    window.history.replaceState({}, "", `/app/?view=agents&agent=${customAgent.id}`);
    render(<App />);
    const panel = await screen.findByRole("region", { name: /Agent profile · QA Sentinel/i });
    expect(within(panel).getByRole("button", { name: /Close profile/i })).toBeInTheDocument();
    expect(window.location.search).toContain(`agent=${customAgent.id}`);
  });

  it("keeps route-failure behavior for truly unknown ids", async () => {
    window.history.replaceState({}, "", "/app/?view=agents&agent=ghost-404");
    render(<App />);
    await screen.findByRole("navigation", { name: "Unified platform views" });
    expect(screen.queryByRole("region", { name: /Agent profile ·/i })).not.toBeInTheDocument();
  });
});

describe("workspace deep links (?workspace=)", () => {
  it("activates a non-default workspace from a boot deep link", async () => {
    window.history.replaceState({}, "", "/app/?workspace=hipaa-intake");
    render(<App />);
    const switcher = (await screen.findByLabelText(/Active workspace switcher/i)) as HTMLSelectElement;
    expect(switcher.value).toBe("hipaa-intake");
    await screen.findByRole("navigation", { name: "Unified platform views" });
    expect(window.location.search).toContain("workspace=hipaa-intake");
  });

  it("serializes a workspace switch into the URL and keeps default clean", async () => {
    window.history.replaceState({}, "", "/app/?view=agents");
    render(<App />);
    const switcher = (await screen.findByLabelText(/Active workspace switcher/i)) as HTMLSelectElement;
    expect(switcher.value).toBe("default");
    expect(window.location.search).not.toContain("workspace=");

    switcher.value = "finops-eu";
    switcher.dispatchEvent(new Event("change", { bubbles: true }));
    await screen.findByRole("navigation", { name: "Unified platform views" });
    await vi.waitFor(() => expect(window.location.search).toContain("workspace=finops-eu"));
  });

  it("recovers with route-failure for unknown workspace ids", async () => {
    window.history.replaceState({}, "", "/app/?workspace=nope-ws");
    render(<App />);
    const switcher = (await screen.findByLabelText(/Active workspace switcher/i)) as HTMLSelectElement;
    expect(switcher.value).toBe("default");
    const diags = JSON.parse(localStorage.getItem("keelway.diagnostics") || "[]") as Array<{ type: string }>;
    expect(diags.some((d) => d.type === "route-failure")).toBe(true);
  });

  it("makes persisted custom workspaces link-stable", async () => {
    window.localStorage.setItem(
      "keelway.workspaces",
      JSON.stringify([{ id: "lab-eu-2", name: "EU Lab 2", branch: "main", path: "/workspace/lab-eu-2" }]),
    );
    window.history.replaceState({}, "", "/app/?workspace=lab-eu-2");
    render(<App />);
    const switcher = (await screen.findByLabelText(/Active workspace switcher/i)) as HTMLSelectElement;
    expect(switcher.value).toBe("lab-eu-2");
  });
});

describe("pending workspace resolution", () => {
  it("adopts a backend-only workspace id once the directory merges", async () => {
    // Hold the directory response until after the boot assertion so the
    // pre-merge "default" value is deterministically observable.
    let resolveWorkspaces!: (v: Awaited<ReturnType<typeof runtimeApi.fetchWorkspacesList>>) => void;
    vi.spyOn(runtimeApi, "fetchWorkspacesList").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveWorkspaces = resolve;
        }),
    );
    window.history.replaceState({}, "", "/app/?workspace=backend-only-ws");
    render(<App />);
    const switcher = (await screen.findByLabelText(/Active workspace switcher/i)) as HTMLSelectElement;
    expect(switcher.value).toBe("default"); // unknown at boot -> default
    resolveWorkspaces([
      { id: "backend-only-ws", name: "Backend Only", branch: "main", path: "/workspace/backend-only-ws" },
    ]);
    await vi.waitFor(() => expect(switcher.value).toBe("backend-only-ws"));
    const diags = JSON.parse(localStorage.getItem("keelway.diagnostics") || "[]") as Array<{ type: string }>;
    expect(diags.some((d) => d.type === "route-failure")).toBe(true);
    expect(diags.some((d) => d.type === "route-recovery")).toBe(true);
    vi.restoreAllMocks();
  });
});
