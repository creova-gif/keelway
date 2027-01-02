import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PlatformSidebarHeader } from "@/components/platform/PlatformSidebarHeader";
import "@/styles/tokens.css";

function renderHeader() {
  const onChangeRbacRole = vi.fn();
  render(
    <PlatformSidebarHeader
      activeView="home"
      onSelectView={vi.fn()}
      experienceMode="builder"
      onChangeExperienceMode={vi.fn()}
      subscriptionTier="community"
      onChangeSubscriptionTier={vi.fn()}
      workspacePath="/workspace/default"
      workspaceBranch="main"
      activeModelLabel="coder-7b"
      pendingApprovalCount={0}
      onChangeRbacRole={onChangeRbacRole}
    />,
  );
  return { onChangeRbacRole };
}

describe("RBAC role select — escalation guard", () => {
  it("applies a privilege downgrade instantly, without a confirm step", async () => {
    const user = userEvent.setup();
    const { onChangeRbacRole } = renderHeader(); // local role starts at owner
    await user.selectOptions(screen.getByLabelText("Active RBAC role"), "viewer");
    expect(onChangeRbacRole).toHaveBeenCalledWith("viewer");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("holds an elevation for confirmation — Apply commits, Cancel reverts", async () => {
    const user = userEvent.setup();
    const { onChangeRbacRole } = renderHeader();

    // Step down to viewer first (instant), then try to climb back.
    await user.selectOptions(screen.getByLabelText("Active RBAC role"), "viewer");

    await user.selectOptions(screen.getByLabelText("Active RBAC role"), "admin");
    expect(onChangeRbacRole).not.toHaveBeenCalledWith("admin");
    expect(screen.getByRole("alert")).toHaveTextContent("Role → admin");

    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onChangeRbacRole).toHaveBeenCalledWith("admin");
    expect(screen.queryByRole("alert")).toBeNull();

    await user.selectOptions(screen.getByLabelText("Active RBAC role"), "owner");
    expect(screen.getByRole("alert")).toHaveTextContent("Role → owner");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onChangeRbacRole).not.toHaveBeenCalledWith("owner");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByLabelText<HTMLSelectElement>("Active RBAC role").value).toBe("admin");
  });
});
