import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalloutBanner } from "@/components/ui/CalloutBanner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  NETWORK_ESCALATION_PATTERN,
  P10ApprovalCard,
  type P10ApprovalCardActions,
} from "@/components/screens/P10ApprovalCard";
import type { LifecycleAgentItem } from "@/lib/platformData";
import {
  isTrustedUserEvent,
  type P10ApprovalDecisionPayload,
  type P10DecisionSubmitMeta,
  type P10ApprovalProposal,
  type P10ApprovalReceipt,
  type P10ScopedRuleSpec,
  type SidebarTaskItem,
} from "@/lib/types";

/* ==========================================================================
   Approval Queue — consolidated P-10 gate surface (artboard 25.9,
   ACCESSIBILITY_V2 "Approval queue")
   --------------------------------------------------------------------------
   Aggregates every pending proposal across tasks into one decision queue.
   Rows carry a risk tier (text chip + shape icon — never color alone) and a
   waiting-time label. The detail pane renders the real P10ApprovalCard, so
   every decision flows through the same guarded path as the workspace:
   preview locks, click-only external-send confirmation, scoped-rule grants,
   and receipts are identical. There is intentionally no bulk approve —
   P-10 is per-decision by design.

   Keyboard map (footer hints mirror these bindings):
     j/k or ↑/↓  move operand        Enter/v  focus the decision card
     a           allow once          s         open scoped-rule grant
     d           deny                Esc       clear selection
   The focused row IS the operand — a/s/d can never decide a gate other
   than the one under the cursor. When a decision removes the operand,
   the same index lands on the next pending gate (decide-and-advance).
   a/s/d delegate to P10ApprovalCardActions, which re-checks every guard —
   they cannot bypass preview locks, click-only gates, or receipts.
   ========================================================================== */

export interface ApprovalQueueViewProps {
  /** Pending proposals only — the caller filters out receipted decisions. */
  proposals: P10ApprovalProposal[];
  receipts: Record<string, P10ApprovalReceipt>;
  /** All sidebar tasks — used for row context and ungated needs_approval rows. */
  tasks: SidebarTaskItem[];
  /** Registered lifecycle agents — needs_approval holds surface as their own group. */
  agents?: LifecycleAgentItem[];
  /** Read-only mode when the local runtime is unreachable. */
  offline?: boolean;
  /** Companion (touch) surface — hides keyboard-only hints. */
  isCompanion?: boolean;
  onSubmitDecision?: (
    payload: P10ApprovalDecisionPayload,
    meta?: P10DecisionSubmitMeta,
  ) => Promise<P10ApprovalReceipt | void> | P10ApprovalReceipt | void;
  onCreateScopedRule?: (rule: P10ScopedRuleSpec) => void;
  /** Deep-link into the Level-2 workspace for gates that have no proposal object. */
  onOpenTask: (taskId: string) => void;
  /** Open the agents surface — where an agent-level P-10 hold is decided. */
  onOpenAgent?: (agentId: string) => void;
  onBackToQueue: () => void;
  /** External callback ref for the gate heading — lets the host route
   * jump-to-gate focus onto this surface, not just the task workspace. */
  externalHeadingRef?: (node: HTMLHeadingElement | null) => void;
}

type GateRiskTier = "tier3" | "tier2";

/** Tier 3 = external egress / regulated-domain gates; Tier 2 = workspace mutations. */
function gateRiskTier(proposal: P10ApprovalProposal): GateRiskTier {
  if (proposal.kind === "network_deploy" || proposal.domainPolicyCode) return "tier3";
  if (proposal.kind === "command" && NETWORK_ESCALATION_PATTERN.test(proposal.command ?? "")) {
    return "tier3";
  }
  return "tier2";
}

function tierChip(tier: GateRiskTier): { label: string; glyph: string } {
  return tier === "tier3"
    ? { label: "Tier 3 · external", glyph: "▲" }
    : { label: "Tier 2 · workspace", glyph: "●" };
}

const KIND_LABEL: Record<P10ApprovalProposal["kind"], string> = {
  command: "command",
  file_edit: "file edit",
  network_deploy: "network / deploy",
};

function waitingLabel(createdAt: string, now: number): string | null {
  const t = Date.parse(createdAt);
  if (Number.isNaN(t)) return null;
  const secs = Math.max(0, Math.floor((now - t) / 1000));
  if (secs < 60) return "waiting <1m";
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `waiting ${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `waiting ${hours}h ${mins % 60}m`;
  return `waiting ${Math.floor(hours / 24)}d`;
}

const WAIT_TICK_MS = 30_000;

export function ApprovalQueueView({
  proposals,
  receipts,
  tasks,
  agents = [],
  offline = false,
  isCompanion = false,
  onSubmitDecision,
  onCreateScopedRule,
  onOpenTask,
  onOpenAgent,
  onBackToQueue,
  externalHeadingRef,
}: ApprovalQueueViewProps): React.JSX.Element {
  const listRef = useRef<HTMLUListElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const setHeadingRef = useCallback(
    (node: HTMLHeadingElement | null) => {
      headingRef.current = node;
      externalHeadingRef?.(node);
    },
    [externalHeadingRef],
  );
  const cardActionsRef = useRef<P10ApprovalCardActions | null>(null);
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const [escCleared, setEscCleared] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), WAIT_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  // Attention-first ordering: external/regulated gates sort above workspace ones,
  // then oldest waiting first (longest-unattended decision is most urgent).
  const ordered = useMemo(() => {
    return proposals
      .slice()
      .sort(
        (a, b) =>
          (gateRiskTier(a) === "tier3" ? 0 : 1) - (gateRiskTier(b) === "tier3" ? 0 : 1) ||
          Date.parse(a.createdAt) - Date.parse(b.createdAt),
      );
  }, [proposals]);

  // Focus is the operand — one row state drives the list, the detail card,
  // and every decision key. With no focus the operand falls back to the
  // first pending gate; when the operand is decided away its index slides
  // onto the next pending gate, so a/s/d advance through the queue.
  const operandIndex = Math.min(Math.max(focusedIndex, 0), ordered.length - 1);
  // Esc disarms the operand — the card drops to "Select a gate" and a/s/d
  // go dead until j/k or a click re-arms. Without focus or a clear, the
  // operand falls back to the first pending gate.
  const selectedProposal = escCleared ? null : (ordered[operandIndex] ?? null);

  const taskById = useMemo(() => {
    const map = new Map<string, SidebarTaskItem>();
    for (const t of tasks) map.set(t.id, t);
    return map;
  }, [tasks]);

  // Tasks flagged needs_approval with no proposal object — the live gate lives
  // inside the Level-2 workspace (agent-loop pending_approval), so the honest
  // action is to open it there rather than fabricate a decision surface here.
  const heldTasks = useMemo(
    () =>
      tasks.filter(
        (t) => t.status === "needs_approval" && !proposals.some((p) => p.taskId === t.id),
      ),
    [tasks, proposals],
  );

  // Agent-level P-10 holds — the gate lives on the agents surface, so the
  // honest action is to open it there rather than fabricate a decision here.
  const heldAgents = useMemo(
    () => agents.filter((a) => a.status === "needs_approval"),
    [agents],
  );

  const pendingCount = proposals.length;

  const handleListKeyDown = (event: React.KeyboardEvent) => {
    // The queue triage keys work from anywhere in the view — including while
    // focus sits inside the gate card — except inside text inputs, where
    // j/k/a/s/d are literal characters.
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable)
    ) {
      return;
    }
    if (event.key === "j" || event.key === "ArrowDown") {
      event.preventDefault();
      setEscCleared(false);
      setFocusedIndex((i) => Math.min(i + 1, ordered.length - 1));
    } else if (event.key === "k" || event.key === "ArrowUp") {
      event.preventDefault();
      setEscCleared(false);
      setFocusedIndex((i) => Math.max(i - 1, 0));
    } else if ((event.key === "Enter" || event.key === "v") && focusedIndex >= 0 && ordered[focusedIndex]) {
      event.preventDefault();
      headingRef.current?.focus();
    } else if ((event.key === "a" || event.key === "s" || event.key === "d") && selectedProposal && !offline) {
      if (!isTrustedUserEvent(event)) return;
      event.preventDefault();
      const action = cardActionsRef.current;
      if (!action) return;
      if (event.key === "a") action.allowOnce();
      else if (event.key === "s") {
        // Scoped grants aren't offered on click-only gates — land the
        // operator inside the card where the pointer-only verbs are visible
        // rather than silently swallowing the key.
        if (!action.openScopedRule()) headingRef.current?.focus();
      } else action.deny();
    } else if (event.key === "Escape") {
      setFocusedIndex(-1);
      setEscCleared(true);
      // Disarm and land back on the list — pressing Esc inside the card
      // must not strand focus there with the queue keys dead.
      listRef.current?.focus();
    }
  };

  React.useEffect(() => {
    if (focusedIndex >= ordered.length) setFocusedIndex(ordered.length - 1);
  }, [focusedIndex, ordered.length]);

  React.useEffect(() => {
    if (focusedIndex >= 0) {
      listRef.current
        ?.querySelectorAll<HTMLElement>('[role="option"]')
        [focusedIndex]?.focus();
    }
  }, [focusedIndex]);

  const queueEmpty =
    ordered.length === 0 && heldTasks.length === 0 && heldAgents.length === 0;

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      data-approval-queue-view="true"
      onKeyDown={handleListKeyDown}
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
        <div>
          <h1 className="text-base font-semibold text-fg">Approvals</h1>
          <p className="mt-0.5 font-mono text-[11px] text-fg-dim">
            {pendingCount} pending gate{pendingCount === 1 ? "" : "s"}
            {heldTasks.length > 0 ? ` · ${heldTasks.length} held in workspace` : ""}
            {heldAgents.length > 0 ? ` · ${heldAgents.length} held by agent` : ""}
            {offline ? " · offline — read-only" : ""}
          </p>
          <p className="sr-only" role="status">
            {pendingCount} pending approval{pendingCount === 1 ? "" : "s"}
          </p>
        </div>
        <Button size="sm" variant="ghost" onClick={onBackToQueue}>
          ← Runs
        </Button>
      </header>

      {offline ? (
        <CalloutBanner
          variant="runtime-unreachable"
          title="Local runtime unreachable"
          description="The queue is read-only. Pending gates stay pending — nothing here claims a decision was recorded."
          className="mx-5 mt-3"
        />
      ) : null}

      {queueEmpty ? (
        <EmptyState
          className="flex-1"
          kicker="Pending gates · 0"
          title="No pending approvals"
          body="When an agent needs a human decision, the gate appears here. Decisions are always per-item — there is no bulk approve."
        />
      ) : (
        <div className="flex min-h-0 flex-1">
          <section
            aria-label="Pending approvals"
            className="flex w-[26rem] shrink-0 flex-col border-r border-border"
          >
            {ordered.length > 0 ? (
              <ul
                ref={listRef}
                role="listbox"
                aria-label="Pending approval gates"
                tabIndex={0}
                className="min-h-0 flex-1 overflow-y-auto p-3"
              >
                {ordered.map((proposal, index) => {
                  const tier = tierChip(gateRiskTier(proposal));
                  const task = taskById.get(proposal.taskId);
                  const wait = waitingLabel(proposal.createdAt, now);
                  const isFocused = index === focusedIndex;
                  const isSelected = proposal.id === selectedProposal?.id;
                  return (
                    <li key={proposal.id} role="presentation">
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-focused={isFocused || undefined}
                        tabIndex={-1}
                        onClick={() => {
                          setEscCleared(false);
                          setFocusedIndex(index);
                        }}
                        onFocus={() => {
                          setEscCleared(false);
                          setFocusedIndex(index);
                        }}
                        disabled={offline}
                        className={`mb-1.5 flex w-full items-start gap-3 rounded-sm border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                          gateRiskTier(proposal) === "tier3"
                            ? "border-l-2 border-l-danger border-border bg-surface"
                            : "border-border bg-canvas hover:bg-surface"
                        } ${isFocused ? "ring-1 ring-accent" : ""} ${
                          isSelected ? "border-accent/50" : ""
                        } disabled:cursor-not-allowed disabled:opacity-60`}
                      >
                        <span className="mt-0.5 shrink-0" aria-hidden="true" title={tier.label}>
                          <span className="sr-only">{tier.label}: </span>
                          <span className={gateRiskTier(proposal) === "tier3" ? "text-danger" : "text-fg-dim"}>
                            {tier.glyph}
                          </span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-sm border border-border px-1.5 py-px font-mono text-[11px] uppercase tracking-wide text-fg-muted">
                              {KIND_LABEL[proposal.kind]}
                            </span>
                            <span className="rounded-sm border border-border px-1.5 py-px font-mono text-[11px] text-fg-dim">
                              {tier.label}
                            </span>
                            {proposal.domainPolicyCode ? (
                              <span className="rounded-sm border border-warning/45 bg-warning-subtle px-1.5 py-px font-mono text-[11px] text-warning">
                                regulated
                              </span>
                            ) : null}
                          </span>
                          <span className="mt-1 block truncate text-xs font-medium text-fg">
                            {proposal.title}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-fg-dim">
                            {task ? <span>{task.title}</span> : null}
                            {task?.agentLabel ? <span>{task.agentLabel}</span> : null}
                            {!task?.agentLabel && proposal.modelId ? (
                              <span className="font-mono">{proposal.modelId}</span>
                            ) : null}
                            {wait ? <span className="font-mono">{wait}</span> : null}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            {heldTasks.length > 0 ? (
              <div className={ordered.length > 0 ? "border-t border-border" : ""}>
                <h2 className="px-5 pb-1 pt-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim">
                  Held at workspace gate
                </h2>
                <ul aria-label="Gates held in task workspaces" className="px-3 pb-3">
                  {heldTasks.map((task) => (
                    <li key={task.id}>
                      <button
                        type="button"
                        onClick={() => onOpenTask(task.id)}
                        disabled={offline}
                        className="mb-1.5 flex w-full items-center gap-3 rounded-sm border border-border bg-canvas px-3 py-2.5 text-left transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium text-fg">{task.title}</span>
                          <span className="mt-0.5 block text-[11px] text-fg-dim">
                            Live agent-loop gate — decide in the task workspace
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-accent">open →</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {heldAgents.length > 0 ? (
              <div className={ordered.length > 0 || heldTasks.length > 0 ? "border-t border-border" : ""}>
                <h2 className="px-5 pb-1 pt-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim">
                  Held by agent
                </h2>
                <ul aria-label="Gates held by registered agents" className="px-3 pb-3">
                  {heldAgents.map((agent) => (
                    <li key={agent.id}>
                      <button
                        type="button"
                        onClick={() => onOpenAgent?.(agent.id)}
                        disabled={offline || !onOpenAgent}
                        className="mb-1.5 flex w-full items-center gap-3 rounded-sm border border-border bg-canvas px-3 py-2.5 text-left transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium text-fg">
                            {agent.name}
                          </span>
                          <span className="mt-0.5 block truncate text-[11px] text-fg-dim">
                            P-10 checkpoint — decide on the agents surface
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-accent">open →</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section aria-label="Approval detail" className="min-w-0 flex-1 overflow-y-auto p-5">
            {selectedProposal ? (
              <div className="mx-auto max-w-2xl">
                {offline ? (
                  // Read-only: P10ApprovalCard always records a receipt on
                  // decision, so rendering it offline would fabricate one.
                  // Show the gate's facts without any decision surface.
                  <article
                    aria-label="Pending approval (read-only)"
                    className="rounded-md border border-border bg-surface p-5"
                  >
                    <h2 ref={setHeadingRef} tabIndex={-1} className="text-sm font-semibold text-fg outline-none">
                      {selectedProposal.title}
                    </h2>
                    <p className="mt-1 text-xs text-fg-muted">{selectedProposal.summary}</p>
                    <p className="mt-3 text-xs text-fg-dim">{selectedProposal.whyReason}</p>
                    <p className="mt-4 rounded-sm border border-border bg-canvas px-3 py-2 text-[11px] text-fg-dim">
                      Decisions are disabled while the local runtime is unreachable. This gate stays
                      pending — nothing here claims a decision was recorded.
                    </p>
                  </article>
                ) : (
                  <P10ApprovalCard
                    proposal={selectedProposal}
                    receipt={receipts[selectedProposal.id] ?? null}
                    headingRef={setHeadingRef}
                    actionsRef={cardActionsRef}
                    onSubmitDecision={onSubmitDecision}
                    onCreateScopedRule={onCreateScopedRule}
                  />
                )}
              </div>
            ) : ordered.length > 0 || heldTasks.length > 0 || heldAgents.length > 0 ? (
              <div className="mx-auto max-w-2xl">
                <EmptyState
                  kicker="Gate detail"
                  title="Select a gate"
                  body={
                    ordered.length > 0
                      ? "Choose a pending approval on the left to review the exact action, preview, and model binding before deciding."
                      : "These gates are decided where they run — use open → on the left to jump into the owning workspace or agent."
                  }
                />
              </div>
            ) : null}
          </section>
        </div>
      )}

      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-5 py-2 font-mono text-[11px] text-fg-dim">
        {isCompanion ? null : (
          <>
            <span>j/k move</span>
            <span>Enter/v review</span>
            <span>a allow once</span>
            <span>s scoped grant</span>
            <span>d deny</span>
            <span>Esc clear</span>
          </>
        )}
        <span className="ml-auto">per-decision only — no bulk approve</span>
      </footer>
    </div>
  );
}
