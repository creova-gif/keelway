import React, { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import {
  canRbacApproveP10,
  postExecutionP10Decision,
  startExecutionRunStream,
  type LiveExecutionEvent,
  type LiveExecutionStatus,
  type RbacRoleId,
} from "@/lib/platformRuntimeApi";

export interface LiveExecutionDrawerProps {
  kind: "agent" | "workflow";
  targetId: string;
  targetName: string;
  objective: string;
  requiresP10?: boolean;
  workspaceId?: string;
  activeRbacRole?: RbacRoleId;
  runNonce?: number;
  onClose?: () => void;
}

function formatEventTag(ev: LiveExecutionEvent): string {
  if (ev.type === "run.completed") {
    if (ev.receiptSha256) return `[run.completed · ${ev.receiptSha256}]`;
    return ev.simulated ? "[run.completed · simulated]" : "[run.completed · no receipt recorded]";
  }
  return `[${ev.type}]`;
}

export function LiveExecutionDrawer({
  kind,
  targetId,
  targetName,
  objective,
  requiresP10 = true,
  workspaceId = "default",
  activeRbacRole = "owner",
  runNonce = 1,
  onClose,
}: LiveExecutionDrawerProps): React.JSX.Element {
  const [runId, setRunId] = useState<string>("");
  const [status, setStatus] = useState<LiveExecutionStatus>("streaming");
  const [events, setEvents] = useState<LiveExecutionEvent[]>([]);
  const [resolvingP10, setResolvingP10] = useState(false);

  const canApprove = canRbacApproveP10(activeRbacRole);
  const rbacTooltip = canApprove
    ? undefined
    : `RBAC Policy: role "${activeRbacRole}" cannot resolve P-10 human checkpoints (requires owner, admin, or operator).`;

  const roleAtLaunchRef = useRef<RbacRoleId>(activeRbacRole);
  roleAtLaunchRef.current = activeRbacRole;

  const launchStream = useCallback(async () => {
    setEvents([]);
    setStatus("streaming");
    const result = await startExecutionRunStream({
      kind,
      targetId,
      targetName,
      objective,
      requiresP10,
      workspaceId,
      role: roleAtLaunchRef.current,
      onEvent: (ev) => {
        setEvents((prev) => [...prev, ev]);
      },
    });
    setRunId(result.runId);
    setStatus(result.status);
  }, [kind, objective, requiresP10, targetId, targetName, workspaceId]);

  useEffect(() => {
    void launchStream();
  }, [launchStream, runNonce]);

  const handleP10Decision = async (decision: "approve" | "deny") => {
    if (!canApprove || !runId || !held) return;
    setResolvingP10(true);
    try {
      const outcome = await postExecutionP10Decision({
        runId,
        decision,
        workspaceId,
        role: activeRbacRole,
      });
      setEvents((prev) => {
        const key = (e: LiveExecutionEvent) => e.seq != null ? `s:${e.seq}` : `e:${e.runId}:${e.type}:${e.timestamp}:${e.label}`;
        const seen = new Set(prev.map(key));
        return [...prev, ...outcome.events.filter((e) => !seen.has(key(e)))];
      });
      // A failed decision leaves the run held — keep the gate active for retry.
      setStatus(outcome.ok ? outcome.status : "awaiting_p10_approval");
    } finally {
      setResolvingP10(false);
    }
  };

  // A hold is real to the operator whenever the stream emitted p10.held and no
  // later event closed it — independent of the aggregate status, which reports
  // "unreachable" for a fully-simulated preview.
  const held = events.some((ev) => ev.type === "p10.held")
    && !events.some((ev) => ev.type === "p10.approved" || ev.type === "p10.denied" || ev.type === "run.completed" || ev.type === "run.aborted");

  const hasSimulated = events.some((ev) => ev.simulated);

  const badgeKind =
    status === "awaiting_p10_approval"
      ? "needs-approval"
      : status === "completed"
        ? "passed"
        : status === "aborted"
          ? "failed"
          : status === "unreachable"
            ? "simulated"
            : status === "incomplete"
              ? "needs-approval"
              : "running";

  const badgeLabel =
    status === "awaiting_p10_approval"
      ? hasSimulated ? "Held · simulated (runtime unreachable)" : "Held · P-10 Human Gate"
      : status === "completed"
        ? hasSimulated ? "Completed · simulated (nothing committed)" : "Completed · Receipt Signed"
        : status === "aborted"
          ? hasSimulated ? "Aborted · simulated" : "Aborted by Operator"
          : status === "unreachable"
            ? "Runtime unreachable · simulated"
            : status === "incomplete"
              ? "Stream ended — no terminal event reported"
              : "Streaming SSE";

  return (
    <section
      aria-label="Live streaming execution console"
      className="kw-fade-in space-y-3 rounded-md border border-accent/50 bg-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-fg">
              {`Live SSE Execution Stream · ${targetName}`}
            </h2>
            <SemanticBadge kind={badgeKind} labelOverride={badgeLabel} />
            {runId ? <code className="font-mono text-[11px] text-fg-muted">{runId}</code> : null}
          </div>
          <p className="text-xs text-fg-muted">
            {`Workspace: ${workspaceId} · Active RBAC: ${activeRbacRole} · Objective: ${objective}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={() => { void launchStream(); }}>
            Re-run SSE Stream
          </Button>
          {onClose ? (
            <Button size="sm" variant="ghost" onClick={onClose}>
              Close Stream
            </Button>
          ) : null}
        </div>
      </div>

      {held ? (
        <div className="sticky top-0 z-sticky space-y-2 rounded-sm border border-ochre/45 bg-ochre-subtle p-3">
          <div className="text-xs font-semibold text-fg">
            P-10 Human-Only Checkpoint Active — Explicit pointer/touch confirmation required to mutate workspace or resume DAG.
          </div>
          {!canApprove ? (
            <div role="status" className="font-mono text-[11px] text-fg-muted">
              {rbacTooltip}
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="warning-cta"
              clickOnly
              loading={resolvingP10}
              disabled={!canApprove}
              title={rbacTooltip ?? "Explicit human P-10 approval"}
              onClick={() => { void handleP10Decision("approve"); }}
            >
              Approve P-10 &amp; Resume Stream
            </Button>
            <Button
              size="sm"
              variant="danger"
              clickOnly
              disabled={!canApprove || resolvingP10}
              title={rbacTooltip ?? "Explicit human P-10 denial"}
              onClick={() => { void handleP10Decision("deny"); }}
            >
              Deny &amp; Abort Run
            </Button>
          </div>
        </div>
      ) : null}

      <div
        role="log"
        aria-live="polite"
        aria-label="Live execution SSE event log"
        className="rounded-sm border border-border bg-canvas px-3 font-mono text-xs"
      >
        <ol className="divide-y divide-border">
          {events.map((ev, idx) => {
            const isP10Held = ev.type === "p10.held";
            const isApprovedOrDone = ev.type === "p10.approved" || ev.type === "run.completed";
            const isAborted = ev.type === "p10.denied" || ev.type === "run.aborted";
            const isUnreachable = ev.type === "runtime.unreachable";
            const tagTone = isP10Held
              ? "text-accent"
              : isApprovedOrDone
                ? "text-ok"
                : isAborted
                  ? "text-danger"
                  : isUnreachable
                    ? "text-warning"
                    : "text-fg-muted";
            return (
              <li key={`${ev.runId}-${ev.seq}-${idx}`} className="py-1.5">
                <div className="flex items-baseline gap-2.5">
                  <span className="shrink-0 tabular-nums text-fg-muted">{ev.timestamp}</span>
                  <span className="min-w-0">
                    {ev.simulated ? <span className="text-fg-dim">[simulated]</span> : null}{" "}
                    <span className={tagTone}>{formatEventTag(ev)}</span>{" "}
                    <span className={isP10Held ? "font-semibold text-accent" : "text-fg"}>
                      {ev.label}
                    </span>
                  </span>
                </div>
                <div className="mt-0.5 ps-[4.5rem] font-sans text-[11px] text-fg-muted">{ev.detail}</div>
              </li>
            );
          })}
        </ol>
        <p className="border-t border-border py-2 font-sans text-[11px] text-fg-muted">
          {hasSimulated
            ? "simulated preview — runtime unreachable, nothing executed or committed to the ledger"
            : "same tape as Record — this drawer is a lens on the ledger, not a second log"}
        </p>
      </div>
    </section>
  );
}
