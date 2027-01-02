import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrchestrationMap } from "@/components/platform/OrchestrationMap";
import { AgentsWorkspaceView } from "@/components/platform/AgentsWorkspaceView";
import { INITIAL_LIFECYCLE_AGENTS, INITIAL_MULTI_AGENT_TEAMS } from "@/lib/platformData";
import { axe } from "@/test/setup";
import "@/styles/tokens.css";

function renderMap(overrides: Partial<React.ComponentProps<typeof OrchestrationMap>> = {}) {
  return render(
    <OrchestrationMap
      agents={INITIAL_LIFECYCLE_AGENTS}
      teams={INITIAL_MULTI_AGENT_TEAMS}
      {...overrides}
    />,
  );
}

describe("OrchestrationMap — artboard 25.8 delegation graph", () => {
  it("renders the graph with one node per agent, SDLC stage columns, and attention roll-up", async () => {
    renderMap();

    const section = screen.getByRole("region", { name: "Multi-agent orchestration map" });
    // 12 catalog agents -> 12 node buttons
    for (const agent of INITIAL_LIFECYCLE_AGENTS) {
      expect(
        within(section).getByRole("button", { name: new RegExp(agent.name) }),
      ).toBeInTheDocument();
    }
    // Attention roll-up: no fixture agent is gated (devops-sre reports ready —
    // a fixture must not fabricate a pending P-10), security-release team held,
    // 2 pending delegations
    expect(within(section).queryByText(/agent gated/)).not.toBeInTheDocument();
    expect(within(section).getByText(/1 team held/)).toBeInTheDocument();
    expect(within(section).getByText(/2 delegations pending/)).toBeInTheDocument();
    expect(within(section).getByText(/7 delegations across 3 teams/)).toBeInTheDocument();

    expect(await axe(section)).toHaveNoViolations();
  });

  it("switches to the accessible delegation edge list with real handoffs, envelopes, and P-10 gates", async () => {
    const user = userEvent.setup();
    renderMap();

    await user.click(screen.getByRole("button", { name: "List" }));

    const list = screen.getByRole("list", { name: "Delegation edge list" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(7);

    // Known edge: feature-coder -> qa-ci-runner inside Idea-to-Production Squad, held at P-10
    const gated = items.find((li) => li.textContent?.includes("qa-ci-runner"));
    expect(gated).toBeDefined();
    expect(gated!.textContent).toContain("feature-coder");
    expect(gated!.textContent).toContain("Idea-to-Production Squad");
    expect(gated!.textContent).toContain("needs approval");
    expect(gated!.textContent).toContain("P-10 gate");
    expect(gated!.textContent).toContain("2 tools"); // qa-ci-runner envelope

    // Security squad handoff into devops-sre (needs_approval agent)
    const sre = items.find((li) => li.textContent?.includes("devops-sre"));
    expect(sre).toBeDefined();
    expect(sre!.textContent).toContain("security-auditor");
    expect(sre!.textContent).toContain("Security & Release Gate Squad");
  });

  it("selecting a node opens the delegation detail with envelope, inbound and outbound edges", async () => {
    const user = userEvent.setup();
    const onOpenProfile = vi.fn();
    renderMap({ onOpenProfile });

    await user.click(screen.getByRole("button", { name: /devops-sre/ }));

    const detail = screen.getByRole("region", { name: "devops-sre delegation detail" });
    expect(within(detail).getByText(/3 tool/)).toBeInTheDocument();
    expect(within(detail).getByText(/P-10 gated/)).toBeInTheDocument();
    expect(within(detail).getByText(/security-auditor/)).toBeInTheDocument(); // receives from
    expect(within(detail).getByText(/terminal \/ no outbound delegations/)).toBeInTheDocument();

    await user.click(within(detail).getByRole("button", { name: "Open profile" }));
    expect(onOpenProfile).toHaveBeenCalledWith("devops-sre");
  });

  it("renders the empty state honestly when teams have no cross-agent handoffs", async () => {
    const user = userEvent.setup();
    renderMap({
      teams: INITIAL_MULTI_AGENT_TEAMS.map((t) => ({
        ...t,
        executionSteps: t.executionSteps.slice(0, 1),
      })),
    });

    await user.click(screen.getByRole("button", { name: "List" }));
    expect(
      screen.getByText(/No delegation edges — teams have no multi-agent handoffs yet/),
    ).toBeInTheDocument();
    // No fixture agent fabricates a gate — the roll-up omits the gated badge
    expect(screen.queryByText(/agent gated/)).not.toBeInTheDocument();
  });

  it("is reachable from AgentsWorkspaceView via the Orchestration map pane toggle", async () => {
    const user = userEvent.setup();
    render(
      <AgentsWorkspaceView
        experienceMode="builder"
        agents={INITIAL_LIFECYCLE_AGENTS}
        teams={INITIAL_MULTI_AGENT_TEAMS}
        onCreateCustomAgent={() => {}}
        onDispatchTeam={async () => true}
        onUpdateAgentModel={() => {}}
        onJumpToIdeTask={() => {}}
        workspaceId="default"
        activeRbacRole="owner"
      />,
    );

    // Catalog pane is default
    expect(screen.getByRole("heading", { name: "Lifecycle Agents (12)" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Orchestration map" }));
    expect(
      screen.getByRole("region", { name: "Multi-agent orchestration map" }),
    ).toBeInTheDocument();
    // Catalog content is swapped out
    expect(screen.queryByRole("heading", { name: "Lifecycle Agents (12)" })).not.toBeInTheDocument();

    // Selecting a node opens the profile panel inside the map pane
    await user.click(screen.getByRole("button", { name: /security-auditor/ }));
    await user.click(screen.getByRole("button", { name: "Open profile" }));
    expect((await screen.findAllByText(/security-auditor/i)).length).toBeGreaterThan(0);
  });
});
