import { useCallback, useEffect, useRef, useState } from "react";
import { fetchKflowDags, type KflowNodeStatus, type KflowRun } from "@/lib/api";
import { SemanticBadge, type SemanticBadgeKind } from "@/components/ui/SemanticBadge";

/**
 * Command-center roll-up of live KFlow workflow runs (artboard 25.8).
 * Polls `GET /v1/kflow/dags` and renders every durable DAG run with its
 * per-node state composition — running/blocked/failed nodes surface as
 * attention chips so an operator sees which flow needs action without
 * expanding anything. Node rows expand per flow for the step-level view.
 *
 * Honest states: an unreachable runtime shows an explicit notice (never a
 * synthetic "all clear"), and a reachable-but-idle engine shows an honest
 * "no runs recorded" line rather than fabricated fixtures.
 */

const POLL_MS = 4000;

function statusBadgeKind(status: KflowNodeStatus): SemanticBadgeKind {
  switch (status) {
    case "running":
      return "running";
    case "completed":
      return "passed";
    case "failed":
      return "failed";
    case "blocked":
      return "needs-approval";
    case "cancelled":
      return "reconfirm";
    case "pending":
      return "queued";
    case "unreported":
      return "unmeasured";
  }
}

function nodeStateCounts(run: KflowRun): Map<KflowNodeStatus, number> {
  const counts = new Map<KflowNodeStatus, number>();
  for (const node of run.nodes) {
    counts.set(node.status, (counts.get(node.status) ?? 0) + 1);
  }
  return counts;
}

function formatEpoch(epoch: number): string {
  if (!epoch) return "—";
  return new Date(epoch * 1000).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export interface LiveRunsRollupProps {
  /** Injectable for tests; defaults to the real kflow API call. */
  fetchRuns?: () => Promise<KflowRun[]>;
  /** Injectable for tests; defaults to POLL_MS. Pass 0 to disable polling. */
  pollMs?: number;
}

export function LiveRunsRollup({ fetchRuns = fetchKflowDags, pollMs = POLL_MS }: LiveRunsRollupProps) {
  const [runs, setRuns] = useState<KflowRun[] | null>(null);
  const [unreachable, setUnreachable] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const poll = useCallback(async () => {
    try {
      const dags = await fetchRuns();
      setRuns(dags);
      setUnreachable(false);
    } catch {
      setRuns(null);
      setUnreachable(true);
    }
  }, [fetchRuns]);

  useEffect(() => {
    void poll();
    if (pollMs > 0) {
      timerRef.current = setInterval(() => void poll(), pollMs);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [poll, pollMs]);

  const liveCount = runs?.filter((r) => r.status === "running" || r.status === "blocked").length ?? 0;

  return (
    <section aria-label="Live workflow runs" className="space-y-3 rounded-xl border border-edge bg-surface-elevated p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-fg">Live workflow runs</h3>
        {unreachable ? (
          <SemanticBadge kind="failed" detail="runtime unreachable" />
        ) : runs === null ? (
          <SemanticBadge kind="running" detail="loading" />
        ) : liveCount > 0 ? (
          <SemanticBadge kind="live" detail={`${liveCount} active`} />
        ) : (
          <SemanticBadge kind="done" detail="idle" />
        )}
      </div>
      <p className="text-xs text-fg-muted">
        Durable DAG runs registered with the KFlow engine, polled every {pollMs / 1000}s. Node-state chips
        count real per-node statuses; nothing is simulated.
      </p>

      {unreachable ? (
        <p className="rounded-lg border border-edge bg-surface p-3 text-xs text-fg-muted" role="status">
          The orchestration registry is unreachable — live run state cannot be shown. Runs already started
          continue durably on the runtime and will reappear when connectivity returns.
        </p>
      ) : runs === null ? (
        <p className="text-xs text-fg-muted" role="status">Loading workflow runs…</p>
      ) : runs.length === 0 ? (
        <p className="rounded-lg border border-edge bg-surface p-3 text-xs text-fg-muted">
          No workflow runs recorded. DAG runs appear here when tasks are launched through the orchestrator.
        </p>
      ) : (
        <ul className="space-y-2" aria-label="Workflow run list">
          {runs.map((run) => {
            const counts = nodeStateCounts(run);
            const isOpen = expanded === run.flowId;
            return (
              <li key={run.flowId} className="rounded-lg border border-edge bg-surface">
                <button
                  type="button"
                  className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left"
                  aria-expanded={isOpen}
                  onClick={() => setExpanded(isOpen ? null : run.flowId)}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-fg">{run.goal || run.flowId}</span>
                    <span className="block text-[11px] text-fg-muted">
                      {run.flowId} · started {formatEpoch(run.createdAtEpoch)} · checkpoint {run.checkpointSha256.slice(0, 12) || "—"}
                    </span>
                  </span>
                  {[...counts.entries()].map(([state, count]) => (
                    <SemanticBadge key={state} kind={statusBadgeKind(state)} detail={`${count} ${state}`} />
                  ))}
                  <SemanticBadge kind={statusBadgeKind(run.status)} detail={run.status} />
                </button>
                {isOpen ? (
                  <div className="border-t border-edge px-3 py-2">
                    <table className="w-full text-left text-[11px]">
                      <caption className="sr-only">Node states for {run.flowId}</caption>
                      <thead>
                        <tr className="text-fg-muted">
                          <th scope="col" className="py-1 pr-2 font-medium">Node</th>
                          <th scope="col" className="py-1 pr-2 font-medium">Role</th>
                          <th scope="col" className="py-1 pr-2 font-medium">Status</th>
                          <th scope="col" className="py-1 font-medium">Started</th>
                        </tr>
                      </thead>
                      <tbody>
                        {run.nodes.map((node) => (
                          <tr key={node.nodeId} className="border-t border-edge-subtle">
                            <td className="py-1 pr-2 text-fg">{node.name}</td>
                            <td className="py-1 pr-2 text-fg-muted">{node.assignedRole || "—"}</td>
                            <td className="py-1 pr-2">
                              <SemanticBadge kind={statusBadgeKind(node.status)} detail={node.status} />
                            </td>
                            <td className="py-1 text-fg-muted">{node.startedAtEpoch != null ? formatEpoch(node.startedAtEpoch) : "unreported"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
