import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OnboardingModal } from "@/components/shell/OnboardingModal";
import type { DoctorCheckItem, OpenCoreWeightItem } from "@/lib/types";
import { runAxe } from "@/test/setup";
import "@/styles/tokens.css";

describe("OnboardingModal — 4-step first-launch flow (25.4)", () => {
  it("walks runtime verify → provider → workspace → first task and passes the full payload to onComplete", async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const openWorkspaceSpy = vi
      .fn()
      .mockRejectedValueOnce(new Error("Directory does not exist"))
      .mockResolvedValueOnce({
        ok: true,
        path: "/Users/dev/keelway-repo",
        branch: "feat/custom-branch",
        filesCount: 64,
      });

    const initialChecks: DoctorCheckItem[] = [
      {
        id: "sandbox-isolation",
        label: "OS Sandbox Isolation (Seatbelt / Bubblewrap)",
        status: "ok",
        detail: "Seatbelt profile active",
      },
      {
        id: "opencore-weights",
        label: "Local OpenCore Runtime (coder-7b v2.5.1)",
        status: "warning",
        detail: "Model cached on disk, warm-up pending",
        remediation: "Run `keelway opencore warmup` to preload weights into memory.",
      },
      {
        id: "audit-sqlite-wal",
        label: "Append-Only Audit Ledger (SQLite WAL)",
        status: "failed",
        detail: "Write lock held by stale PID",
        remediation: "Remove stale `.keelway/audit.db-shm` or restart local daemon.",
      },
    ];

    const rerunChecks: DoctorCheckItem[] = initialChecks.map((c) => ({
      ...c,
      status: "ok",
      detail: "Verified healthy",
      remediation: undefined,
    }));

    const fixtureWeights: OpenCoreWeightItem[] = [
      {
        id: "coder-7b",
        name: "coder-7b",
        version: "2.5.1",
        quantization: "Q4_K_M",
        sizeGb: 4.2,
        vramGb: 5.1,
        status: "cached",
        sha256: "abc123",
        license: "apache-2.0",
        localLoopback: true,
      },
    ];
    const fetchWeightsSpy = vi
      .fn<() => Promise<OpenCoreWeightItem[]>>()
      .mockResolvedValue(fixtureWeights);

    const fetchDoctorSpy = vi
      .fn<() => Promise<DoctorCheckItem[]>>()
      .mockResolvedValueOnce(initialChecks)
      .mockResolvedValueOnce(rerunChecks);

    render(
      <OnboardingModal
        open={true}
        onComplete={onComplete}
        defaultWorkspacePath="/Users/dev/keelway"
        openWorkspaceFn={openWorkspaceSpy}
        fetchDoctorFn={fetchDoctorSpy}
        fetchWeightsFn={fetchWeightsSpy}
      />,
    );

    const dialog = screen.getByRole("dialog");

    // Step 1 — runtime verify: sovereign default cards + auto-run doctor
    // Model card resolves from the real weights fetch (findBy → resolved state)
    expect(await within(dialog).findByText(/Local ·/i)).toBeInTheDocument();
    expect(within(dialog).getByText("coder-7b v2.5.1")).toBeInTheDocument();
    expect(within(dialog).getByText(/Runs on this machine via OpenCore/i)).toBeInTheDocument();

    expect(within(dialog).getByText("Ask every time")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        /Only a person, at this keyboard, can approve edits, commands, or network calls/i,
      ),
    ).toBeInTheDocument();

    expect(within(dialog).getByText("Offline (setting)")).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Set to keep your use on this machine. Network use isn't measured yet.",
      ),
    ).toBeInTheDocument();

    // Doctor auto-runs on step 1
    expect(fetchDoctorSpy).toHaveBeenCalledTimes(1);
    expect(await within(dialog).findByText("Seatbelt profile active")).toBeInTheDocument();

    // Verify non-color badges (Passed, Warning, Failed) and remediation text
    expect(within(dialog).getByText("Passed")).toBeInTheDocument();
    expect(within(dialog).getByText("Warning")).toBeInTheDocument();
    expect(within(dialog).getByText("Failed")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Run `keelway opencore warmup` to preload weights/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Remove stale `\.keelway\/audit\.db-shm`/i),
    ).toBeInTheDocument();

    // Re-run doctor on step 1
    await user.click(within(dialog).getByRole("button", { name: "Re-run doctor" }));
    expect(fetchDoctorSpy).toHaveBeenCalledTimes(2);
    expect(await within(dialog).findAllByText("Passed")).toHaveLength(3);

    // Step 2 — provider & routing
    await user.click(within(dialog).getByRole("button", { name: "Continue to provider" }));
    // The select carries the runtime's real weights — the fixture's coder-7b.
    expect(within(dialog).getByLabelText("Onboarding default model")).toHaveValue(
      "coder-7b",
    );
    await user.click(within(dialog).getByRole("radio", { name: /Local only/ }));
    await user.click(within(dialog).getByRole("button", { name: "Continue to workspace" }));

    // Step 3 — workspace (handles rejected promise cleanly, then succeeds on retry)
    const wsInput = within(dialog).getByLabelText(/Workspace/i);
    await user.clear(wsInput);
    await user.type(wsInput, "/Users/dev/missing-repo");
    await user.click(within(dialog).getByRole("button", { name: "Open workspace" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Directory does not exist");

    await user.clear(wsInput);
    await user.type(wsInput, "/Users/dev/keelway-repo");
    await user.click(within(dialog).getByRole("button", { name: "Open workspace" }));
    expect(openWorkspaceSpy).toHaveBeenCalledWith("/Users/dev/keelway-repo");
    expect(await within(dialog).findByText("feat/custom-branch")).toBeInTheDocument();

    // Step 4 — first task objective + review summary
    await user.click(within(dialog).getByRole("button", { name: "Continue to first task" }));
    expect(within(dialog).getByText("routing: local_only")).toBeInTheDocument();
    await user.type(
      within(dialog).getByLabelText(/First task objective/i),
      "Audit the migration runner",
    );

    // Complete onboarding -> includes branch, routing, model, and first task
    await user.click(within(dialog).getByRole("button", { name: "Start using Keelway" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledWith(
      expect.objectContaining({
        workspacePath: "/Users/dev/keelway-repo",
        branch: "feat/custom-branch",
        routingPolicy: "local_only",
        defaultModel: "coder-7b",
        firstTask: "Audit the migration runner",
      }),
    );
  });

  it("resets step back to 1 when reopened (false -> true) and closes cleanly on 'Change in Settings later'", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onOpenSettingsLater = vi.fn();
    const fetchDoctorSpy = vi.fn<() => Promise<DoctorCheckItem[]>>().mockResolvedValue([]);

    const { rerender } = render(
      <OnboardingModal
        open={true}
        onOpenChange={onOpenChange}
        onOpenSettingsLater={onOpenSettingsLater}
        onComplete={() => {}}
        fetchDoctorFn={fetchDoctorSpy}
      />,
    );

    // Advance to Step 2, then close (open=false) and reopen (open=true) -> must reset to Step 1
    await user.click(screen.getByRole("button", { name: "Continue to provider" }));
    expect(screen.getByRole("dialog", { name: /Model Provider/i })).toBeInTheDocument();

    rerender(
      <OnboardingModal
        open={false}
        onOpenChange={onOpenChange}
        onOpenSettingsLater={onOpenSettingsLater}
        onComplete={() => {}}
        fetchDoctorFn={fetchDoctorSpy}
      />,
    );
    rerender(
      <OnboardingModal
        open={true}
        onOpenChange={onOpenChange}
        onOpenSettingsLater={onOpenSettingsLater}
        onComplete={() => {}}
        fetchDoctorFn={fetchDoctorSpy}
      />,
    );

    const step1Dialog = screen.getByRole("dialog", { name: /Welcome to Keelway/i });
    expect(step1Dialog).toBeInTheDocument();

    // Clicking "Change in Settings later" closes without advancing or re-running doctor
    fetchDoctorSpy.mockClear();
    await user.click(within(step1Dialog).getByRole("button", { name: "Change in Settings later" }));
    expect(onOpenSettingsLater).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(fetchDoctorSpy).not.toHaveBeenCalled();
  });

  it("passes WCAG 2.2 AA axe-core checks across all four steps in Dark, Light, and RTL modes", async () => {
    const fetchDoctorSpy = vi.fn<() => Promise<DoctorCheckItem[]>>().mockResolvedValue([]);
    try {
      for (const theme of ["dark", "light"] as const) {
        for (const dir of ["ltr", "rtl"] as const) {
          document.documentElement.setAttribute("data-theme", theme);
          document.documentElement.setAttribute("dir", dir);

          for (const step of [1, 2, 3, 4] as const) {
            const view = render(
              <OnboardingModal
                open={true}
                initialStep={step}
                onComplete={() => {}}
                fetchDoctorFn={fetchDoctorSpy}
              />,
            );
            expect(await runAxe(document.body)).toHaveNoViolations();
            view.unmount();
          }
        }
      }
    } finally {
      document.documentElement.setAttribute("dir", "ltr");
      document.documentElement.setAttribute("data-theme", "dark");
    }
  });

  it("frames the first run around evidence and verification (T8)", async () => {
    const fetchDoctorSpy = vi.fn<() => Promise<DoctorCheckItem[]>>().mockResolvedValue([]);
    render(
      <OnboardingModal
        open={true}
        onComplete={() => {}}
        fetchDoctorFn={fetchDoctorSpy}
      />,
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/every check lands on the Evidence tape/i)).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(within(dialog).getByRole("button", { name: "Continue to provider" }));
    await user.click(within(dialog).getByRole("button", { name: "Continue to workspace" }));
    await user.click(within(dialog).getByRole("button", { name: "Continue to first task" }));
    expect(within(dialog).getByText(/every step writes a verifiable receipt to Evidence/i)).toBeInTheDocument();
  });
});
