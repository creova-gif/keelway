import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AgentsWorkspaceView } from "@/components/platform/AgentsWorkspaceView";
import type { LifecycleAgentItem } from "@/lib/platformData";
import type { AgentManifestItem } from "@/lib/types";

function makeAgent(overrides: Partial<LifecycleAgentItem> = {}): LifecycleAgentItem {
  return {
    id: "agent-x",
    name: "agent-x",
    roleTitle: "Test Agent",
    plainSummary: "summary",
    stage: "3. Tracking",
    defaultModel: "keelway-core:7b",
    tools: ["read_file", "run_tests"],
    requiresP10: false,
    promptVersion: "p-14",
    status: "ready",
    ...overrides,
  };
}

function makeManifest(overrides: Partial<AgentManifestItem> = {}): AgentManifestItem {
  return {
    id: "agent-x@1.0.0",
    name: "agent-x",
    version: "1.0.0",
    schemaVersion: "keelway.agent/v1",
    description: "test manifest",
    enabled: true,
    tools: ["read_file", "run_tests", "exec_sandbox"],
    networkAllowed: false,
    maxTier: 3,
    signatureStatus: "verified",
    ...overrides,
  };
}

function renderAgents(props: {
  agents?: LifecycleAgentItem[];
  fetchManifestsFn?: () => Promise<AgentManifestItem[]>;
}) {
  return render(
    <AgentsWorkspaceView
      experienceMode="builder"
      agents={props.agents ?? [makeAgent()]}
      teams={[]}
      onCreateCustomAgent={() => {}}
      onDispatchTeam={async () => true}
      onUpdateAgentModel={() => {}}
      onJumpToIdeTask={() => {}}
      fetchManifestsFn={props.fetchManifestsFn ?? vi.fn().mockResolvedValue([])}
    />,
  );
}

describe("AgentsWorkspaceView — policy surface chips (25.11)", () => {
  it("joins manifest by name: manifest tools/egress/tier win over lifecycle fallbacks", async () => {
    renderAgents({ fetchManifestsFn: vi.fn().mockResolvedValue([makeManifest()]) });
    await waitFor(() => expect(screen.getByText("grants:3 tools")).toBeInTheDocument());
    expect(screen.getByText("egress:denied")).toBeInTheDocument();
    expect(screen.getByText("tier:T3")).toBeInTheDocument();
  });

  it("falls back to lifecycle tools + unreported tier when no manifest matches", async () => {
    renderAgents({ fetchManifestsFn: vi.fn().mockResolvedValue([]) });
    await waitFor(() => expect(screen.getByText("grants:2 tools")).toBeInTheDocument());
    expect(screen.getByText("egress:undeclared")).toBeInTheDocument();
    expect(screen.getByText("tier:unreported")).toBeInTheDocument();
  });

  it("flags egress:allowed when manifest permits network egress", async () => {
    renderAgents({
      fetchManifestsFn: vi.fn().mockResolvedValue([makeManifest({ networkAllowed: true })]),
    });
    await waitFor(() => expect(screen.getByText("egress:allowed")).toBeInTheDocument());
  });

  it("treats a manifest fetch failure as undeclared, never as healthy", async () => {
    renderAgents({ fetchManifestsFn: vi.fn().mockRejectedValue(new Error("offline")) });
    await waitFor(() => expect(screen.getByText("egress:undeclared")).toBeInTheDocument());
  });
});
