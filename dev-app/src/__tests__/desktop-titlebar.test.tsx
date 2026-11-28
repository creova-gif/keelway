import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DesktopTitleBar } from "@/components/shell/DesktopTitleBar";

function setChromeParam(os: string | null) {
  window.history.replaceState({}, "", os ? `?chrome=${os}` : "/");
}

describe("DesktopTitleBar — per-OS window chrome (page 11 T-E)", () => {
  it("renders nothing in the web app (no Tauri globals, no chrome param)", () => {
    setChromeParam(null);
    const { container } = render(<DesktopTitleBar />);
    expect(container.firstChild).toBeNull();
  });

  it("renders macOS chrome: drag region + title, no caption buttons (native traffic lights overlay)", () => {
    setChromeParam("macos");
    render(<DesktopTitleBar />);
    const chrome = screen.getByRole("banner", { name: "Desktop window chrome" });
    expect(chrome).toHaveAttribute("data-tauri-drag-region");
    expect(screen.getByText("Keelway")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Close window/i })).not.toBeInTheDocument();
    setChromeParam(null);
  });

  it("renders Windows chrome: title + minimize/maximize/close caption buttons", () => {
    setChromeParam("windows");
    render(<DesktopTitleBar />);
    expect(screen.getByRole("banner", { name: "Desktop window chrome" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Minimize window/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Maximize or restore window/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Close window/i })).toBeInTheDocument();
    setChromeParam(null);
  });

  it("wires caption buttons to window.__TAURI__.window controls when present", async () => {
    const minimize = vi.fn().mockResolvedValue(undefined);
    const toggleMaximize = vi.fn().mockResolvedValue(undefined);
    const close = vi.fn().mockResolvedValue(undefined);
    (globalThis as Record<string, unknown>).__TAURI__ = {
      window: { getCurrentWindow: () => ({ minimize, toggleMaximize, close }) },
    };
    setChromeParam("linux");
    const user = userEvent.setup();
    render(<DesktopTitleBar />);
    await user.click(screen.getByRole("button", { name: /Minimize window/i }));
    await user.click(screen.getByRole("button", { name: /Maximize or restore window/i }));
    await user.click(screen.getByRole("button", { name: /Close window/i }));
    expect(minimize).toHaveBeenCalledOnce();
    expect(toggleMaximize).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    delete (globalThis as Record<string, unknown>).__TAURI__;
    setChromeParam(null);
  });
});
