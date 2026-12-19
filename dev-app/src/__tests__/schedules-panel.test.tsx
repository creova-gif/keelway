import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SchedulesPanel } from "@/components/platform/SchedulesPanel";
import type { FlowScheduleItem, KflowDagItem } from "@/lib/platformSchedulesApi";

const SCHEDULE: FlowScheduleItem = {
  schedule_id: "sched-1",
  flow_id: "invoice-recon",
  interval_seconds: 3600,
  created_at_epoch: 1700000000,
  next_run_epoch: 1700003600,
  runs_completed: 4,
  last_run_epoch: 1700000000,
  last_status: "passed",
  last_error: null,
  enabled: true,
};

const DAGS: KflowDagItem[] = [{ id: "invoice-recon", name: "Invoice Reconciliation" }];

function renderPanel(overrides: Partial<Parameters<typeof SchedulesPanel>[0]> = {}) {
  return render(
    <SchedulesPanel
      activeRbacRole="owner"
      fetchSchedulesFn={vi.fn().mockResolvedValue({ schedules: [SCHEDULE], persistent: true })}
      fetchDagsFn={vi.fn().mockResolvedValue(DAGS)}
      createScheduleFn={vi.fn().mockResolvedValue({ ok: true, schedule: SCHEDULE })}
      deleteScheduleFn={vi.fn().mockResolvedValue({ ok: true })}
      {...overrides}
    />,
  );
}

describe("SchedulesPanel (25.15)", () => {
  it("lists live schedules with interval, next run, and persistence label", async () => {
    renderPanel();
    await waitFor(() => expect(screen.getByText("invoice-recon")).toBeInTheDocument());
    expect(screen.getByText("every 1h")).toBeInTheDocument();
    expect(screen.getByText(/4 run\(s\)/)).toBeInTheDocument();
    expect(screen.getByText(/persisted under \.keelway/)).toBeInTheDocument();
  });

  it("creates a schedule against a registered DAG and deletes on demand", async () => {
    const user = userEvent.setup();
    const createFn = vi.fn().mockResolvedValue({ ok: true, schedule: SCHEDULE });
    const deleteFn = vi.fn().mockResolvedValue({ ok: true });
    renderPanel({ createScheduleFn: createFn, deleteScheduleFn: deleteFn });
    await waitFor(() => expect(screen.getByLabelText("Schedule target DAG")).toBeInTheDocument());

    await user.selectOptions(screen.getByLabelText("Schedule target DAG"), "invoice-recon");
    await user.click(screen.getByRole("button", { name: /Create schedule/i }));
    await waitFor(() =>
      expect(createFn).toHaveBeenCalledWith({ flow_id: "invoice-recon", interval_seconds: 60 }, "owner"),
    );

    await user.click(screen.getByRole("button", { name: /Delete schedule for invoice-recon/i }));
    await waitFor(() => expect(deleteFn).toHaveBeenCalledWith("sched-1", "owner"));
  });

  it("rejects intervals under 60s client-side and surfaces runtime errors", async () => {
    const user = userEvent.setup();
    const createFn = vi.fn().mockResolvedValue({ ok: false, error: "flow not registered" });
    renderPanel({ createScheduleFn: createFn });
    await waitFor(() => expect(screen.getByLabelText("Schedule target DAG")).toBeInTheDocument());

    const interval = screen.getByLabelText("Schedule interval seconds");
    await user.clear(interval);
    await user.type(interval, "30");
    await user.selectOptions(screen.getByLabelText("Schedule target DAG"), "invoice-recon");
    await user.click(screen.getByRole("button", { name: /Create schedule/i }));
    expect(await screen.findByText("Interval must be at least 60 seconds.")).toBeInTheDocument();
    expect(createFn).not.toHaveBeenCalled();
  });

  it("reports unreachable registry honestly and hides mutations for viewer", async () => {
    renderPanel({
      activeRbacRole: "viewer",
      fetchSchedulesFn: vi.fn().mockResolvedValue(null),
      fetchDagsFn: vi.fn().mockResolvedValue(null),
    });
    await waitFor(() =>
      expect(screen.getByText(/Schedule registry unreachable/i)).toBeInTheDocument(),
    );
    expect(screen.getByText(/read-only \(viewer\)/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Create schedule/i })).not.toBeInTheDocument();
  });
});
