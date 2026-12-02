import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsDangerPanel } from "@/components/screens/settings/SettingsDangerPanel";
import { SettingsSubNav } from "@/components/screens/settings/navigation";
import { SettingsWorkspace } from "@/components/screens/SettingsWorkspace";
import { runAxe } from "@/test/setup";
import type { ApprovalRuleItem } from "@/lib/types";

function makeRule(id: string, toolName = "fs.write"): ApprovalRuleItem {
  return {
    id,
    toolName,
    scope: "workspace",
    createdBy: "operator",
    createdAtEpoch: 1_700_000_000,
    boundModelId: null,
    boundPromptVersion: null,
    expiresAtEpoch: null,
    expired: false,
  };
}

afterEach(() => {
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-contrast");
  document.documentElement.removeAttribute("data-density");
  document.documentElement.removeAttribute("data-reduce-motion");
  window.history.replaceState({}, "", "/app/");
});

describe("Settings navigation — grouped sections (artboard 25.19)", () => {
  it("renders grouped nav with Danger zone separated last and preserves section labels", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <SettingsSubNav activeSubSection="general" onSelectSubSection={onSelect} />,
    );

    const nav = screen.getByRole("navigation", { name: /Settings sections/i });
    for (const group of ["Agents & Models", "Governance & Security", "Workspace", "Plan & Labs", "Danger zone"]) {
      expect(within(nav).getByRole("group", { name: group })).toBeInTheDocument();
    }

    // All prior section labels remain reachable as buttons.
    for (const label of [
      /Permissions & Manifests/i,
      /Models & 4D Routing/i,
      /Governance & Keys/i,
      /Network & Egress/i,
      /General & Workspace/i,
      /Appearance & Density/i,
      /Keyboard Shortcuts/i,
      /Plan & Billing/i,
      /Labs/i,
    ]) {
      expect(within(nav).getByRole("button", { name: label })).toBeInTheDocument();
    }

    await user.click(within(nav).getByRole("button", { name: /^Danger zone$/i }));
    expect(onSelect).toHaveBeenCalledWith("danger");
  });

  it("passes axe on the grouped nav", async () => {
    const { container } = render(
      <SettingsSubNav activeSubSection="danger" onSelectSubSection={() => {}} />,
    );
    expect(await runAxe(container)).toHaveNoViolations();
  });
});

describe("SettingsWorkspace — danger subsection", () => {
  it("renders the danger panel for defaultSubSection='danger' with a semantic danger group", async () => {
    render(<SettingsWorkspace defaultSubSection="danger" scopedRules={[]} />);
    const heading = await screen.findByRole("heading", { name: /Revoke all approval rules/i });
    const group = heading.closest('[role="group"][aria-label="Danger zone"]');
    expect(group).not.toBeNull();
    expect(within(group as HTMLElement).getByRole("heading", { name: /Reset appearance/i })).toBeInTheDocument();
  });
});

describe("SettingsDangerPanel — revoke all approval rules", () => {
  it("requires an armed two-step confirm, revokes every rule, and reports the count", async () => {
    const user = userEvent.setup();
    const rules = [makeRule("r-1"), makeRule("r-2", "net.egress")];
    const revokeRuleFn = vi.fn().mockResolvedValue(undefined);
    const onUpdate = vi.fn();

    render(
      <SettingsDangerPanel
        scopedRules={rules}
        onUpdateScopedRules={onUpdate}
        revokeRuleFn={revokeRuleFn}
      />,
    );

    const revokeBtn = screen.getByRole("button", { name: /Revoke all \(2\)/i });
    await user.click(revokeBtn);
    expect(revokeRuleFn).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Confirm revoke all \(2\)/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Confirm revoke all \(2\)/i }));
    await waitFor(() => expect(revokeRuleFn).toHaveBeenCalledTimes(2));
    expect(revokeRuleFn).toHaveBeenCalledWith("r-1");
    expect(revokeRuleFn).toHaveBeenCalledWith("r-2");
    expect(onUpdate).toHaveBeenCalledWith([]);
    expect(await screen.findByText(/All 2 approval rules revoked/i)).toBeInTheDocument();
  });

  it("keeps rules whose revoke call failed and says so", async () => {
    const user = userEvent.setup();
    const rules = [makeRule("r-1"), makeRule("r-2")];
    const revokeRuleFn = vi.fn().mockImplementation((id: string) =>
      id === "r-2" ? Promise.reject(new Error("locked")) : Promise.resolve(undefined),
    );
    const onUpdate = vi.fn();

    render(
      <SettingsDangerPanel
        scopedRules={rules}
        onUpdateScopedRules={onUpdate}
        revokeRuleFn={revokeRuleFn}
      />,
    );

    await user.click(screen.getByRole("button", { name: /Revoke all \(2\)/i }));
    await user.click(screen.getByRole("button", { name: /Confirm revoke all \(2\)/i }));

    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith([rules[1]]));
    expect(await screen.findByText(/1 rule could not be revoked/i)).toBeInTheDocument();
  });

  it("cancelling the armed confirm revokes nothing", async () => {
    const user = userEvent.setup();
    const revokeRuleFn = vi.fn();
    render(
      <SettingsDangerPanel scopedRules={[makeRule("r-1")]} revokeRuleFn={revokeRuleFn} />,
    );
    await user.click(screen.getByRole("button", { name: /Revoke all \(1\)/i }));
    await user.click(screen.getByRole("button", { name: /^Cancel$/i }));
    expect(revokeRuleFn).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Revoke all \(1\)/i })).toBeInTheDocument();
  });

  it("disables the action and shows 'no standing rules' when the workspace has none", async () => {
    render(
      <SettingsDangerPanel
        scopedRules={[]}
        fetchRulesFn={vi.fn().mockResolvedValue({ rules: [], workspace: "default" })}
        revokeRuleFn={vi.fn()}
      />,
    );
    expect(await screen.findByText(/no standing rules/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Revoke all \(0\)/i })).toBeDisabled();
  });

  it("surfaces a fetch failure as an alert instead of pretending the list is empty", async () => {
    render(
      <SettingsDangerPanel
        fetchRulesFn={vi.fn().mockRejectedValue(new Error("offline"))}
        revokeRuleFn={vi.fn()}
      />,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    expect(screen.queryByText(/no standing rules/i)).not.toBeInTheDocument();
  });
});

describe("SettingsDangerPanel — reset preferences", () => {
  it("requires armed confirm then invokes onResetPreferences once", async () => {
    const user = userEvent.setup();
    const onReset = vi.fn();
    render(<SettingsDangerPanel scopedRules={[]} onResetPreferences={onReset} />);

    await user.click(screen.getByRole("button", { name: /^Reset preferences$/i }));
    expect(onReset).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: /Confirm reset/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/preferences reset/i)).toBeInTheDocument();
  });
});
