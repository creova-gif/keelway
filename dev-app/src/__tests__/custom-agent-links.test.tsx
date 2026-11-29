import { beforeEach, describe, expect, it } from "vitest";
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
