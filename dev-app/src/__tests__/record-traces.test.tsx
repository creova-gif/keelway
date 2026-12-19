import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RecordTracesTable } from "@/components/screens/RecordTracesTable";
import type { FlightTape, FlightTapeSummary } from "@/lib/api";
import type { RecordLedgerEntry } from "@/lib/types";
import "@/styles/tokens.css";

function ledgerEntry(seq: number, target: string): RecordLedgerEntry {
  return {
    seq,
    timestampEt: "2026-12-10 12:00",
    isoTimestamp: "2026-12-10T17:00:00Z",
    actorKind: "agent",
    actorLabel: "agent",
    action: "agent_run_sealed",
    target,
    modelId: "m",
    modelVersion: "v",
    promptVersion: "p",
    systemPromptHash: "s",
    approvalLabel: "auto",
    approvedByHuman: false,
    outcome: "passed",
    hash: `${seq}`.padStart(64, "ab"),
    prevHash: "0".repeat(64),
    prevSeq: seq - 1,
  };
}

const TAPES: FlightTapeSummary[] = [
  { taskId: "task_alpha", path: ".keelway/recordings/task_alpha.flight.json" },
  { taskId: "task_beta", path: ".keelway/recordings/task_beta.flight.json" },
];

const TAPE_DETAIL: FlightTape = {
  taskId: "task_alpha",
  eventCount: 2,
  tapeSha256: "ff".repeat(32),
  recordedAt: "2026-12-10T17:00:00Z",
  events: [
    { eventIndex: 1, eventType: "plan_initialized", timestampUtc: "1795253614.6", payloadSummary: "" },
    { eventIndex: 2, eventType: "tool:search_codebase", timestampUtc: "1795253614.7", payloadSummary: "query=\"multiply\"" },
  ],
};

describe("RecordTracesTable — unified receipt-joined log table (25.10)", () => {
  it("joins tapes to audit receipts by task id and reports missing receipts honestly", async () => {
    const entries = [ledgerEntry(7, "task_alpha sealed"), ledgerEntry(9, "approve task_alpha step")];
    render(
      <RecordTracesTable
        entries={entries}
        fetchTapesFn={vi.fn(async () => TAPES)}
      />,
    );

    const table = await screen.findByRole("table", { name: /agent traces joined/i });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3); // header + 2 tapes

    expect(within(table).getByRole("button", { name: /Receipt for task_alpha, entry 7, sealed/i })).toBeInTheDocument();
    expect(within(table).getByRole("button", { name: /Receipt for task_alpha, entry 9, sealed/i })).toBeInTheDocument();
    expect(within(table).getByText("no receipt recorded")).toBeInTheDocument();
  });

  it("routes a receipt cell to the ledger selection callback", async () => {
    const onOpenReceipt = vi.fn();
    render(
      <RecordTracesTable
        entries={[ledgerEntry(7, "task_alpha sealed")]}
        onOpenReceipt={onOpenReceipt}
        fetchTapesFn={vi.fn(async () => TAPES)}
      />,
    );

    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Receipt for task_alpha, entry 7/i }));
    expect(onOpenReceipt).toHaveBeenCalledWith(7);
  });

  it("expands a row to reveal the tape's chronological event frames", async () => {
    const fetchTapeFn = vi.fn(async (id: string) => (id === "task_alpha" ? TAPE_DETAIL : null));
    render(
      <RecordTracesTable
        entries={[]}
        fetchTapesFn={vi.fn(async () => TAPES)}
        fetchTapeFn={fetchTapeFn}
      />,
    );

    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Expand trace task_alpha/i }));

    const events = await screen.findByRole("table", { name: /Events for task_alpha/i });
    expect(within(events).getByText("plan_initialized")).toBeInTheDocument();
    expect(within(events).getByText("tool:search_codebase")).toBeInTheDocument();
    expect(within(events).getByText(/query="multiply"/)).toBeInTheDocument();
    expect(fetchTapeFn).toHaveBeenCalledWith("task_alpha");
  });

  it("reports load failures without pretending tapes exist", async () => {
    render(
      <RecordTracesTable
        entries={[]}
        fetchTapesFn={vi.fn(async () => { throw new Error("backend unreachable"); })}
      />,
    );

    expect(await screen.findByText("Traces unavailable")).toBeInTheDocument();
    expect(screen.getByText(/backend unreachable/)).toBeInTheDocument();
  });
});
