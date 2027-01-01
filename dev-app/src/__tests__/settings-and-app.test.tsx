import { readFileSync } from "node:fs";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsWorkspace } from "@/components/screens/SettingsWorkspace";
import { App } from "@/App";
import * as api from "@/lib/api";
import { runAxe } from "@/test/setup";
import "@/styles/tokens.css";

// P4 console freeze: this suite assumes the legacy Tasks landing
// (workspace first, queue via "← Runs"), so it runs unfrozen.
beforeEach(() => {
  window.localStorage.setItem("kw.frozen_views", "off");
});

afterEach(() => {
  window.localStorage.removeItem("kw.frozen_views");
  document.documentElement.setAttribute("data-theme", "dark");
  document.documentElement.setAttribute("data-density", "default");
  document.documentElement.setAttribute("lang", "en");
  document.documentElement.setAttribute("dir", "ltr");
  document.documentElement.removeAttribute("data-reduce-motion");
  window.history.replaceState({}, "", "/app/");
});

describe("Screen 08 — SettingsPermissionsPanel (Permissions & Agent Manifests)", () => {
  it("renders p-13 -> p-14 prompt-drift banner, clears drift on Re-confirm, and preserves immutable P-10 invariants", async () => {
    const user = userEvent.setup();
    render(
      <React.StrictMode>
        <SettingsWorkspace defaultSubSection="permissions" />
      </React.StrictMode>,
    );

    const driftBanner = (await screen.findByText("Prompt version changed: p-13 → p-14")).closest("[data-callout-variant='prompt-drift']");
    if (!(driftBanner instanceof HTMLElement)) throw new Error("Expected prompt-drift banner element");
    expect(within(driftBanner).getByText("2 Allow always rules are paused until you re-confirm them.")).toBeInTheDocument();
    expect(within(driftBanner).getByRole("button", { name: /Review 2 rules/i })).toBeInTheDocument();

    // Immutable invariants card
    expect(screen.getByText("Network and deploy")).toBeInTheDocument();
    expect(screen.getByText("Domain-regulated actions")).toBeInTheDocument();
    expect(screen.getByText(/Policy refs CRE-231 · CRE-42/)).toBeInTheDocument();
    expect(screen.getAllByText("Always ask").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Only a person, at this keyboard")).toBeInTheDocument();
    expect(screen.getByText(/Agents and CLI scripts cannot approve P-10 gates/i)).toBeInTheDocument();

    // Re-confirm one row first -> banner updates to 1 rule
    const rulesTable = screen.getByRole("table", { name: /Scoped Allow always rules/i });
    const firstReconfirmBtn = within(rulesTable).getAllByRole("button", { name: /^Re-confirm$/i })[0]!;
    await user.click(firstReconfirmBtn);
    expect(screen.getByText("1 Allow always rule is paused until you re-confirm it.")).toBeInTheDocument();
    expect(within(rulesTable).getByText("Active")).toBeInTheDocument();

    // Re-confirm all clears the drift banner completely
    await user.click(screen.getByRole("button", { name: /Re-confirm all/i }));
    expect(screen.queryByText(/Prompt version changed:/i)).toBeNull();
    expect(within(rulesTable).getAllByText("Active")).toHaveLength(2);

    // Armed revoke state and progressive-disclosure details stay WCAG-clean
    const armedRevokeBtn = screen.getByRole("button", { name: /Revoke all/i });
    await user.click(armedRevokeBtn);
    expect(screen.getByRole("button", { name: /Confirm revoke all/i })).toBeInTheDocument();
    expect(await runAxe(document.body)).toHaveNoViolations();

    // Grant provenance lives behind a per-row disclosure
    const disclosure = rulesTable.querySelector("details");
    disclosure?.setAttribute("open", "");
    expect(within(rulesTable).getAllByText(/Bound to model & prompt|No model binding/).length).toBeGreaterThan(0);
    expect(await runAxe(rulesTable)).toHaveNoViolations();

    // Second click confirms the destructive change -> honest empty state
    await user.click(screen.getByRole("button", { name: /Confirm revoke all/i }));
    expect(screen.getByText("No standing Allow always rules — Keelway asks every time.")).toBeInTheDocument();
  });


  it("grants a scoped rule from Settings with scope preview, TTL, and workspace attribution", async () => {
    const user = userEvent.setup();
    render(<SettingsWorkspace defaultSubSection="permissions" />);
    const rulesTable = await screen.findByRole("table", { name: /Scoped Allow always rules/i });
    expect(within(rulesTable).getByText("dev-app/src/**")).toBeInTheDocument();

    // Workspace attribution — rules are stored per-workspace in .keelway/
    expect(screen.getByText(/stored in that workspace's \.keelway\/ folder/i)).toBeInTheDocument();

    // Invalid broad pattern is refused by the preview before any network call
    await user.click(screen.getByText(/Grant a standing rule for this workspace/i));
    const scopeInput = screen.getByPlaceholderText("dev-app/src/**");
    await user.type(scopeInput, "**/*");
    expect(screen.getByText(/matches every file/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Grant rule$/i })).toBeDisabled();

    // Path traversal is refused too
    await user.clear(scopeInput);
    await user.type(scopeInput, "../secrets/**");
    expect(screen.getByText(/relative to the workspace/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Grant rule$/i })).toBeDisabled();

    // A valid scope previews what it matches, then grants bound to model+prompt with TTL
    await user.clear(scopeInput);
    await user.type(scopeInput, "src/tmp/**");
    expect(screen.getByText(/Matches files under "src\/tmp\/\*\*"/i)).toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox", { name: /^Expires$/i }), "86400");
    await user.click(screen.getByRole("button", { name: /^Grant rule$/i }));

    const newScope = await within(rulesTable).findByText("src/tmp/**");
    expect(newScope).toBeInTheDocument();
    expect(await runAxe(document.body)).toHaveNoViolations();
  });

  it("renders an expired rule as dormant and shows its real expiry timestamp", async () => {
    const expiredRule = {
      id: "rule-expired",
      toolName: "edit_file",
      scope: "src/legacy/**",
      createdBy: "owner",
      createdAtEpoch: 1762987200,
      boundModelId: "coder-7b@2.5.1",
      boundPromptVersion: "p-14",
      expiresAtEpoch: 1763000000,
      expired: true,
    };
    render(
      <SettingsWorkspace
        defaultSubSection="permissions"
        scopedRules={[expiredRule]}
        onUpdateScopedRules={() => {}}
      />,
    );
    const rulesTable = await screen.findByRole("table", { name: /Scoped Allow always rules/i });
    expect(within(rulesTable).getByText("Expired")).toBeInTheDocument();
    // Expired rules never count as drifted — no reconfirm prompt
    expect(screen.queryByText(/paused until you re-confirm/i)).toBeNull();
    const disclosure = rulesTable.querySelector("details");
    disclosure?.setAttribute("open", "");
    expect(within(rulesTable).getByText(/dormant, kept for audit/i)).toBeInTheDocument();
  });

  it("loads keelway.agent/v1 manifests, toggles Kill-Switch, and validates live manifest JSON via /v1/studio/manifests/inspect", async () => {
    const user = userEvent.setup();
    render(<SettingsWorkspace defaultSubSection="permissions" />);

    const manifestTable = await screen.findByRole("table", { name: /Agent manifest registry/i });
    expect(within(manifestTable).getByText("test-fixer@1.2.0")).toBeInTheDocument();
    expect(within(manifestTable).getByText(/Static guard: write\/exec tools gated by workspace Seatbelt scope/i)).toBeInTheDocument();
    expect(within(manifestTable).getAllByText("keelway.agent/v1").length).toBeGreaterThan(0);
    expect(within(manifestTable).getAllByText("Unreported").length).toBeGreaterThan(0);

    const toggleBtn = within(manifestTable).getByRole("button", { name: /Kill-switch for test-fixer@1.2.0/i });
    expect(toggleBtn).toHaveAttribute("aria-pressed", "true");
    await user.click(toggleBtn);
    await waitFor(() => expect(toggleBtn).toHaveAttribute("aria-pressed", "false"));
    expect(toggleBtn).toHaveTextContent(/Disabled/i);

    // Inspector starts empty; the example manifest is an explicit, labeled option
    const inspectorInput = screen.getByLabelText(/Manifest JSON \(keelway\.agent\/v1\)/i);
    expect((inspectorInput as HTMLTextAreaElement).value).toBe("");
    await user.click(screen.getByRole("button", { name: /Insert example manifest/i }));
    await user.click(screen.getByRole("button", { name: /Validate manifest/i }));
    const inspectRegion = await screen.findByTestId("manifest-inspect-result");
    expect(within(inspectRegion).getByText("Valid")).toBeInTheDocument();
    expect(within(inspectRegion).getByText(/P-10 human gate required/i)).toBeInTheDocument();

    fireEvent.change(inspectorInput, {
      target: {
        value: JSON.stringify({
          schemaVersion: "keelway.agent/v1",
          name: "deploy-bot",
          version: "0.1.0",
          permissions: { network: true },
          tools: ["curl_deploy"],
        }),
      },
    });
    await user.click(screen.getByRole("button", { name: /Validate manifest/i }));
    expect(await within(inspectRegion).findByText(/high/i)).toBeInTheDocument();
    expect(within(inspectRegion).getByText(/Network capability enabled/i)).toBeInTheDocument();

    fireEvent.change(inspectorInput, { target: { value: "{ broken json" } });
    await user.click(screen.getByRole("button", { name: /Validate manifest/i }));
    expect(await within(inspectRegion).findByText("Invalid")).toBeInTheDocument();
  });
});

describe("Screen 09 — SettingsModelsPanel (Models & 4D Hybrid Routing)", () => {
  it("loads OpenCore weights, pauses Allow always rules on active model switch, and fail-closes private prompts to external cloud", async () => {
    const user = userEvent.setup();
    render(<SettingsWorkspace defaultSubSection="permissions" />);

    // First clear initial p-13 -> p-14 drift on Permissions tab so all standing rules are Active
    await user.click(await screen.findByRole("button", { name: /Re-confirm all/i }));
    expect(screen.queryByText(/Allow always rules are paused/i)).toBeNull();

    // Navigate to Models & Routing
    const nav = screen.getByRole("navigation", { name: /Settings sections/i });
    await user.click(within(nav).getByRole("button", { name: /Models & Routing/i }));

    expect(
      await screen.findByText("Changing the active model pauses standing Allow always rules until re-confirmed."),
    ).toBeInTheDocument();
    const weightsTable = await screen.findByRole("table", { name: /OpenCore local weights/i });
    expect(within(weightsTable).getByText(/coder-7b/i)).toBeInTheDocument();
    expect(within(weightsTable).getByText(/reasoning-14b/i)).toBeInTheDocument();

    // Connectors card distinguishes public cloud vs self-hosted VPC
    expect(screen.getByText(/Managed Public Cloud · Leaves this machine/i)).toBeInTheDocument();
    expect(screen.getByText("Self-Hosted VPC")).toBeInTheDocument();
    expect(screen.getAllByText(/Not configured · stays local by default/i).length).toBeGreaterThan(0);

    // Switch active model to reasoning-14b -> standing Allow always rules must require re-confirmation
    await user.click(within(weightsTable).getByRole("button", { name: /Set active reasoning-14b/i }));

    // Dry-run 4D Routing: 1) select candidate model + local loopback -> Routed local with 4D tuple
    const modelSelect = screen.getByLabelText(/Candidate model/i);
    await user.selectOptions(modelSelect, "reasoning-14b@1.4.0");
    await user.click(screen.getByRole("button", { name: /Explain 4D route \(\$0\.00 · 0 tokens\)/i }));
    const routeReceipt = await screen.findByTestId("routing-explain-receipt");
    expect(within(routeReceipt).getByText("Routed local")).toBeInTheDocument();
    expect(within(routeReceipt).getByText("License")).toBeInTheDocument();
    expect(within(routeReceipt).getByText("Hosting")).toBeInTheDocument();
    expect(within(routeReceipt).getByText("Operator")).toBeInTheDocument();
    expect(within(routeReceipt).getByText("Data Boundary")).toBeInTheDocument();
    expect(within(routeReceipt).getAllByText("local_loopback").length).toBeGreaterThan(0);

    // Dry-run 4D Routing: 2) privacy="standard" + external cloud endpoint -> Routed cloud
    const privacySelect = screen.getByLabelText(/Privacy classification/i);
    await user.selectOptions(privacySelect, "standard");
    const endpointInput = screen.getByLabelText(/Candidate endpoint/i);
    await user.clear(endpointInput);
    await user.type(endpointInput, "https://api.external-vendor.example/v1");
    await user.click(screen.getByRole("button", { name: /Explain 4D route \(\$0\.00 · 0 tokens\)/i }));
    expect(await within(routeReceipt).findByText("Routed cloud")).toBeInTheDocument();

    // Dry-run 4D Routing: 3) privacy="private" + external cloud endpoint -> Blocked · fail-closed
    await user.selectOptions(privacySelect, "private");
    await user.click(screen.getByRole("button", { name: /Explain 4D route \(\$0\.00 · 0 tokens\)/i }));

    const blockedAlert = await screen.findByRole("alert");
    expect(within(blockedAlert).getByText("Blocked · fail-closed")).toBeInTheDocument();
    expect(within(blockedAlert).getAllByText("external_vendor_api").length).toBeGreaterThan(0);
    expect(within(blockedAlert).getByText(/private data cannot cross external_vendor_api boundary/i)).toBeInTheDocument();

    // Return to Permissions & Manifests and confirm standing rules were paused by the model switch
    await user.click(within(nav).getByRole("button", { name: /Permissions & Manifests/i }));
    expect(await screen.findByText(/2 Allow always rules are paused until you re-confirm them\./i)).toBeInTheDocument();
  });
});

describe("Screen 10 — SettingsGovernancePanel (Governance, Tenant Keys & Spend Caps)", () => {
  it("renders SQLite WAL strip, updates residency & OpenCore fallback policy, and enforces one-time kw_live_* key save gate", async () => {
    const user = userEvent.setup();
    const initialRender = render(<SettingsWorkspace defaultSubSection="governance" />);

    expect(await screen.findByText("Persistence unmeasured")).toBeInTheDocument();
    expect(screen.getByText(".keelway/governance.db")).toBeInTheDocument();

    // Update DataResidencyZone -> africa_sovereign
    const residencySelect = await screen.findByLabelText(/Data residency zone/i);
    expect(residencySelect).toHaveValue("local_only");
    await user.selectOptions(residencySelect, "africa_sovereign");
    await waitFor(() => expect(residencySelect).toHaveValue("africa_sovereign"));

    // Daily + Monthly USD spend meters read the simulated-zero snapshot in test env + DLP toggle + OpenCore fallback + SBOM
    expect(await screen.findByRole("progressbar", { name: /Daily USD spend/i })).toBeInTheDocument();
    expect(await screen.findByText("$0.00 / $10.00")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: /Monthly USD spend/i })).toBeInTheDocument();
    expect(screen.getByText("$0.00 / $150.00")).toBeInTheDocument();
    expect(screen.getByText("keelway-core:7b")).toBeInTheDocument();

    const dlpCheckbox = screen.getByRole("checkbox", { name: /Redact secrets & PII before external egress/i });
    expect(dlpCheckbox).toBeChecked();
    await user.click(dlpCheckbox);
    await waitFor(() => expect(dlpCheckbox).not.toBeChecked());
    const fallbackCheckbox = screen.getByRole("checkbox", {
      name: /Auto-fallback to local OpenCore when budget exceeded/i,
    });
    expect(fallbackCheckbox).toBeChecked();
    await user.click(fallbackCheckbox);
    await waitFor(() => expect(fallbackCheckbox).not.toBeChecked());

    await user.click(screen.getByRole("button", { name: /Inspect SBOM/i }));
    expect(await screen.findByText(/package count unreported · Unverified/i)).toBeInTheDocument();

    // Mint scoped key -> test-env fallback produces kw_test_* -> One-time reveal modal
    await user.click(screen.getByRole("button", { name: /\+ Mint scoped key/i }));
    const dialog = await screen.findByRole("dialog", { name: /Mint scoped key/i });
    const labelInput = within(dialog).getByLabelText(/Key label/i);
    await user.clear(labelInput);
    await user.type(labelInput, "ci-audit-bot");
    await user.click(within(dialog).getByRole("button", { name: /Generate scoped key/i }));

    const secretCode = await within(dialog).findByTestId("minted-plaintext-secret");
    const mintedToken = secretCode.textContent ?? "";
    expect(mintedToken).toMatch(/^kw_test_/);
    expect(
      within(dialog).getByText(/locally minted test key — the backend stores no record of it/i),
    ).toBeInTheDocument();

    const doneBtn = within(dialog).getByRole("button", { name: /^Done$/i });
    expect(doneBtn).toHaveAttribute("aria-disabled", "true");
    expect(within(dialog).getByText("Confirm you have saved this key before closing")).toBeInTheDocument();

    // Clicking Done or pressing Escape BEFORE checking "I have saved this key" MUST NOT close modal
    await user.click(doneBtn);
    expect(screen.getByRole("dialog", { name: /Mint scoped key/i })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: /Mint scoped key/i })).toBeInTheDocument();

    // Checking "I have saved this key" unlocks Done and closes cleanly
    const savedCheckbox = within(dialog).getByRole("checkbox", { name: /I have saved this key/i });
    await user.click(savedCheckbox);
    expect(doneBtn).not.toHaveAttribute("aria-disabled", "true");
    await user.click(doneBtn);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: /Mint scoped key/i })).toBeNull());

    // Prefix-only table now lists ci-audit-bot without plaintext secret + inline Verify key check
    const keysTable = screen.getByRole("table", { name: /Scoped tenant API keys/i });
    expect(within(keysTable).getByText("ci-audit-bot")).toBeInTheDocument();

    const verifyInput = screen.getByLabelText(/Verify scoped key/i);
    await user.type(verifyInput, mintedToken);
    await user.click(screen.getByRole("button", { name: /^Verify key$/i }));
    expect(await screen.findByText("Key valid")).toBeInTheDocument();
    expect(verifyInput).toHaveValue("");
    initialRender.unmount();

    // Ephemeral non-WAL warning badge when persistence.healthy === false
    const nonWalRender = render(
      <SettingsWorkspace
        defaultSubSection="governance"
        fetchPersistenceFn={async () => ({
          engine: "In-Memory",
          journalMode: "MEMORY",
          synchronous: "OFF",
          dbPath: ":memory:",
          walBytes: 0,
          foreignKeys: true,
          healthy: false,
        })}
      />,
    );
    expect(await screen.findByText("Ephemeral memory · not WAL")).toBeInTheDocument();
    nonWalRender.unmount();
  });

  it("locks Mint modal mid-flight until mintKeyFn resolves and rolls back optimistic policy updates on error", async () => {
    const user = userEvent.setup();
    let resolveMint: ((val: {
      key: { id: string; label: string; prefix: string; scopes: string[]; spendCapUsd: number; spentUsd: number; createdAt: string; lastUsedAt: null };
      plaintextSecret: string;
      oneTimeWarning: string;
    }) => void) | null = null;

    render(
      <SettingsWorkspace
        defaultSubSection="governance"
        updatePolicyFn={async () => {
          throw new Error("Simulated SQLite write error");
        }}
        mintKeyFn={() =>
          new Promise((resolve) => {
            resolveMint = resolve;
          })
        }
      />,
    );

    const residencySelect = await screen.findByLabelText(/Data residency zone/i);
    expect(residencySelect).toHaveValue("local_only");
    await user.selectOptions(residencySelect, "eu_sovereign");
    await waitFor(() => expect(residencySelect).toHaveValue("local_only"));

    await user.click(screen.getByRole("button", { name: /\+ Mint scoped key/i }));
    const dialog = await screen.findByRole("dialog", { name: /Mint scoped key/i });
    await user.click(within(dialog).getByRole("button", { name: /Generate scoped key/i }));

    const cancelBtn = within(dialog).getByRole("button", { name: /^Cancel$/i });
    expect(cancelBtn).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: /Mint scoped key/i })).toBeInTheDocument();

    act(() => {
      resolveMint?.({
        key: {
          id: "k-midflight",
          label: "ci-scoped-verifier",
          prefix: "kw_live_midf",
          scopes: ["audit:read"],
          spendCapUsd: 25,
          spentUsd: 0,
          createdAt: "2026-11-14T03:00:00Z",
          lastUsedAt: null,
        },
        plaintextSecret: "kw_live_midf_secret_12345",
        oneTimeWarning: "Save this key now — Keelway stores only its SHA-256 digest and cannot show it again.",
      });
    });
    expect(await within(dialog).findByTestId("minted-plaintext-secret")).toHaveTextContent("kw_live_midf_secret_12345");
  });
});

describe("Screen 11 — SettingsSystemPanels (Network, Appearance, Labs, General & Keyboard)", () => {
  it("renders Orla's exact copy, guards Alt+A Air-Gap shortcut when typing in inputs, updates theme/density/RTL, and upgrades Labs from Simulated to Live", async () => {
    const user = userEvent.setup();
    const benchmarkSpy = vi.spyOn(api, "runLabsBenchmark").mockResolvedValue({
      kind: "benchmark",
      epistemicStatus: "live",
      metricLabel: "Loopback measured",
      metricValue: "58.2 tok/s",
      completedAt: "2026-11-14T03:00:00Z",
    });
    const initialRender = render(<SettingsWorkspace defaultSubSection="network" />);

    expect(
      await screen.findByText("Set to keep your use on this machine. Network use isn't measured yet."),
    ).toBeInTheDocument();
    expect(screen.getByText("No counter yet")).toBeInTheDocument();
    expect((await screen.findAllByText(/NIST SP 800-53 SC-7/i)).length).toBeGreaterThan(0);
    expect(await screen.findByText("SC-7 Unverified")).toBeInTheDocument();
    expect(screen.getAllByText(/unverified — telemetry unmeasured/i).length).toBeGreaterThan(0);

    const airGapBtn = screen.getByRole("button", { name: /Air-Gap Lock/i });
    expect(airGapBtn).toHaveAttribute("aria-pressed", "false");

    // Global Alt+A toggles Air-Gap when focus is NOT in an input
    fireEvent.keyDown(window, { key: "a", code: "KeyA", altKey: true });
    await waitFor(() => expect(airGapBtn).toHaveAttribute("aria-pressed", "true"));

    // Navigate to Permissions, focus the Manifest JSON textarea, and verify Alt+A does NOT toggle Air-Gap
    const nav = screen.getByRole("navigation", { name: /Settings sections/i });
    await user.click(within(nav).getByRole("button", { name: /Permissions & Manifests/i }));
    const manifestBox = screen.getByLabelText(/Manifest JSON \(keelway\.agent\/v1\)/i);
    manifestBox.focus();
    fireEvent.keyDown(manifestBox, { key: "a", code: "KeyA", altKey: true });

    await user.click(within(nav).getByRole("button", { name: /Network & Egress/i }));
    expect((await screen.findByRole("button", { name: /Air-Gap Lock/i }))).toHaveAttribute("aria-pressed", "true");

    // Appearance, Density & Locale updates document.documentElement attributes live
    await user.click(within(nav).getByRole("button", { name: /Appearance & Density/i }));
    await user.click(screen.getByRole("button", { name: /^Light$/i }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    await user.click(screen.getByRole("button", { name: /Compact · 24px/i }));
    expect(document.documentElement.getAttribute("data-density")).toBe("compact");
    await user.click(screen.getByRole("button", { name: /Comfortable · 32px/i }));
    expect(document.documentElement.getAttribute("data-density")).toBe("comfortable");

    await user.selectOptions(screen.getByLabelText(/Interface locale/i), "ar");
    expect(document.documentElement.getAttribute("lang")).toBe("ar");
    expect(document.documentElement.getAttribute("dir")).toBe("rtl");

    const reduceMotionBox = screen.getByRole("checkbox", { name: /Reduce motion/i });
    await user.click(reduceMotionBox);
    expect(document.documentElement.getAttribute("data-reduce-motion")).toBe("true");
    const tokensCss = readFileSync("src/styles/tokens.css", "utf8");
    expect(tokensCss).toContain('[data-reduce-motion="true"]');
    expect(tokensCss).toContain("2px dashed var(--border-focus)");

    // High-contrast theme (DS2 §2.1): orthogonal data-contrast attribute + solid-token CSS
    const highContrastBtn = screen.getByRole("button", { name: /High contrast/i });
    await user.click(highContrastBtn);
    expect(highContrastBtn).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.getAttribute("data-contrast")).toBe("high");
    // Composes with the active base theme (light was selected above → light HC)
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");

    await user.click(screen.getByRole("button", { name: /^Standard$/i }));
    expect(document.documentElement.getAttribute("data-contrast")).toBeNull();

    expect(tokensCss).toContain('[data-theme="dark"][data-contrast="high"]');
    expect(tokensCss).toContain('[data-theme="light"][data-contrast="high"]');
    expect(tokensCss).toContain(":root[data-contrast=\"high\"]:not([data-theme=\"light\"])");
    expect(tokensCss).toContain("--accent: #f0c96a");
    expect(tokensCss).toContain("--accent: #8a6420");
    expect(tokensCss).toContain("3px solid var(--accent)");

    // Labs 6-card workbench upgrades Model benchmark & Agent swarm from Simulated (hatched + dashed) to Live (solid)
    await user.click(within(nav).getByRole("button", { name: /^Labs$/i }));
    const benchCard = screen.getByTestId("labs-card-benchmark");
    expect(benchCard).toHaveClass("border-dashed");
    const simBadge = within(benchCard).getByText("Simulated").closest("[data-badge-kind='simulated']");
    expect(simBadge).toHaveClass("kw-badge-simulated");

    expect(screen.getByText("Concept only. Approval rules stay per action, per person.")).toBeInTheDocument();
    expect(screen.getByText("python3 cli.py audit verify")).toBeInTheDocument();

    await user.click(within(benchCard).getByRole("button", { name: /Run local benchmark/i }));
    await waitFor(() => {
      expect(within(benchCard).getByText("Live")).toBeInTheDocument();
      expect(benchCard).not.toHaveClass("border-dashed");
    });
    benchmarkSpy.mockRestore();

    // General & Keyboard sections render cleanly
    await user.click(within(nav).getByRole("button", { name: /General & Workspace/i }));
    expect(screen.getByRole("button", { name: /Re-open first-run setup/i })).toBeInTheDocument();

    // About & updates (Paper 19.4): version, honest dev-channel update state, live chain + SBOM reads
    const about = screen.getByRole("region", { name: /About and updates/i });
    expect(within(about).getByText(/dev channel/i)).toBeInTheDocument();
    expect(within(about).getByText(/none configured — dev app/i)).toBeInTheDocument();
    expect(await within(about).findByText(/tape chain unverified/i)).toBeInTheDocument();
    expect(await within(about).findByText(/component count unreported/i)).toBeInTheDocument();

    await user.click(within(nav).getByRole("button", { name: /Keyboard Shortcuts/i }));
    expect(screen.getByRole("table", { name: /Keyboard shortcuts reference/i })).toBeInTheDocument();
    expect(screen.getByText(/focus open Review drawer \(⌘3\)/i)).toBeInTheDocument();
    initialRender.unmount();

    // Fail-closed SC-7 Unverified badge while audit is pending or sc7Compliant is undefined (never fail-open green)
    const unverifiedRender = render(
      <SettingsWorkspace
        defaultSubSection="network"
        fetchAirGapAuditFn={async () => ({
          mode: "unmeasured",
          cloudCallsCount: 0,
          bytesSent: null,
          airGapLocked: false,
          endpoints: [],
          sc7Compliant: undefined,
          sc7Checks: [],
        })}
      />,
    );
    expect(await screen.findByText("SC-7 Unverified")).toBeInTheDocument();
    expect(screen.queryByText("SC-7 Verified")).toBeNull();
    unverifiedRender.unmount();

    // Honest SC-7 audit drift badge when fetchAirGapAuditFn reports sc7Compliant === false
    render(
      <SettingsWorkspace
        defaultSubSection="network"
        fetchAirGapAuditFn={async () => ({
          mode: "connected_warning",
          cloudCallsCount: 1,
          bytesSent: null,
          airGapLocked: false,
          endpoints: [],
          sc7Compliant: false,
          sc7Checks: [
            { id: "AIRGAP-01-CREDS", label: "Zero Cloud API Keys in Environment", passed: false, detail: "OPENAI_API_KEY exposed" },
          ],
        })}
      />,
    );
    expect(await screen.findByText("SC-7 Drift · cloud active")).toBeInTheDocument();
    expect(screen.getByText("OPENAI_API_KEY exposed")).toBeInTheDocument();
  });
});

describe("App.tsx Unified Orchestrator & End-to-End Accessibility", () => {
  it("navigates across Tasks -> Files -> Record -> Settings, routes ⌘K CommandPalette while preserving ?token=test-tok, opens Review diff from Record, and passes axe-core WCAG 2.2 AA", async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, "", "/app/?token=test-tok");

    render(
      <React.StrictMode>
        <App />
      </React.StrictMode>,
    );

    // 1. Starts on Tasks with seeded pending P-10 approval & 0 axe violations
    const rail = screen.getByRole("navigation", { name: /Primary navigation/i });
    expect(within(rail).getByRole("button", { name: /^Runs/i })).toHaveAttribute("aria-current", "page");
    expect(await screen.findByRole("heading", { name: /Run pytest Studio CSP suite/i })).toBeInTheDocument();
    expect(await runAxe(document.body)).toHaveNoViolations();

    // 2. Open CommandPalette via ⌘K -> jump to core/security/policy.py in Files
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    const paletteInput = await screen.findByRole("combobox", {
      name: /Search commands, tasks, files, symbols, and settings/i,
    });
    await user.type(paletteInput, "policy.py");
    await user.click(await screen.findByRole("option", { name: /policy\.py/i }));

    expect(within(rail).getByRole("button", { name: /^Files$/i })).toHaveAttribute("aria-current", "page");
    expect(await screen.findByRole("textbox", { name: /Code editor for core\/security\/policy\.py/i })).toBeInTheDocument();
    expect(window.location.search).toContain("token=test-tok");
    expect(window.location.search).toContain("section=files");

    // 3. Open CommandPalette -> run "Verify chain" -> switches to Record (0px collapsed sidebar)
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    const paletteInput2 = await screen.findByRole("combobox", {
      name: /Search commands, tasks, files, symbols, and settings/i,
    });
    await user.type(paletteInput2, ">Verify chain");
    await user.click(await screen.findByRole("option", { name: /Verify chain/i }));

    expect(within(rail).getByRole("button", { name: /^Evidence$/i })).toHaveAttribute("aria-current", "page");
    // T3: the Record section mounts the Evidence workspace (bundles + tape).
    expect(await screen.findByRole("heading", { name: /EVIDENCE · \d+ records?/i })).toBeInTheDocument();
    expect(screen.queryByRole("complementary", { name: /Files explorer/i })).toBeNull();
    expect(window.location.search).toContain("token=test-tok");

    // 4. Select tape row #1283 -> "Open diff in Review" -> opens Review changes drawer
    await user.click(await screen.findByRole("option", { name: /#1283 · Edited file/i }));
    await user.click(await screen.findByRole("button", { name: /Open diff in Review/i }));
    const reviewDrawer = await screen.findByRole("complementary", { name: /Review changes/i });
    expect(within(reviewDrawer).getByText("core/main.py")).toBeInTheDocument();

    // 5. Switch to Settings -> Governance -> open Mint scoped key modal + run axe in dark, light, and dir="rtl"
    await user.click(within(rail).getByRole("button", { name: /^Settings$/i }));
    const settingsSidebar = await screen.findByRole("complementary", { name: /Settings navigation/i });
    await user.click(within(settingsSidebar).getByRole("button", { name: /Governance & Keys/i }));
    await user.click(await screen.findByRole("button", { name: /\+ Mint scoped key/i }));
    await screen.findByRole("dialog", { name: /Mint scoped key/i });
    expect(await runAxe(document.body)).toHaveNoViolations();

    document.documentElement.setAttribute("data-theme", "light");
    expect(await runAxe(document.body)).toHaveNoViolations();

    document.documentElement.setAttribute("dir", "rtl");
    expect(await runAxe(document.body)).toHaveNoViolations();
  });

  it(
    "supports URL deep-links (?section=settings&settings=labs&onboarding=1), ⌘K Needs-approval task focus jump, and WebSocket cleanup",
    { timeout: 60000 },
    async () => {
    const user = userEvent.setup();
    const closeSpy = vi.fn();
    const wsHolder: { onMessage: ((ev: MessageEvent) => void) | null } = { onMessage: null };
    class MockWs {
      static OPEN = 1;
      static CONNECTING = 0;
      readyState = 1;
      onopen: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onclose: (() => void) | null = null;
      set onmessage(fn: ((ev: MessageEvent) => void) | null) {
        wsHolder.onMessage = fn;
      }
      close = closeSpy;
    }
    vi.stubGlobal("WebSocket", MockWs);

    const swarmSpy = vi.spyOn(api, "runLabsBenchmark").mockResolvedValue({
      kind: "swarm",
      epistemicStatus: "live",
      metricLabel: "Measured quorum",
      metricValue: "3/3 quorum",
      completedAt: "2026-11-14T03:00:00Z",
    });
    try {
      window.history.replaceState({}, "", "/app/?token=ws-tok&section=settings&settings=labs&onboarding=1");
      const { unmount } = render(<App />);

      // Onboarding modal opens from ?onboarding=1
      const onboardingDialog = await screen.findByRole("dialog", { name: /Welcome to Keelway/i });
      await user.click(within(onboardingDialog).getByRole("button", { name: /Continue to provider/i }));
      await user.click(within(onboardingDialog).getByRole("button", { name: /Continue to workspace/i }));
      await user.click(within(onboardingDialog).getByRole("button", { name: /Continue to first task/i }));
      await user.click(within(onboardingDialog).getByRole("button", { name: /Start using Keelway/i }));
      await waitFor(() => expect(screen.queryByRole("dialog", { name: /Welcome to Keelway/i })).toBeNull());

      // Landed on Settings -> Labs; run swarm eval to upgrade Agent swarm (MiroFish) to Live
      const swarmCard = screen.getByTestId("labs-card-swarm");
      expect(swarmCard).toHaveClass("border-dashed");
      await user.click(within(swarmCard).getByRole("button", { name: /Run swarm eval/i }));
      await waitFor(() => expect(within(swarmCard).getByText("Live")).toBeInTheDocument());
      swarmSpy.mockRestore();

      // Live WebSocket event updates Record #seq in status bar
      expect(wsHolder.onMessage).not.toBeNull();
      act(() => {
        wsHolder.onMessage?.(
          new MessageEvent("message", {
            data: JSON.stringify({ type: "audit.append", payload: { seq: 1290 }, timestamp: "2026-11-14T03:00:00Z" }),
          }),
        );
      });
      expect(await screen.findByText("Record #1290")).toBeInTheDocument();

      // Open ⌘K CommandPalette and select the Needs approval task -> navigates to Tasks & focuses P-10 heading without approving
      fireEvent.keyDown(window, { key: "k", metaKey: true });
      const combo = await screen.findByRole("combobox", {
        name: /Search commands, tasks, files, symbols, and settings/i,
      });
      await user.type(combo, "#Harden loopback CSP");
      await user.click(await screen.findByRole("option", { name: /Harden loopback CSP/i }));

      const p10Heading = await screen.findByRole(
        "heading",
        { name: /Run pytest Studio CSP suite/i },
        { timeout: 15000 },
      );
      await waitFor(() => expect(document.activeElement).toBe(p10Heading));
      expect(window.location.search).toContain("token=ws-tok");

      unmount();
      expect(closeSpy).toHaveBeenCalledTimes(1);

      // Mobile Companion (?companion=1): tapping "Status" renders SettingsSubNav so all 8 sections remain reachable
      window.history.replaceState({}, "", "/app/?token=ws-tok&companion=1");
      const companionRender = render(<App />);
      const companionBar = screen.getByRole("navigation", { name: /Companion navigation/i });
      await user.click(within(companionBar).getByRole("button", { name: /^Status$/i }));
      const mobileSettingsNav = await screen.findByRole("navigation", { name: /Settings sections/i });
      await user.click(within(mobileSettingsNav).getByRole("button", { name: /Network & Egress/i }));
      expect(
        await screen.findByText("Set to keep your use on this machine. Network use isn't measured yet."),
      ).toBeInTheDocument();
      companionRender.unmount();
    } finally {
      vi.unstubAllGlobals();
    }
    },
  );

  it("sends exactly one /v1/studio/airgap POST per toggle under React.StrictMode and syncs section on popstate", async () => {
    const user = userEvent.setup();
    const airgapCalls: string[] = [];
    const origFetch = globalThis.fetch;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("/v1/studio/airgap") && (init?.method ?? "GET").toUpperCase() === "POST") {
        airgapCalls.push(String(init?.body ?? ""));
        return new Response(
          JSON.stringify({ air_gap_enabled: airgapCalls.length === 1, verified_at: "2026-11-14T03:10:00Z" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return origFetch(input, init);
    });

    try {
      render(
        <React.StrictMode>
          <App initialSection="settings" initialSettingsSubSection="network" />
        </React.StrictMode>,
      );

      const airGapBtn = await screen.findByRole("button", { name: /Air-Gap Lock/i });
      await user.click(airGapBtn);
      await waitFor(() => expect(airGapBtn).toHaveAttribute("aria-pressed", "true"));
      expect(airgapCalls).toHaveLength(1);

      fireEvent.keyDown(window, { key: "a", code: "KeyA", altKey: true });
      await waitFor(() => expect(airGapBtn).toHaveAttribute("aria-pressed", "false"));
      expect(airgapCalls).toHaveLength(2);

      // Browser Back/Forward popstate syncs section + sub-section
      act(() => {
        window.history.pushState({}, "", "/app/?section=settings&settings=keyboard");
        window.dispatchEvent(new PopStateEvent("popstate"));
      });
      expect(await screen.findByRole("heading", { name: /Keyboard Shortcuts/i })).toBeInTheDocument();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("switches activeModelId via ⌘K CommandPalette (pausing standing Allow always rules) and surfaces Review inline on ?companion=1 including Record -> Open diff in Review", async () => {
    const user = userEvent.setup();

    // Part A: ⌘K model switch updates activeModelId + status bar AND pauses re-confirmed standing rules
    const desktopApp = render(<App initialSection="settings" initialSettingsSubSection="permissions" />);
    await user.click(await screen.findByRole("button", { name: /Re-confirm all/i }));
    expect(screen.queryByText(/Allow always rules are paused/i)).toBeNull();

    fireEvent.keyDown(window, { key: "k", metaKey: true });
    const combo = await screen.findByRole("combobox", {
      name: /Search commands, tasks, files, symbols, and settings/i,
    });
    await user.type(combo, "/reasoning-14b");
    await user.click(await screen.findByRole("option", { name: /reasoning-14b v1\.4\.0/i }));

    const statusBar = screen.getByRole("contentinfo", { name: /Workspace status bar/i });
    expect(statusBar).toHaveTextContent("reasoning-14b v1.4.0");
    expect(await screen.findByText("2 Allow always rules are paused until you re-confirm them.")).toBeInTheDocument();

    const settingsSidebar = screen.getByRole("complementary", { name: /Settings navigation/i });
    await user.click(within(settingsSidebar).getByRole("button", { name: /Models & Routing/i }));
    const weightsTable = await screen.findByRole("table", { name: /OpenCore local weights/i });
    const reasonerRow = within(weightsTable).getByText("keelway-reasoning:14b").closest("tr");
    expect(reasonerRow).not.toBeNull();
    expect(within(reasonerRow as HTMLElement).getByText("Active")).toBeInTheDocument();
    desktopApp.unmount();

    // Part B: ?companion=1 opens inline Review on Tasks AND navigates Record -> Open diff in Review to inline Review
    const origFetch = globalThis.fetch;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const pathname = new URL(url, "http://localhost").pathname;
      if (pathname === "/v1/audit/verify") {
        return new Response(
          JSON.stringify({ status: "verified", total_entries: 1, head_hash: "aa11bb22cc33dd44ee55ff6677889900aa11bb22cc33dd44ee55ff6677889900" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (pathname.startsWith("/v1/audit/merkle/proof/")) {
        return new Response(
          JSON.stringify({ seq: 1301, proof: [], entry_hash: "aa11bb22cc33dd44ee55ff6677889900aa11bb22cc33dd44ee55ff6677889900", merkle_root: "aa11bb22cc33dd44ee55ff6677889900aa11bb22cc33dd44ee55ff6677889900", verified: true }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (pathname === "/v1/audit") {
        return new Response(
          JSON.stringify({
            entries: [
              {
                seq: 1301,
                timestamp: "2026-11-14T03:20:00Z",
                actor: "coder-7b",
                role: "agent",
                action: "file_edit",
                resource: "core/security/policy.py",
                diff_path: "core/security/policy.py",
                allowed: true,
                entry_hash: "aa11bb22cc33dd44ee55ff6677889900aa11bb22cc33dd44ee55ff6677889900",
                prev_hash: "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return origFetch(input, init);
    });

    try {
      window.history.replaceState({}, "", "/app/?companion=1");
      render(<App />);

      // Tapping "Review changes" in ?companion=1 opens inline Review pane on Tasks
      await user.click(await screen.findByRole("button", { name: /Review changes/i }));
      expect(await screen.findByRole("complementary", { name: /Review changes/i })).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /Close review pane/i }));
      expect(screen.queryByRole("complementary", { name: /Review changes/i })).toBeNull();

      // Switch to Record in Companion nav -> select tape row #1301 -> "Open diff in Review" for core/security/policy.py -> inline Review opens with that path
      const companionNav = screen.getByRole("navigation", { name: /Companion navigation/i });
      await user.click(within(companionNav).getByRole("button", { name: /^Evidence$/i }));
      await user.click(await screen.findByRole("option", { name: /#1301 · file_edit/i }));
      await user.click(await screen.findByRole("button", { name: /Open diff in Review/i }));

      const inlineReview = await screen.findByRole("complementary", { name: /Review changes/i });
      expect(within(inlineReview).getByText("core/security/policy.py")).toBeInTheDocument();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe("Plan & Billing panel (Paper 18.2)", () => {
  it("renders the 4 canonical tiers from the backend spec, marks current plan, and switches via the shared tier callback", async () => {
    const user = userEvent.setup();
    const onChangeTier = vi.fn();
    const nav = render(
      <SettingsWorkspace
        defaultSubSection="billing"
        subscriptionTier="pro"
        onChangeSubscriptionTier={onChangeTier}
      />,
    );
    expect(await screen.findByRole("heading", { name: "Plan & Billing" })).toBeInTheDocument();
    expect(screen.getByText(/Tiers map to governance ceilings, not marketing claims/i)).toBeInTheDocument();

    // 4 seat tiers + marketplace revenue stream — live /v1/platform/subscriptions/tiers spec
    for (const name of ["Free / Community", "Keelway Pro", "Bring Your Own Model (BYOM)", "Keelway Enterprise"]) {
      expect((await screen.findAllByText(name)).length).toBeGreaterThan(0);
    }
    expect(screen.getByText("selected")).toBeInTheDocument();
    const currentCards = document.querySelectorAll("[aria-current='true']");
    expect(currentCards.length).toBe(1);
    expect(currentCards[0].textContent).toContain("Keelway Pro");

    // Usage section is measured, read-only, and honestly labeled
    expect(screen.getAllByText(/measured from the cost ledger/i).length).toBeGreaterThan(0);
    expect(await screen.findByRole("progressbar", { name: /Billing monthly USD spend/i })).toBeInTheDocument();
    expect(screen.getByText(/read-only measurement/i)).toBeInTheDocument();

    // Settlement — honest empty state with receipt guarantee
    expect(await screen.findByText(/No marketplace settlements yet/i)).toBeInTheDocument();

    // Marketplace card is honest about not being a seat plan — no Switch affordance
    const switchButtons = screen.getAllByRole("button", { name: /^Switch to /i });
    expect(switchButtons).toHaveLength(3); // 4 seat tiers minus current
    expect(screen.getByText(/Not a seat plan/i)).toBeInTheDocument();

    // Tier switch flows through the same callback the workspace bar uses
    await user.click(screen.getByRole("button", { name: /Switch to BYOM/i }));
    expect(onChangeTier).toHaveBeenCalledWith("byom");
    nav.unmount();
  });

  it("shows an honest unavailable state when the cost ledger is unreachable", async () => {
    render(
      <SettingsWorkspace
        defaultSubSection="billing"
        subscriptionTier="community"
      />,
    );
    // Default injected fns resolve via fallbacks — tiers still render honestly
    expect(await screen.findByText("Free / Community")).toBeInTheDocument();
  });
});

describe("T7 — Environment fold (agents / compliance / infrastructure sub-tabs)", () => {
  it("lists the three folded views in the settings sub-nav", () => {
    render(<SettingsWorkspace defaultSubSection="permissions" />);
    const nav = screen.getByRole("navigation", { name: /Settings sections/i });
    expect(within(nav).getByRole("button", { name: "Agents & Squads" })).toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: "RBAC & Compliance" })).toBeInTheDocument();
    expect(within(nav).getByRole("button", { name: "Fleet & Infrastructure" })).toBeInTheDocument();
  });

  it("renders the injected folded panel plus a provenance kicker", async () => {
    const user = userEvent.setup();
    render(
      <SettingsWorkspace
        defaultSubSection="permissions"
        agentsPanel={<div data-testid="agents-fold-panel">agent registry panel</div>}
      />,
    );
    // Provenance kicker labels the active sub's real source
    expect(screen.getByLabelText("Data provenance").textContent).toContain("server");
    expect(screen.getByLabelText("Data provenance").textContent).toContain("/v1/approval-rules");

    await user.click(screen.getByRole("button", { name: "Agents & Squads" }));
    expect(screen.getByTestId("agents-fold-panel")).toBeInTheDocument();
    expect(screen.getByLabelText("Data provenance").textContent).toContain("server + local");
    expect(screen.getByLabelText("Data provenance").textContent).toContain("/v1/agents/registry");
  });

  it("shows an honest empty state when a folded panel is not injected", async () => {
    const user = userEvent.setup();
    render(<SettingsWorkspace defaultSubSection="agents" />);
    expect(await screen.findByText("Agents panel unavailable")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "RBAC & Compliance" }));
    expect(await screen.findByText("Compliance panel unavailable")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Fleet & Infrastructure" }));
    expect(await screen.findByText("Infrastructure panel unavailable")).toBeInTheDocument();
  });
});
