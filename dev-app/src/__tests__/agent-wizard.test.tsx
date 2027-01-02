import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AgentsWorkspaceView } from "@/components/platform/AgentsWorkspaceView";
import { INITIAL_LIFECYCLE_AGENTS, INITIAL_MULTI_AGENT_TEAMS } from "@/lib/platformData";
import "@/styles/tokens.css";

function renderAgents() {
  return render(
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
}

describe("AgentsWorkspaceView — 4-step agent creation wizard (25.5)", () => {
  it("gates progression on identity fields and shows grant review before save", async () => {
    const user = userEvent.setup();
    renderAgents();

    const section = screen.getByRole("region", { name: /Create custom lifecycle agent/i });
    const stepsNav = within(section).getByRole("navigation", { name: "Agent creation steps" });

    // Step 1 renders; forward jump and Next are gated on name+role
    expect(within(stepsNav).getByRole("button", { name: /1\. Identity/ })).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(within(section).getByRole("button", { name: "Next" })).toBeDisabled();
    expect(within(stepsNav).getByRole("button", { name: /4\. Review grants/ })).toBeDisabled();
    expect(section.querySelector("table")).toBeNull();

    await user.type(within(section).getByLabelText("Custom agent name"), "migration-guardian");
    await user.type(
      within(section).getByLabelText("Custom agent role"),
      "Zero-Downtime Schema Reviewer",
    );

    // Step 2 — model & runtime
    await user.click(within(section).getByRole("button", { name: "Next" }));
    expect(within(section).getByLabelText("Custom agent default model")).toBeInTheDocument();
    expect(within(section).getByLabelText("Model routing policy")).toBeInTheDocument();

    // Step 3 — tools & bounds
    await user.click(within(section).getByRole("button", { name: "Next" }));
    expect(within(section).getByLabelText("Allowed tool scopes")).toBeInTheDocument();
    expect(within(section).getByLabelText("Budget cap USD per run")).toBeInTheDocument();

    // Step 4 — grant review before save
    await user.click(within(section).getByRole("button", { name: "Next" }));
    const review = within(section).getByRole("table", { name: "Grant review" });
    expect(within(review).getByText("migration-guardian · Zero-Downtime Schema Reviewer")).toBeInTheDocument();
    expect(within(review).getByText("read_file")).toBeInTheDocument();
    expect(within(review).getByText(/P-10 human gate on mutations/)).toBeInTheDocument();
    expect(within(review).getByText(/\$0\.50 \/ run · 50 max steps/)).toBeInTheDocument();

    await user.click(within(section).getByRole("button", { name: /^Create custom agent$/i }));
    expect(
      await screen.findByRole("heading", { name: "migration-guardian" }),
    ).toBeInTheDocument();
  });

  it("supports Back navigation without losing entered values", async () => {
    const user = userEvent.setup();
    renderAgents();
    const section = screen.getByRole("region", { name: /Create custom lifecycle agent/i });

    await user.type(within(section).getByLabelText("Custom agent name"), "keeper");
    await user.type(within(section).getByLabelText("Custom agent role"), "Custodian");
    await user.click(within(section).getByRole("button", { name: "Next" }));
    await user.selectOptions(
      within(section).getByLabelText("Model routing policy"),
      "local_only",
    );
    await user.click(within(section).getByRole("button", { name: "Back" }));

    expect(within(section).getByLabelText("Custom agent name")).toHaveValue("keeper");
    await user.click(within(section).getByRole("button", { name: "Next" }));
    expect(within(section).getByLabelText("Model routing policy")).toHaveValue("local_only");
  });
});
