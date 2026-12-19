import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsUpdatesPanel } from "@/components/screens/settings/SettingsUpdatesPanel";
import "@/styles/tokens.css";

function setTauri(globals: unknown): void {
  (globalThis as { __TAURI__?: unknown }).__TAURI__ = globals;
}

function fakeUpdate(overrides: Record<string, unknown> = {}) {
  return {
    version: "0.2.0",
    date: "2026-12-01",
    body: "Bug fixes and a faster runtime probe.",
    rawJson: { signature: "dW50cnVzdGVkIHNpZ25hdHVyZQ==" },
    downloadAndInstall: vi.fn(async (onEvent?: (e: unknown) => void) => {
      onEvent?.({ event: "Started", data: { contentLength: 100 } });
      onEvent?.({ event: "Progress", data: { chunkLength: 100 } });
      onEvent?.({ event: "Finished" });
    }),
    close: vi.fn(async () => {}),
    ...overrides,
  };
}

beforeEach(() => {
  delete (globalThis as { __TAURI__?: unknown }).__TAURI__;
});

describe("SettingsUpdatesPanel — desktop update experience (25.23)", () => {
  it("reports honestly outside the desktop shell and disables the check", () => {
    render(<SettingsUpdatesPanel />);

    expect(screen.getByText(/browser session/i)).toBeInTheDocument();
    expect(screen.getByText(/running in a browser/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /check for updates/i })).toBeDisabled();
  });

  it("reports when the updater plugin is not registered", () => {
    setTauri({ app: { getVersion: vi.fn(async () => "0.1.0") } });
    render(<SettingsUpdatesPanel />);

    expect(screen.getByText(/updater plugin is not registered/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /check for updates/i })).toBeDisabled();
  });

  it("shows the installed version and up-to-date state after a clean check", async () => {
    const check = vi.fn(async () => null);
    setTauri({
      app: { getVersion: vi.fn(async () => "0.1.0") },
      updater: { check },
    });
    const user = userEvent.setup();
    render(<SettingsUpdatesPanel />);

    expect(await screen.findByText("installed v0.1.0")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /check for updates/i }));
    expect(await screen.findByText(/latest release/i)).toBeInTheDocument();
    expect(check).toHaveBeenCalledTimes(1);
  });

  it("opens the branded dialog with signature badge and installs on confirm", async () => {
    const update = fakeUpdate();
    setTauri({
      app: { getVersion: vi.fn(async () => "0.1.0") },
      updater: { check: vi.fn(async () => update) },
    });
    const user = userEvent.setup();
    render(<SettingsUpdatesPanel />);

    await user.click(screen.getByRole("button", { name: /check for updates/i }));

    const dialog = await screen.findByTestId("update-dialog");
    expect(within(dialog).getByText("Keelway 0.2.0")).toBeInTheDocument();
    expect(within(dialog).getByText("Signature verified")).toBeInTheDocument();
    expect(within(dialog).getByText(/faster runtime probe/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /install update/i }));
    expect(update.downloadAndInstall).toHaveBeenCalledTimes(1);
    expect(await within(dialog).findByText(/restart Keelway/i)).toBeInTheDocument();
  });

  it("surfaces check failures without claiming a result", async () => {
    setTauri({
      app: { getVersion: vi.fn(async () => "0.1.0") },
      updater: { check: vi.fn(async () => { throw new Error("network offline"); }) },
    });
    const user = userEvent.setup();
    render(<SettingsUpdatesPanel />);

    await user.click(screen.getByRole("button", { name: /check for updates/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/Update check failed.*network offline/i);
    expect(screen.queryByTestId("update-dialog")).not.toBeInTheDocument();
  });
});
