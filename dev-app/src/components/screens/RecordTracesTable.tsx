import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { EmptyState } from "@/components/ui/EmptyState";
import { HashCode } from "@/components/ui/HashCode";
import { SurfaceState } from "@/components/ui/StateKit";
import {
  fetchFlightTape,
  fetchFlightTapes,
  type FlightTape,
  type FlightTapeSummary,
} from "@/lib/api";
import type { RecordLedgerEntry } from "@/lib/types";

export interface RecordTracesTableProps {
  /** Audit-ledger entries used to join each tape to its sealed receipt(s). */
  entries: RecordLedgerEntry[];
  /** Jump back to the ledger view focused on the joined receipt entry. */
  onOpenReceipt?: (seq: number) => void;
  fetchTapesFn?: typeof fetchFlightTapes;
  fetchTapeFn?: typeof fetchFlightTape;
}

function findReceiptsForTask(entries: RecordLedgerEntry[], taskId: string): RecordLedgerEntry[] {
  return entries.filter((entry) => entry.target.includes(taskId));
}

function formatRecordedAt(raw: string): string {
  if (!raw) return "unrecorded";
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? raw : parsed.toLocaleString();
}

function formatEventTime(raw: string): string {
  if (!raw) return "—";
  const asNumber = Number(raw);
  if (Number.isFinite(asNumber)) {
    return new Date(asNumber * 1000).toLocaleTimeString();
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? raw : parsed.toLocaleTimeString();
}

/**
 * 25.10 — unified receipt-joined log/traces table. One row per recorded
 * flight tape (deterministic agent run), joined to the SHA-256 audit
 * receipts that reference the same task id; expanding a row reveals the
 * tape's chronological event frames. Rows without a receipt say so plainly.
 */
export function RecordTracesTable({
  entries,
  onOpenReceipt,
  fetchTapesFn = fetchFlightTapes,
  fetchTapeFn = fetchFlightTape,
}: RecordTracesTableProps): React.JSX.Element {
  const [tapes, setTapes] = useState<FlightTapeSummary[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [detail, setDetail] = useState<FlightTape | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const list = await fetchTapesFn();
      setTapes(list);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
      setTapes([]);
    }
  }, [fetchTapesFn]);

  useEffect(() => {
    void load();
  }, [load]);

  const receiptJoin = useMemo(() => {
    const map = new Map<string, RecordLedgerEntry[]>();
    for (const tape of tapes ?? []) {
      map.set(tape.taskId, findReceiptsForTask(entries, tape.taskId));
    }
    return map;
  }, [entries, tapes]);

  const toggleRow = useCallback(
    async (taskId: string) => {
      if (expandedTaskId === taskId) {
        setExpandedTaskId(null);
        setDetail(null);
        setDetailError(null);
        return;
      }
      setExpandedTaskId(taskId);
      setDetail(null);
      setDetailError(null);
      setDetailLoading(true);
      try {
        const tape = await fetchTapeFn(taskId);
        setDetail(tape);
      } catch (err) {
        setDetailError(err instanceof Error ? err.message : String(err));
      } finally {
        setDetailLoading(false);
      }
    },
    [expandedTaskId, fetchTapeFn],
  );

  if (loadError) {
    return (
      <SurfaceState
        kind="failed"
        className="m-4"
        kicker="Tapes"
        title="Traces unavailable"
        body={`Could not load flight tapes — ${loadError}`}
        onRetry={() => void load()}
      />
    );
  }

  if (tapes === null) {
    return (
      <div aria-busy="true" className="space-y-2 p-4">
        <p className="flex items-center gap-2 font-mono text-xs text-fg-muted">
          <BrandMark size={16} showWordmark={false} motion="idle" aria-label="Loading" />
          Loading flight tapes…
        </p>
      </div>
    );
  }

  if (tapes.length === 0) {
    return (
      <EmptyState
        className="m-4"
        kicker="Tapes · 0"
        title="No agent traces recorded yet"
        body="Completed agent runs seal a deterministic flight tape; each tape joins back to its ledger receipt here."
      />
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto bg-canvas">
      <table
        aria-label="Agent traces joined to ledger receipts"
        className="w-full border-collapse text-start text-xs tabular-nums"
      >
        <thead className="sticky top-0 z-sticky border-b border-border-strong bg-chrome text-fg-muted">
          <tr>
            <th scope="col" className="px-3 py-2 text-start font-semibold">Task / tape</th>
            <th scope="col" className="px-3 py-2 text-start font-semibold whitespace-nowrap">Recorded</th>
            <th scope="col" className="px-3 py-2 text-start font-semibold whitespace-nowrap">Events</th>
            <th scope="col" className="px-3 py-2 text-start font-semibold whitespace-nowrap">Receipt</th>
          </tr>
        </thead>
        <tbody>
          {tapes.map((tape) => {
            const receipts = receiptJoin.get(tape.taskId) ?? [];
            const expanded = expandedTaskId === tape.taskId;
            return (
              <React.Fragment key={tape.taskId}>
                <tr className="border-b border-border hover:bg-surface-elevated">
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-label={`${expanded ? "Collapse" : "Expand"} trace ${tape.taskId}`}
                      onClick={() => void toggleRow(tape.taskId)}
                      className="flex items-center gap-2 font-mono text-fg hover:text-accent"
                    >
                      <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
                      <span className="break-all">{tape.taskId}</span>
                    </button>
                  </td>
                  <td className="px-3 py-2 text-fg-muted whitespace-nowrap">
                    {expanded && detail ? formatRecordedAt(detail.recordedAt) : "—"}
                  </td>
                  <td className="px-3 py-2 text-fg-muted whitespace-nowrap">
                    {expanded && detail ? detail.eventCount : "—"}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {receipts.length === 0 ? (
                      <span className="text-fg-dim">no receipt recorded</span>
                    ) : (
                      <span className="flex items-center gap-2">
                        {receipts.slice(0, 2).map((receipt) => (
                          <span key={receipt.seq ?? receipt.hash} className="inline-flex min-w-0 items-baseline gap-1.5">
                            <button
                              type="button"
                              disabled={receipt.seq === null}
                              onClick={() => {
                                if (receipt.seq !== null) onOpenReceipt?.(receipt.seq);
                              }}
                              aria-label={`Receipt for ${tape.taskId}, entry ${receipt.seq ?? "unreported"}, sealed`}
                              className="font-mono text-accent underline decoration-dotted underline-offset-2 hover:text-fg disabled:text-fg-muted disabled:no-underline"
                            >
                              {receipt.seq !== null ? `#${receipt.seq}` : "unreported"}
                            </button>
                            <HashCode
                              value={receipt.hash}
                              className="max-w-[140px] text-fg-muted"
                              aria-label={`Receipt hash ${receipt.hash}`}
                            />
                          </span>
                        ))}
                        {receipts.length > 2 ? (
                          <span className="text-fg-dim">+{receipts.length - 2} more</span>
                        ) : null}
                      </span>
                    )}
                  </td>
                </tr>
                {expanded ? (
                  <tr>
                    <td colSpan={4} className="bg-code px-4 py-3">
                      {detailLoading ? (
                        <p className="flex items-center gap-2 font-mono text-[11px] text-fg-muted">
                          <BrandMark size={14} showWordmark={false} motion="idle" aria-label="Loading" />
                          Loading tape frames…
                        </p>
                      ) : detailError ? (
                        <p role="alert" className="text-[11px] text-danger">
                          Tape could not be loaded — {detailError}
                        </p>
                      ) : detail ? (
                        <div>
                          <p className="mb-2 font-mono text-[11px] text-fg-muted">
                            {detail.eventCount} events · recorded {formatRecordedAt(detail.recordedAt)}
                            {detail.tapeSha256 ? (
                              <span className="inline-flex items-baseline gap-1">
                                {" "}
                                · sha256{" "}
                                <HashCode value={detail.tapeSha256} className="max-w-[220px]" />
                              </span>
                            ) : (
                              " · tape hash unrecorded"
                            )}
                          </p>
                          <table aria-label={`Events for ${tape.taskId}`} className="w-full border-collapse font-mono text-[11px]">
                            <thead>
                              <tr className="border-b border-border text-fg-dim">
                                <th scope="col" className="py-1 pe-3 text-start font-medium">#</th>
                                <th scope="col" className="py-1 pe-3 text-start font-medium">Event</th>
                                <th scope="col" className="py-1 pe-3 text-start font-medium whitespace-nowrap">Time</th>
                                <th scope="col" className="py-1 text-start font-medium">Summary</th>
                              </tr>
                            </thead>
                            <tbody>
                              {detail.events.map((ev) => (
                                <tr key={ev.eventIndex} className="border-b border-border/50">
                                  <td className="py-1 pe-3 text-fg-dim">{ev.eventIndex}</td>
                                  <td className="py-1 pe-3 text-fg">{ev.eventType}</td>
                                  <td className="py-1 pe-3 text-fg-muted whitespace-nowrap">{formatEventTime(ev.timestampUtc)}</td>
                                  <td className="py-1 text-fg-muted">{ev.payloadSummary || "—"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ) : null}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}


