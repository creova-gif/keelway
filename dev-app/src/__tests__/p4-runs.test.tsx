import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/App";
import { TasksWorkspace } from "@/components/screens/TasksWorkspace";
import type { P10ApprovalProposal, P10ApprovalReceipt, StepReceiptItem } from "@/lib/types";
import "@/styles/tokens.css";

/* ==========================================================================
   P4 T4 — Runs & execution inspection
   --------------------------------------------------------------------------
   - Every "Record #N" affordance routes to the Evidence destination
     (?view=evidence&seq=N), never the frozen Security view.
   - Receipt rows open the verbatim inspector Drawer.
   - Only real sealed seqs are linked — gate candidates never are.
   ========================================================================== */

const RECEIPTS: StepReceiptItem[] = [
  {
    id: "step-cmd-1",
    kind: "command",
    title: "Ran CSP header check",
    target: "pytest tests/test_csp.py -q",
    status: "failed",
    exitCode: 1,
    // No recordSeq — the runtime never sealed one for this step.
  },
  {
    id: "step-read-1",
    kind: "read",
    title: "Read file",
    target: "core/csp.py",
    status: "passed",
    recordSeq: 1280,
    durationMs: 42,
    timestamp: "2026-12-22T09:12:44Z",
  },
];

const PROPOSAL: P10ApprovalProposal = {
  id: "prop-t4-gate",
  taskId: "task-t4",
  kind: "command",
  title: "Run pytest Studio CSP suite",
  summary: "Execute isolated pytest verification over Studio strict CSP.",
  whyReason: "Confirm strict 'self' CSP headers pass before commit.",
  command: "pytest tests/test_studio.py -q",
  previewStatus: "ready",
  modelId: "coder-7b",
  modelVersion: "2.5.1",
  promptVersion: "p-14",
  createdAt: "2026-12-22T08:00:00Z",
  recordSeqCandidate: 1284,
};

const GATE_RECEIPT: P10ApprovalReceipt = {
  proposalId: PROPOSAL.id,
  recordSeq: 1285,
  decision: "allow_once",
  summary: "Run pytest Studio CSP suite",
  modifiedByUser: false,
  decidedAt: "2026-12-22T09:30:00Z",
  actorLabel: "you (local keyboard)",
};

function viewNav() {
  return within(screen.getByRole("navigation", { name: "Unified platform views" }));
}

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState({}, "", "/app/");
  window.localStorage.removeItem("kw.frozen_views");
});

describe("T4 Runs — receipt → evidence deep links", () => {
  it("receipt row with a real recordSeq renders a link; receipt without one stays plain text", async () => {
    const user = userEvent.setup();
    const onOpenEvidenceSeq = vi.fn();
    render(
      <TasksWorkspace
        taskId="task-t4"
        taskTitle="T4 run"
        stepReceipts={RECEIPTS}
        planSteps={[]}
        onOpenEvidenceSeq={onOpenEvidenceSeq}
      />,
    );

    // Real seq → deep link (row + session-stream tape row + LAST RECEIPT card).
    const row = screen.getByTestId("step-receipt-step-read-1");
    await user.click(within(row).getByRole("button", { name: "Open Record #1280 in Evidence" }));
    expect(onOpenEvidenceSeq).toHaveBeenCalledWith(1280);

    const lastReceipt = screen.getByTestId("session-last-receipt");
    await user.click(within(lastReceipt).getByRole("button", { name: "Record #1280" }));
    expect(onOpenEvidenceSeq).toHaveBeenCalledWith(1280);

    // No sealed seq → no link, on the row or anywhere it renders.
    const plainRow = screen.getByTestId("step-receipt-step-cmd-1");
    expect(within(plainRow).queryByRole("button", { name: /^#\d+$/ })).toBeNull();
    expect(within(plainRow).queryByRole("link")).toBeNull();
  });

  it("pending gate proposals never link their synthetic recordSeqCandidate", async () => {
    const onOpenEvidenceSeq = vi.fn();
    render(
      <TasksWorkspace
        taskId="task-t4"
        taskTitle="T4 run"
        proposals={[PROPOSAL]}
        planSteps={[]}
        onOpenEvidenceSeq={onOpenEvidenceSeq}
      />,
    );
    // Flush the /v1/agent/status hydrate rejection (no live run).
    await act(async () => {});
    // The candidate seq (1284) may appear nowhere as a navigation control.
    expect(screen.queryByRole("button", { name: /#?1284/ })).toBeNull();
    expect(onOpenEvidenceSeq).not.toHaveBeenCalled();
  });

  it("decided P-10 receipt strip deep-links its sealed seq", async () => {
    const user = userEvent.setup();
    const onOpenEvidenceSeq = vi.fn();
    render(
      <TasksWorkspace
        taskId="task-t4"
        taskTitle="T4 run"
        proposals={[PROPOSAL]}
        receipts={{ [PROPOSAL.id]: GATE_RECEIPT }}
        planSteps={[]}
        onOpenEvidenceSeq={onOpenEvidenceSeq}
      />,
    );
    const strip = screen.getByTestId(`p10-receipt-${PROPOSAL.id}`);
    await user.click(within(strip).getByRole("button", { name: "Record #1285" }));
    expect(onOpenEvidenceSeq).toHaveBeenCalledWith(1285);
  });
});

describe("T4 Runs — receipt inspector drawer", () => {
  it("opens from the expanded receipt row with verbatim JSON + status badge, then closes", async () => {
    const user = userEvent.setup();
    render(
      <TasksWorkspace
        taskId="task-t4"
        taskTitle="T4 run"
        stepReceipts={RECEIPTS}
        planSteps={[]}
      />,
    );

    // Row click still toggles the inline output (pre-T4 semantics); the
    // inspector opens from the affordance inside the expanded output pane.
    const row = screen.getByTestId("step-receipt-step-cmd-1");
    await user.click(within(row).getByRole("button", { name: /Ran CSP header check/ }));
    await user.click(within(row).getByRole("button", { name: /Inspect receipt/i }));

    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByText("Step receipt · command")).toBeInTheDocument();
    // VerdictBadge carries the honest receipt status.
    expect(within(drawer).getByText("Failed")).toBeInTheDocument();
    // Verbatim pretty-printed payload — fields render exactly as recorded.
    expect(within(drawer).getByText(/"exitCode": 1/)).toBeInTheDocument();
    expect(within(drawer).getByText(/"kind": "command"/)).toBeInTheDocument();

    await user.click(within(drawer).getByRole("button", { name: /Close drawer/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("seq inside the open inspector deep-links to Evidence", async () => {
    const user = userEvent.setup();
    const onOpenEvidenceSeq = vi.fn();
    render(
      <TasksWorkspace
        taskId="task-t4"
        taskTitle="T4 run"
        stepReceipts={RECEIPTS}
        planSteps={[]}
        onOpenEvidenceSeq={onOpenEvidenceSeq}
      />,
    );
    const row = screen.getByTestId("step-receipt-step-read-1");
    await user.click(within(row).getByRole("button", { name: /Read file/ }));
    await user.click(within(row).getByRole("button", { name: /Inspect receipt/i }));
    const drawer = await screen.findByRole("dialog");
    await user.click(within(drawer).getByRole("button", { name: "Record #1280" }));
    expect(onOpenEvidenceSeq).toHaveBeenCalledWith(1280);
  });

  it("inspects a decided P-10 gate receipt — decision, decidedAt, actor verbatim", async () => {
    const user = userEvent.setup();
    render(
      <TasksWorkspace
        taskId="task-t4"
        taskTitle="T4 run"
        proposals={[PROPOSAL]}
        receipts={{ [PROPOSAL.id]: GATE_RECEIPT }}
        planSteps={[]}
      />,
    );
    const strip = screen.getByTestId(`p10-receipt-${PROPOSAL.id}`);
    await user.click(within(strip).getByRole("button", { name: "Inspect" }));

    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByText("Gate receipt · allow_once")).toBeInTheDocument();
    expect(within(drawer).getByText("Allowed")).toBeInTheDocument();
    expect(within(drawer).getByText("2026-12-22T09:30:00Z")).toBeInTheDocument();
    expect(within(drawer).getByText("you (local keyboard)")).toBeInTheDocument();
    expect(within(drawer).getByText(/"recordSeq": 1285/)).toBeInTheDocument();
  });

  it("inspects a pending P-10 gate from the stream — honestly unsealed", async () => {
    const user = userEvent.setup();
    render(
      <TasksWorkspace
        taskId="task-t4"
        taskTitle="T4 run"
        proposals={[PROPOSAL]}
        planSteps={[]}
      />,
    );

    const stream = screen.getByRole("region", { name: "Run event stream" });
    await user.click(within(stream).getByRole("button", { name: /command · pytest tests\/test_studio\.py -q/ }));

    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByText("Gate proposal · pending")).toBeInTheDocument();
    expect(within(drawer).getByText("Pending")).toBeInTheDocument();
    expect(within(drawer).getByText(/Pending — no sealed record yet/)).toBeInTheDocument();
    expect(within(drawer).getByText(/"state": "pending"/)).toBeInTheDocument();
    // The synthetic candidate is never presented as a record link.
    expect(within(drawer).queryByRole("button", { name: /Record #/ })).toBeNull();
  });
});

describe("T4 — record-audit routes to Evidence, never the frozen Security view", () => {
  it("status bar Record #N opens Evidence deep-selected on that tape row", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("main");

    const statusBar = screen.getByRole("contentinfo", { name: /Workspace status bar/i });
    await user.click(within(statusBar).getByRole("button", { name: "Record #1283" }));

    await screen.findByRole("heading", { name: /EVIDENCE · \d+ records?/i });
    expect(viewNav().getByRole("button", { name: "Evidence" })).toHaveAttribute("aria-current", "page");
    expect(window.location.search).toContain("section=record");
    expect(window.location.search).toContain("seq=1283");
    expect(window.location.search).not.toContain("view=security");
    // The deep link lands selected on the matching platform tape row.
    const tapeRow = await screen.findByRole("option", { name: /#1283 · Edited file/ });
    expect(tapeRow).toHaveAttribute("aria-selected", "true");
  });

  it("status bar chain affordance opens Evidence", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("main");

    const statusBar = screen.getByRole("contentinfo", { name: /Workspace status bar/i });
    await user.click(within(statusBar).getByRole("button", { name: /chain (verified|unverified|broken|checking|not checked|unreachable)/i }));

    await screen.findByRole("heading", { name: /EVIDENCE · \d+ records?/i });
    expect(viewNav().getByRole("button", { name: "Evidence" })).toHaveAttribute("aria-current", "page");
    expect(window.location.search).not.toContain("view=security");
  });

  it("Settings 'Open full audit in Record' routes to Evidence", async () => {
    const user = userEvent.setup();
    render(<App initialSection="settings" initialSettingsSubSection="network" />);

    await user.click(await screen.findByRole("button", { name: /Open full audit in Record/i }));

    await screen.findByRole("heading", { name: /EVIDENCE · \d+ records?/i });
    expect(viewNav().getByRole("button", { name: "Evidence" })).toHaveAttribute("aria-current", "page");
    expect(window.location.search).toContain("section=record");
    expect(window.location.search).not.toContain("view=security");
  });

  it("Inbox denial 'Tape ↗' deep-links the exact denial seq", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("main");

    await user.click(screen.getByRole("button", { name: /Inbox —/i }));
    // Fallback tape entry seq 1279 is a blocked egress denial.
    const denialRow = await screen.findByText(/Record #1279/);
    const tapeButton = within(denialRow.closest("li") as HTMLElement).getByRole("button", { name: /Tape ↗/i });
    await user.click(tapeButton);

    await screen.findByRole("heading", { name: /EVIDENCE · \d+ records?/i });
    expect(window.location.search).toContain("seq=1279");
    const tapeRow = await screen.findByRole("option", { name: /#1279 · Blocked external egress/ });
    expect(tapeRow).toHaveAttribute("aria-selected", "true");
  });
});
