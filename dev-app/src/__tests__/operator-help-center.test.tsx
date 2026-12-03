import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OperatorHelpCenter, HELP_GUIDES } from "@/components/platform/OperatorHelpCenter";
import { axe } from "@/test/setup";
import "@/styles/tokens.css";

describe("OperatorHelpCenter — Paper 25.21 help browser", () => {
  it("renders the sectioned help index with all curated guides", async () => {
    render(<OperatorHelpCenter />);

    expect(screen.getByText(/find the right procedure/i)).toBeInTheDocument();
    for (const section of ["Getting started", "Governance", "Operations", "Security"]) {
      expect(screen.getByRole("heading", { name: section })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: /first-run checklist/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /p-10 approval model/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /install signed packs/i })).toBeInTheDocument();
    expect(HELP_GUIDES.length).toBeGreaterThanOrEqual(10);
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("filters the index via search and quick-topic chips", async () => {
    const user = userEvent.setup();
    render(<OperatorHelpCenter />);

    await user.type(screen.getByRole("searchbox", { name: /search help guides/i }), "worm");
    expect(screen.getByRole("button", { name: /vault & disk health/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /receipt audit trail/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /receipts explained/i }));
    const guide = screen.getByRole("region", { name: /selected help guide/i });
    expect(within(guide).getByText("Receipt audit trail")).toBeInTheDocument();
    expect(within(guide).getByText(/hash chained to the previous entry/i)).toBeInTheDocument();
  });

  it("shows an honest empty state for unmatched queries", async () => {
    const user = userEvent.setup();
    render(<OperatorHelpCenter />);

    await user.type(screen.getByRole("searchbox", { name: /search help guides/i }), "xyzzy-nothing");
    expect(screen.getByText(/no guides match/i)).toBeInTheDocument();
  });

  it("lists only real keyboard shortcuts and builds a redacted diagnostic bundle", async () => {
    const user = userEvent.setup();
    render(<OperatorHelpCenter />);

    const shortcuts = screen.getByRole("region", { name: /keyboard shortcuts/i });
    expect(within(shortcuts).getByText("⌘K / Ctrl+K")).toBeInTheDocument();
    expect(within(shortcuts).getByText(/command palette/i)).toBeInTheDocument();
    // No invented navigation chords
    expect(within(shortcuts).queryByText(/⌘G/i)).not.toBeInTheDocument();

    const report = screen.getByRole("region", { name: /report an issue/i });
    await user.click(within(report).getByRole("button", { name: /preview bundle/i }));
    const preview = screen.getByLabelText(/diagnostic bundle preview/i);
    const bundle = JSON.parse(preview.textContent ?? "{}");
    expect(bundle.bundleId).toMatch(/^D-/);
    expect(bundle.surface).toBe("keelway-dev-app");
    expect(bundle.redaction).toMatch(/never included/i);
    // Bundle must not contain prompts, paths, or token material
    expect(preview.textContent).not.toMatch(/sk-|Bearer|password/i);

    await user.click(within(report).getByRole("button", { name: /cancel/i }));
    expect(screen.queryByLabelText(/diagnostic bundle preview/i)).not.toBeInTheDocument();
  });
});
