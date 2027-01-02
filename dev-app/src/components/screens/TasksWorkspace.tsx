import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { LogsDrawerTab } from "@/components/shell/DevAppShell";
import { AgentComposer, type ComposerPreflight } from "@/components/screens/AgentComposer";
import { P10ApprovalCard } from "@/components/screens/P10ApprovalCard";
import {
  buildLogsDrawerTabPanels,
  LogsDrawerSection,
  ReviewChangesContent,
  type LogsDrawerPanelsProps,
  type ReviewChangesContentProps,
  type TerminalExecEntry,
} from "@/components/screens/TasksDrawers";
import { BosunDock } from "@/components/screens/BosunDock";
import {
  buildSessionTapeRows,
  SessionContextPanel,
  SessionPlanList,
  SessionsRail,
  SessionTapeList,
  type SessionReceiptSummary,
  type SessionTapeInspect,
} from "@/components/screens/SessionContextPanel";
import { StepReceiptRow, TaskTimeline } from "@/components/screens/TaskTimeline";
import { Button } from "@/components/ui/Button";
import { CalloutBanner } from "@/components/ui/CalloutBanner";
import { EmptyState } from "@/components/ui/EmptyState";
import { CodeBlock } from "@/components/ui/CodeBlock";
import { Drawer } from "@/components/ui/Drawer";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import { VerdictBadge, type EvidenceVerdict } from "@/components/ui/VerdictBadge";
import { execSandboxTerminal, explainRouting, toggleAirGap } from "@/lib/api";
import {
  approveAgentStep,
  cancelAgentTask,
  defaultStepArgs,
  getAgentStatus,
  mapEventsToReceipts,
  pendingToProposal,
  resumeAgentRun,
  runAgentTask,
  STEPABLE_TOOLS,
  stepAgentTool,
  type AgentPendingApproval,
  type AgentRunState,
} from "@/lib/agentLoopApi";
import { getFallbackDiffHunks } from "@/lib/apiFallbacks";
import { mapAgentLoopStatus } from "@/lib/companion";
import { buildTaskTimeline, segmentActivity } from "@/lib/taskTimeline";
import type {
  EgressBarMode,
  FileDiffHunk,
  P10ApprovalDecisionPayload, P10DecisionSubmitMeta,
  P10ApprovalProposal,
  P10ApprovalReceipt,
  P10ScopedRuleSpec,
  SidebarTaskItem,
  StepReceiptItem,
} from "@/lib/types";

export {
  buildLogsDrawerTabPanels,
  LogsDrawerSection,
  ReviewChangesContent,
  type LogsDrawerPanelsProps,
  type ReviewChangesContentProps,
  type TerminalExecEntry,
};

function isPromiseLike<T>(value: unknown): value is PromiseLike<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

export interface PlanStepItem {
  id: string;
  label: string;
  done: boolean;
}

export interface ConversationMessage {
  id: string;
  role: "user" | "agent";
  content: string;
  timestamp?: string;
}

export interface TasksWorkspaceProps {
  taskId?: string;
  taskTitle?: string;
  workspaceBranch?: string;
  activeModelLabel?: string;
  activeModelId?: string;
  planSteps?: PlanStepItem[];
  stepReceipts?: StepReceiptItem[];
  proposals?: P10ApprovalProposal[];
  receipts?: Record<string, P10ApprovalReceipt>;
  initialMessages?: ConversationMessage[];
  diffHunks?: FileDiffHunk[];
  runtimeReachable?: boolean;
  defaultRunning?: boolean;
  isRunning?: boolean;
  onStopRun?: () => void;
  defaultReviewOpen?: boolean;
  reviewOpen?: boolean;
  onToggleReview?: (open: boolean) => void;
  renderReviewInShell?: boolean;
  isCompanion?: boolean;
  onSelectActiveModel?: (modelId: string, modelLabel: string) => void;
  defaultLogsOpen?: boolean;
  logsOpen?: boolean;
  onToggleLogs?: (open: boolean) => void;
  renderLogsInShell?: boolean;
  defaultAirGapEnabled?: boolean;
  composerValue?: string;
  onComposerValueChange?: (value: string) => void;
  composerTextareaRef?: React.RefObject<HTMLTextAreaElement | null>;
  approvalHeadingRef?: React.Ref<HTMLHeadingElement>;
  onPoliteAnnouncement?: (message: string) => void;
  onSendPrompt?: (prompt: string) => void;
  onSubmitDecision?: (
    payload: P10ApprovalDecisionPayload,
    meta?: P10DecisionSubmitMeta,
  ) => Promise<P10ApprovalReceipt | void> | P10ApprovalReceipt | void;
  onRetryPreview?: (proposalId: string) => void;
  onCreateScopedRule?: (rule: P10ScopedRuleSpec) => void;
  onEgressModeChange?: (mode: EgressBarMode, airGapEnabled: boolean) => void;
  /** Level-1 queue drill-down escape hatch (NO_CODE_TASKS_V2 §2). */
  onBackToQueue?: () => void;
  /** Real session rows for the left rail (Paper 12.13); shared with the queue. */
  sessions?: SidebarTaskItem[];
  /** Picks a session in the rail — same task drill-down as the queue rows. */
  onSelectSession?: (taskId: string) => void;
  execTerminalFn?: typeof execSandboxTerminal;
  toggleAirGapFn?: typeof toggleAirGap;
  /** T4 — deep-links a real sealed receipt seq to ?view=evidence&seq=N. */
  onOpenEvidenceSeq?: (seq: number) => void;
}

/* ===================== T4 — receipt inspector drawer ===================== */

/** Step receipt statuses are not evidence verdicts — VerdictBadge supplies
 *  tone + glyph, labelOverride keeps the honest receipt vocabulary. */
function stepStatusVerdict(status: StepReceiptItem["status"]): {
  verdict: EvidenceVerdict;
  label: string;
} {
  switch (status) {
    case "passed":
      return { verdict: "policy-evidence", label: "Passed" };
    case "failed":
      return { verdict: "failed", label: "Failed" };
    case "running":
      return { verdict: "unverified", label: "Running" };
    case "ready":
      return { verdict: "unverified", label: "Ready" };
    case "unreported":
      return { verdict: "unverified", label: "Unreported" };
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

function gateDecisionVerdict(receipt: P10ApprovalReceipt | null): {
  verdict: EvidenceVerdict;
  label: string;
} {
  if (!receipt) return { verdict: "unverified", label: "Pending" };
  switch (receipt.decision) {
    case "deny":
      return { verdict: "failed", label: "Denied" };
    case "allow_always_scoped":
      return { verdict: "policy-evidence", label: "Allowed (scoped)" };
    case "allow_once":
      return { verdict: "policy-evidence", label: "Allowed" };
    default: {
      const _exhaustive: never = receipt.decision;
      return _exhaustive;
    }
  }
}

function InspectorField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div>
      <dt className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim">
        {label}
      </dt>
      <dd className="mt-0.5 text-xs text-fg">{children}</dd>
    </div>
  );
}

/** Pretty-printed verbatim JSON for the drawer — the receipt as recorded. */
function inspectJson(inspect: SessionTapeInspect): string {
  switch (inspect.kind) {
    case "step":
      return JSON.stringify(inspect.item, null, 2);
    case "gate":
      return JSON.stringify(
        inspect.receipt
          ? { proposal: inspect.proposal, receipt: inspect.receipt }
          : { proposal: inspect.proposal, receipt: null, state: "pending" },
        null,
        2,
      );
    case "liveGate":
      return JSON.stringify({ pending_approval: inspect.approval, state: "pending" }, null, 2);
    default: {
      const _exhaustive: never = inspect;
      return _exhaustive;
    }
  }
}

function inspectTitle(inspect: SessionTapeInspect): string {
  switch (inspect.kind) {
    case "step":
      return `Step receipt · ${inspect.item.kind}`;
    case "gate":
      return inspect.receipt
        ? `Gate receipt · ${inspect.receipt.decision}`
        : "Gate proposal · pending";
    case "liveGate":
      return `Gate request · ${inspect.approval.tool_name} — pending`;
    default: {
      const _exhaustive: never = inspect;
      return _exhaustive;
    }
  }
}

function ReceiptInspectorBody({
  inspect,
  onOpenEvidenceSeq,
}: {
  inspect: SessionTapeInspect;
  onOpenEvidenceSeq?: (seq: number) => void;
}): React.JSX.Element {
  const seqLink = (seq: number) =>
    onOpenEvidenceSeq ? (
      <button
        type="button"
        onClick={() => onOpenEvidenceSeq(seq)}
        className="font-mono text-fg underline decoration-accent/60 underline-offset-2 hover:text-accent"
      >
        {`Record #${seq}`}
      </button>
    ) : (
      <code dir="ltr" className="unicode-bidi-isolate font-mono text-fg">
        {`Record #${seq}`}
      </code>
    );

  let badge: { verdict: EvidenceVerdict; label: string };
  let fields: React.ReactNode;
  if (inspect.kind === "step") {
    const item = inspect.item;
    badge = stepStatusVerdict(item.status);
    fields = (
      <>
        {typeof item.recordSeq === "number" ? (
          <InspectorField label="Record seq">{seqLink(item.recordSeq)}</InspectorField>
        ) : null}
        <InspectorField label="Step">{`${item.title} · ${item.target}`}</InspectorField>
        {item.timestamp ? (
          <InspectorField label="Timestamp">
            <code dir="ltr" className="unicode-bidi-isolate font-mono">{item.timestamp}</code>
          </InspectorField>
        ) : null}
        {typeof item.durationMs === "number" ? (
          <InspectorField label="Duration">{`${item.durationMs} ms`}</InspectorField>
        ) : null}
        {typeof item.exitCode === "number" ? (
          <InspectorField label="Exit code">{item.exitCode}</InspectorField>
        ) : null}
        {typeof item.linesAdded === "number" || typeof item.linesRemoved === "number" ? (
          <InspectorField label="Diff">
            {`+${item.linesAdded ?? "unreported"} −${item.linesRemoved ?? "unreported"}`}
          </InspectorField>
        ) : null}
      </>
    );
  } else if (inspect.kind === "gate") {
    const { proposal, receipt } = inspect;
    badge = gateDecisionVerdict(receipt);
    fields = (
      <>
        {receipt ? (
          <InspectorField label="Record seq">
            {typeof receipt.recordSeq === "number" ? seqLink(receipt.recordSeq) : "recorded — see tape"}
          </InspectorField>
        ) : (
          <InspectorField label="Record seq">Pending — no sealed record yet</InspectorField>
        )}
        {receipt ? (
          <>
            <InspectorField label="Decided at">
              <code dir="ltr" className="unicode-bidi-isolate font-mono">{receipt.decidedAt}</code>
            </InspectorField>
            <InspectorField label="Decided by">{receipt.actorLabel}</InspectorField>
            <InspectorField label="Summary">{receipt.summary}</InspectorField>
            {receipt.modifiedByUser ? (
              <InspectorField label="Modified">Modified by you before deciding</InspectorField>
            ) : null}
            {receipt.escalatedByEdit ? (
              <InspectorField label="Escalation">Edit escalated to external send</InspectorField>
            ) : null}
          </>
        ) : null}
        {proposal ? (
          <>
            <InspectorField label="Proposal">{proposal.title}</InspectorField>
            <InspectorField label="Action">
              {proposal.command ?? proposal.targetPath ?? proposal.destinationHost ?? proposal.kind}
            </InspectorField>
            <InspectorField label="Requested">
              <code dir="ltr" className="unicode-bidi-isolate font-mono">{proposal.createdAt}</code>
            </InspectorField>
          </>
        ) : null}
      </>
    );
  } else {
    const approval = inspect.approval;
    badge = gateDecisionVerdict(null);
    fields = (
      <>
        <InspectorField label="Tool">{approval.tool_name}</InspectorField>
        <InspectorField label="Task">
          <code dir="ltr" className="unicode-bidi-isolate font-mono">{approval.task_id}</code>
        </InspectorField>
        <InspectorField label="Mutation">{approval.is_mutation ? "yes" : "no"}</InspectorField>
        {approval.required_roles && approval.required_roles.length > 0 ? (
          <InspectorField label="Quorum">{approval.required_roles.join(" + ")}</InspectorField>
        ) : null}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <VerdictBadge verdict={badge.verdict} labelOverride={badge.label} />
      </div>
      <dl className="grid grid-cols-1 gap-2.5">{fields}</dl>
      <CodeBlock language="json" title="Receipt payload" code={inspectJson(inspect)} />
    </div>
  );
}

const DEFAULT_PLAN_STEPS: PlanStepItem[] = [
  { id: "plan-1", label: "Inspect loopback CSP and token middleware", done: true },
  { id: "plan-2", label: "Prepare minimal diff with P-10 human gate", done: false },
];
const EMPTY_PLAN_STEPS: PlanStepItem[] = [];

/** U10 — segmented activity strip: read/write/tool/error shares of real
 *  tool events, plus a legend. Renders nothing when no tool events exist. */
function ActivityStrip({
  segments,
}: {
  segments: { read: number; write: number; tool: number; error: number };
}): React.JSX.Element | null {
  const parts = [
    { n: segments.read, label: "read", cls: "bg-fg-dim" },
    { n: segments.write, label: "write", cls: "bg-accent" },
    { n: segments.tool, label: "tool", cls: "bg-running" },
    { n: segments.error, label: "error", cls: "bg-danger" },
  ].filter((p) => p.n > 0);
  const total = parts.reduce((sum, p) => sum + p.n, 0);
  if (total === 0) return null;
  const legend = parts.map((p) => `${p.n} ${p.label}`).join(" · ");
  return (
    <span
      role="img"
      aria-label={`Run activity: ${legend}`}
      className="flex items-center gap-1.5"
    >
      <span aria-hidden="true" className="flex h-1.5 w-16 overflow-hidden rounded-full bg-border">
        {parts.map((p) => (
          <span
            key={p.label}
            className={`h-full ${p.cls}`}
            style={{ width: `${(p.n / total) * 100}%` }}
          />
        ))}
      </span>
      <span className="font-mono text-[11px] text-fg-muted">{legend}</span>
    </span>
  );
}

export function TasksWorkspace(props: TasksWorkspaceProps): React.JSX.Element {
  const {
    taskId = "task-default",
    taskTitle = "Active workspace task",
    workspaceBranch = "feat/unified-dev-app",
    activeModelLabel = "coder-7b v2.5.1",
    activeModelId,
    planSteps,
    stepReceipts = [],
    proposals = [],
    receipts,
    initialMessages = [],
    diffHunks,
    runtimeReachable = true,
    defaultRunning = false,
    isRunning: controlledRunning,
    onStopRun,
    defaultReviewOpen = false,
    reviewOpen: controlledReviewOpen,
    onToggleReview,
    renderReviewInShell = false,
    isCompanion = false,
    onSelectActiveModel,
    defaultLogsOpen = false,
    logsOpen: controlledLogsOpen,
    onToggleLogs,
    renderLogsInShell = false,
    defaultAirGapEnabled = false,
    composerValue: controlledComposerValue,
    onComposerValueChange,
    composerTextareaRef,
    approvalHeadingRef,
    onPoliteAnnouncement,
    onSendPrompt,
    onSubmitDecision,
    onRetryPreview,
    onCreateScopedRule,
    onEgressModeChange,
    onBackToQueue,
    sessions,
    onSelectSession,
    execTerminalFn = execSandboxTerminal,
    toggleAirGapFn = toggleAirGap,
    onOpenEvidenceSeq,
  } = props;
  const workspaceHeadingId = useId();
  // Zero-demo policy: fixture plan steps and the canned log line exist only
  // under the test runner; production shows real run state or nothing.
  const isTestEnv = import.meta.env.MODE === "test";
  const effectivePlanSteps =
    planSteps ?? (isTestEnv ? DEFAULT_PLAN_STEPS : EMPTY_PLAN_STEPS);

  const internalComposerRef = useRef<HTMLTextAreaElement | null>(null);
  const activeComposerRef = composerTextareaRef ?? internalComposerRef;
  const internalApprovalHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const announcedIdsRef = useRef<Set<string>>(new Set());
  const seqRef = useRef(0);

  const [trackedTaskId, setTrackedTaskId] = useState(taskId);
  const [trackedDiffHunks, setTrackedDiffHunks] = useState(diffHunks);
  const [decidedReceipts, setDecidedReceipts] = useState<Record<string, P10ApprovalReceipt>>({});
  const [focusedPendingId, setFocusedPendingId] = useState<string | null>(null);
  // T4 — execution inspection: verbatim step/gate receipt payloads open in a
  // Drawer; nothing is re-rendered or summarized away.
  const [inspected, setInspected] = useState<SessionTapeInspect | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>(initialMessages);
  const [uncontrolledComposerValue, setUncontrolledComposerValue] = useState("");
  const effectiveComposerValue = controlledComposerValue ?? uncontrolledComposerValue;
  const [localAnnouncement, setLocalAnnouncement] = useState("");

  const [uncontrolledRunning, setUncontrolledRunning] = useState(defaultRunning);
  const effectiveRunning = controlledRunning ?? uncontrolledRunning;

  const [uncontrolledReviewOpen, setUncontrolledReviewOpen] = useState(defaultReviewOpen);
  const isReviewOpen = controlledReviewOpen ?? uncontrolledReviewOpen;

  const [uncontrolledLogsOpen, setUncontrolledLogsOpen] = useState(defaultLogsOpen);
  const isLogsOpen = controlledLogsOpen ?? uncontrolledLogsOpen;
  const [logsTab, setLogsTab] = useState<LogsDrawerTab>("logs");

  const [activeHunks, setActiveHunks] = useState<FileDiffHunk[]>(
    () => diffHunks ?? (isTestEnv ? getFallbackDiffHunks() : []),
  );
  const [reviewStatus, setReviewStatus] = useState<"pending" | "kept" | "reverted">("pending");
  const [logLines, setLogLines] = useState<string[]>(() =>
    isTestEnv
      ? ["[loopback] Seatbelt workspace isolation active · writes scoped to project root."]
      : [],
  );
  const [terminalCommand, setTerminalCommand] = useState("");
  const [terminalRunning, setTerminalRunning] = useState(false);
  const [terminalHistory, setTerminalHistory] = useState<TerminalExecEntry[]>([]);
  const [airGapEnabled, setAirGapEnabled] = useState(defaultAirGapEnabled);
  const [egressMode, setEgressMode] = useState<EgressBarMode>(
    defaultAirGapEnabled ? "air_gapped_unverified" : "unmeasured",
  );

  // Live governed agent run (`/v1/agent/*`). The loop is operator-stepped:
  // every action returns full agent_state, so no polling is required.
  const [liveRun, setLiveRun] = useState<{
    taskId: string;
    goal: string;
    state: AgentRunState;
  } | null>(null);
  const [liveRunBusy, setLiveRunBusy] = useState(false);
  const [stepTool, setStepTool] = useState<string>(STEPABLE_TOOLS[0]);
  const [stepArgsText, setStepArgsText] = useState("{}");
  const liveRunTaskIdRef = useRef<string | null>(null);
  useEffect(() => {
    liveRunTaskIdRef.current = liveRun?.taskId ?? null;
  }, [liveRun]);

  // Reopen/hydrate: when the selected sidebar task changes, load its real
  // `/v1/agent/status/{id}` state — live loops and persisted sessions alike
  // (COL-002). A fetch failure clears the panel rather than showing stale run
  // state for the wrong task. The draft sentinel has no task — stale state is
  // cleared so the workspace never shows a previous session's run.
  useEffect(() => {
    if (!taskId) {
      if (liveRunTaskIdRef.current !== null) setLiveRun(null);
      return;
    }
    if (liveRunTaskIdRef.current === taskId) return;
    let cancelled = false;
    void getAgentStatus(taskId).then((res) => {
      if (cancelled) return;
      if (res.ok && res.data) {
        setLiveRun({ taskId, goal: res.data.goal || taskTitle, state: res.data });
      } else {
        setLiveRun(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [taskId, taskTitle]);

  const livePlanSteps = useMemo<PlanStepItem[]>(
    () =>
      liveRun
        ? liveRun.state.plan.map((s) => ({
            id: s.id,
            label: s.observation ? `${s.description} — ${s.observation}` : s.description,
            done: s.status === "completed",
          }))
        : effectivePlanSteps,
    [liveRun, effectivePlanSteps],
  );
  const liveReceipts = useMemo<StepReceiptItem[]>(
    () => (liveRun ? mapEventsToReceipts(liveRun.state.recent_events) : stepReceipts),
    [liveRun, stepReceipts],
  );
  // `live === false` marks a persisted (post-restart) session: readable but
  // not steppable until explicitly resumed via `/v1/agent/resume/{id}`.
  const liveRunIsLive = liveRun ? liveRun.state.live !== false : true;
  const livePending = liveRunIsLive ? (liveRun?.state.pending_approval ?? null) : null;

  // U10 — session lock: a live run owns the workspace until it finishes;
  // keep/revert stays read-only while it can still write.
  const sessionLocked = Boolean(
    liveRun &&
      liveRunIsLive &&
      liveRun.state.status !== "completed" &&
      liveRun.state.status !== "cancelled" &&
      liveRun.state.status !== "failed",
  );

  // U10 — activity strip: real tool events segmented read/write/tool/error.
  const activitySegments = useMemo(
    () => (liveRun ? segmentActivity(liveRun.state.recent_events) : null),
    [liveRun],
  );
  // Bosun companion: deterministic projection of the live run status (or
  // idle/offline when no run exists). Never fabricates execution state.
  const companionState = mapAgentLoopStatus(liveRun?.state.status, runtimeReachable);
  const liveQuorumPending = livePending?.requires_quorum === true ? livePending : null;
  const liveProposals = useMemo<P10ApprovalProposal[]>(
    () =>
      livePending && !livePending.requires_quorum
        ? [pendingToProposal(livePending, {
            modelId: liveRun?.state.model_id ?? undefined,
            promptVersion: liveRun?.state.prompt_version ?? undefined,
          })]
        : [],
    [livePending, liveRun?.state.model_id, liveRun?.state.prompt_version],
  );
  const effectiveProposals = useMemo(
    () => [...proposals, ...liveProposals],
    [proposals, liveProposals],
  );

  if (trackedTaskId !== taskId) {
    setTrackedTaskId(taskId);
    setTrackedDiffHunks(diffHunks);
    setMessages(initialMessages);
    setActiveHunks(diffHunks ?? (isTestEnv ? getFallbackDiffHunks() : []));
    setReviewStatus("pending");
    setFocusedPendingId(null);
    setInspected(null);
    // Drop the previous session's run synchronously — the hydrate effect
    // refetches; until it resolves this session must show no stale tape.
    setLiveRun(null);
  } else if (trackedDiffHunks !== diffHunks) {
    setTrackedDiffHunks(diffHunks);
    setActiveHunks(diffHunks ?? (isTestEnv ? getFallbackDiffHunks() : []));
  }

  const updateComposerValue = useCallback(
    (next: string) => {
      if (controlledComposerValue === undefined) {
        setUncontrolledComposerValue(next);
      }
      onComposerValueChange?.(next);
    },
    [controlledComposerValue, onComposerValueChange],
  );

  const undecidedProposals = useMemo(
    () => effectiveProposals.filter((p) => !receipts?.[p.id] && !decidedReceipts[p.id]),
    [decidedReceipts, effectiveProposals, receipts],
  );
  const pendingKey = undecidedProposals.map((p) => p.id).join(",");

  const [trackedPendingKey, setTrackedPendingKey] = useState(pendingKey);
  const [isPlanExpanded, setIsPlanExpanded] = useState(() => undecidedProposals.length === 0);

  if (trackedPendingKey !== pendingKey) {
    setTrackedPendingKey(pendingKey);
    if (undecidedProposals.length > 0) setIsPlanExpanded(false);
  }

  const announce = useCallback(
    (msg: string) => {
      setLocalAnnouncement(msg);
      onPoliteAnnouncement?.(msg);
    },
    [onPoliteAnnouncement],
  );

  useEffect(() => {
    const newlyArrived = undecidedProposals.filter((p) => !announcedIdsRef.current.has(p.id));
    if (newlyArrived.length === 0) return;
    for (const item of newlyArrived) announcedIdsRef.current.add(item.id);
    const latest = newlyArrived[newlyArrived.length - 1]!;
    announce(`Pending approval: ${latest.title}. Press Command+Shift+A to inspect.`);
  }, [announce, undecidedProposals]);

  const setFirstHeadingRef = useCallback(
    (node: HTMLHeadingElement | null) => {
      internalApprovalHeadingRef.current = node;
      if (typeof approvalHeadingRef === "function") {
        approvalHeadingRef(node);
      } else if (approvalHeadingRef && typeof approvalHeadingRef === "object") {
        (approvalHeadingRef as React.MutableRefObject<HTMLHeadingElement | null>).current = node;
      }
    },
    [approvalHeadingRef],
  );

  const handleStopRun = useCallback(() => {
    if (controlledRunning === undefined) setUncontrolledRunning(false);
    onStopRun?.();
    setLogLines((prev) => [...prev, "[user] Execution halted via Stop (⌘.)."]);
    announce("Active agent run stopped.");
  }, [announce, controlledRunning, onStopRun]);

  const toggleReviewPane = useCallback(
    (next: boolean) => {
      if (controlledReviewOpen === undefined) setUncontrolledReviewOpen(next);
      onToggleReview?.(next);
    },
    [controlledReviewOpen, onToggleReview],
  );

  const toggleLogsPane = useCallback(
    (next: boolean) => {
      if (controlledLogsOpen === undefined) setUncontrolledLogsOpen(next);
      onToggleLogs?.(next);
    },
    [controlledLogsOpen, onToggleLogs],
  );

  useEffect(() => {
    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('[role="dialog"]:not([aria-modal="false"])')) return;
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;

      if (!event.shiftKey && event.key === "." && effectiveRunning) {
        event.preventDefault();
        handleStopRun();
        return;
      }
      if (
        !event.shiftKey &&
        event.key.toLowerCase() === "j" &&
        !renderLogsInShell &&
        !document.getElementById("kw-main-workspace")
      ) {
        event.preventDefault();
        toggleLogsPane(!isLogsOpen);
        return;
      }
      if (event.shiftKey && event.key.toLowerCase() === "a" && undecidedProposals.length > 0) {
        event.preventDefault();
        internalApprovalHeadingRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleWindowKeyDown);
    return () => window.removeEventListener("keydown", handleWindowKeyDown);
  }, [
    effectiveRunning,
    handleStopRun,
    isLogsOpen,
    renderLogsInShell,
    toggleLogsPane,
    undecidedProposals.length,
  ]);

  const handleProposalDecision = useCallback(
    (
      proposal: P10ApprovalProposal,
      payload: P10ApprovalDecisionPayload,
    ): Promise<P10ApprovalReceipt | void> | P10ApprovalReceipt | void => {
      const fallbackReceipt: P10ApprovalReceipt = {
        proposalId: proposal.id,
        decision: payload.decision,
        summary:
          payload.decision === "deny" && payload.denyReason
            ? `${proposal.title} — ${payload.denyReason}`
            : proposal.title,
        modifiedByUser: Boolean(payload.modifiedCommand || payload.modifiedTargetPath),
        ...(payload.escalatedToNetwork ? { escalatedByEdit: true } : {}),
        decidedAt: payload.decidedAt,
        actorLabel: "you (local keyboard)",
      };

      if (liveRun && proposal.id.startsWith("live-") && livePending) {
        const approved = payload.decision !== "deny";
        const remember = payload.scopedRule
          ? {
              scope: payload.scopedRule.scopePattern,
              model_id: payload.scopedRule.modelId || undefined,
              prompt_version: payload.scopedRule.promptVersion || undefined,
            }
          : undefined;
        const modifiedArguments =
          approved && (payload.modifiedCommand || payload.modifiedTargetPath)
            ? {
                ...livePending.arguments,
                ...(payload.modifiedCommand ? { command: payload.modifiedCommand } : {}),
                ...(payload.modifiedTargetPath ? { path: payload.modifiedTargetPath } : {}),
              }
            : undefined;
        const reason = !approved && payload.denyReason ? payload.denyReason : undefined;
        return Promise.resolve(
          approveAgentStep(liveRun.taskId, { approved, remember, arguments: modifiedArguments, reason }),
        ).then((res) => {
          if (typeof res.data?.audit_seq === "number") {
            fallbackReceipt.recordSeq = res.data.audit_seq;
          }
          const result = res.data?.approval_result;
          const resultStatus = typeof result?.status === "string" ? result.status : null;
          const gateStillPending =
            resultStatus === "arguments_rejected" ||
            resultStatus === "quorum_not_satisfied" ||
            resultStatus === "no_pending_approval" ||
            (resultStatus === "error" && result != null && !("error" in result));
          if (res.data?.agent_state) {
            setLiveRun((prev) =>
              prev ? { ...prev, state: res.data!.agent_state! } : prev,
            );
          }
          if (!res.ok || gateStillPending) {
            const resultReason = result && typeof result.reason === "string" ? result.reason : null;
            const detail = !res.ok
              ? (res.detail ?? `HTTP ${res.status}`)
              : (resultReason ?? `approval refused (${resultStatus ?? "unknown"})`);
            setLogLines((prev) => [...prev, `[agent] approve rejected: ${detail}`]);
            throw new Error(`Approval rejected by runtime: ${detail}`);
          }
          const callerResult = onSubmitDecision?.(payload, {
            recordSeq: res.data?.audit_seq,
            agentStatus: res.data?.agent_state?.status,
            proposalTitle: proposal.title,
          });
          if (isPromiseLike<P10ApprovalReceipt | void>(callerResult)) {
            return callerResult.then((resolved) => {
              const finalReceipt = resolved ?? fallbackReceipt;
              setDecidedReceipts((prev) => ({ ...prev, [proposal.id]: finalReceipt }));
              return finalReceipt;
            });
          }
          const finalReceipt = (callerResult as P10ApprovalReceipt | void) ?? fallbackReceipt;
          setDecidedReceipts((prev) => ({ ...prev, [proposal.id]: finalReceipt }));
          return finalReceipt;
        });
      }

      const callerResult = onSubmitDecision?.(payload, { proposalTitle: proposal.title });
      if (isPromiseLike<P10ApprovalReceipt | void>(callerResult)) {
        return Promise.resolve(callerResult).then((resolved) => {
          const finalReceipt = resolved ?? fallbackReceipt;
          setDecidedReceipts((prev) => ({ ...prev, [proposal.id]: finalReceipt }));
          return finalReceipt;
        });
      }

      const finalReceipt: P10ApprovalReceipt = callerResult ?? fallbackReceipt;
      setDecidedReceipts((prev) => ({ ...prev, [proposal.id]: finalReceipt }));
      return finalReceipt;
    },
    [livePending, liveRun, onSubmitDecision],
  );

  const [composerPreflight, setComposerPreflight] = useState<ComposerPreflight | null>(null);

  const submitComposerPrompt = async () => {
    const trimmed = effectiveComposerValue.trim();
    if (!runtimeReachable || trimmed.length === 0 || liveRunBusy) return;
    onSendPrompt?.(trimmed);
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${++seqRef.current}`,
        role: "user",
        content: trimmed,
        timestamp: new Date().toISOString(),
      },
    ]);
    updateComposerValue("");

    // Paper 19.2 pre-flight honesty: simulate routing before the run launches.
    try {
      const route = await explainRouting({
        taskKind: "agent_run",
        privacy: airGapEnabled ? "private" : "standard",
        maxLatencyMs: 30_000,
        maxCostUsd: 1.0,
      });
      setComposerPreflight({ status: "simulated", result: route });
    } catch {
      setComposerPreflight({ status: "unavailable" });
    }

    setLiveRunBusy(true);
    void runAgentTask({ goal: trimmed, modelId: activeModelId || undefined })
      .then((res) => {
        if (!res.ok || !res.data) {
          setLogLines((prev) => [
            ...prev,
            `[agent] run rejected: ${res.detail ?? `HTTP ${res.status}`}`,
          ]);
          return;
        }
        const state = res.data.state;
        if (state) {
          const taskId = res.data.task_id;
          setLiveRun({ taskId, goal: trimmed, state });
          setLogLines((prev) => [
            ...prev,
            `[agent] run ${taskId} started · ${state.plan.length} steps (keyword-planned, policy: ${state.policy})`,
          ]);
          setMessages((prev) => [
            ...prev,
            {
              id: `msg-${++seqRef.current}`,
              role: "agent",
              content: `Governed run started (${taskId}). Plan has ${state.plan.length} steps — keyword-planned, not model-driven. Step tools below; mutating tools gate for approval.`,
              timestamp: new Date().toISOString(),
            },
          ]);
        }
      })
      .finally(() => setLiveRunBusy(false));
  };

  const handleStepTool = () => {
    if (!liveRun || !liveRunIsLive || liveRunBusy) return;
    let parsed: Record<string, unknown>;
    try {
      const raw = JSON.parse(stepArgsText || "{}") as unknown;
      parsed = raw !== null && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
    } catch {
      setLogLines((prev) => [...prev, "[agent] step args are not valid JSON — step not sent"]);
      return;
    }
    setLiveRunBusy(true);
    void stepAgentTool(liveRun.taskId, { toolName: stepTool, arguments: parsed })
      .then((res) => {
        if (!res.ok || !res.data) {
          setLogLines((prev) => [
            ...prev,
            `[agent] step ${stepTool} rejected: ${res.detail ?? `HTTP ${res.status}`}`,
          ]);
          return;
        }
        setLiveRun((prev) =>
          prev ? { ...prev, state: res.data!.agent_state } : prev,
        );
        const status = res.data.step_result?.status;
        setLogLines((prev) => [
          ...prev,
          `[agent] step ${stepTool} → ${typeof status === "string" ? status : "executed"}`,
        ]);
      })
      .finally(() => setLiveRunBusy(false));
  };

  const handleCancelRun = () => {
    if (!liveRun || !liveRunIsLive || liveRunBusy) return;
    setLiveRunBusy(true);
    void cancelAgentTask(liveRun.taskId)
      .then((res) => {
        setLogLines((prev) => [
          ...prev,
          res.ok ? `[agent] run ${liveRun.taskId} cancelled` : `[agent] cancel rejected: HTTP ${res.status}`,
        ]);
        if (res.ok && res.data?.agent_state) {
          setLiveRun((prev) => (prev ? { ...prev, state: res.data!.agent_state! } : prev));
        }
      })
      .finally(() => setLiveRunBusy(false));
  };

  const handleResumeRun = () => {
    if (!liveRun || liveRunBusy) return;
    setLiveRunBusy(true);
    void resumeAgentRun(liveRun.taskId)
      .then(async (res) => {
        if (!res.ok) {
          setLogLines((prev) => [
            ...prev,
            `[agent] resume rejected: ${res.detail ?? `HTTP ${res.status}`}`,
          ]);
          return;
        }
        const status = await getAgentStatus(liveRun.taskId);
        if (status.ok && status.data) {
          setLiveRun((prev) => (prev ? { ...prev, state: status.data! } : prev));
          setLogLines((prev) => [...prev, `[agent] run ${liveRun.taskId} resumed — live again`]);
        }
      })
      .finally(() => setLiveRunBusy(false));
  };

  const handleRunTerminal = (event: React.FormEvent) => {
    event.preventDefault();
    const cmd = terminalCommand.trim();
    if (!cmd || terminalRunning) return;
    setTerminalRunning(true);
    execTerminalFn(cmd)
      .then((res) => {
        setTerminalHistory((prev) => [
          ...prev,
          {
            id: `term-${++seqRef.current}`,
            command: cmd,
            stdout: res.stdout,
            stderr: res.stderr,
            exitCode: res.exitCode,
            durationMs: res.durationMs,
          },
        ]);
        setLogLines((prev) => [...prev, `[sandbox] $ ${cmd} -> exit ${res.exitCode ?? "unreported"}`]);
        setTerminalCommand("");
        setTerminalRunning(false);
      })
      .catch((err: unknown) => {
        setTerminalHistory((prev) => [
          ...prev,
          {
            id: `term-err-${++seqRef.current}`,
            command: cmd,
            stdout: "",
            stderr: err instanceof Error ? err.message : "Sandbox execution failed.",
            exitCode: 1,
            durationMs: 0,
          },
        ]);
        setTerminalRunning(false);
      });
  };

  const handleToggleAirGap = () => {
    toggleAirGapFn(!airGapEnabled)
      .then((res) => {
        setAirGapEnabled(res.airGapEnabled);
        setEgressMode(res.mode);
        onEgressModeChange?.(res.mode, res.airGapEnabled);
      })
      .catch((err: unknown) => {
        setLogLines((prev) => [
          ...prev,
          `[network] Air-Gap toggle error: ${err instanceof Error ? err.message : "request failed"}`,
        ]);
      });
  };

  const completedPlanCount = livePlanSteps.filter((s) => s.done).length;
  const firstPendingId = undecidedProposals[0]?.id;
  const activeShortcutProposalId = undecidedProposals.some((p) => p.id === focusedPendingId)
    ? focusedPendingId
    : firstPendingId;

  // §3-4 receipt-joined timeline: for live runs the canonical layout merges
  // conversation, plan, gate events, and tool receipts chronologically.
  const timelineEntries = useMemo(
    () =>
      liveRun
        ? buildTaskTimeline({
            state: liveRun.state,
            messages,
            pendingApproval: livePending,
            pendingProposal: liveProposals[0] ?? null,
            extraProposals: proposals,
          })
        : [],
    [liveRun, messages, livePending, liveProposals, proposals],
  );

  // §12.13 STREAM / Activity tape — the real event record only: live-loop
  // events when a run exists, static receipts + pending gates otherwise, plus
  // session log lines. No fabricated rows.
  const streamRows = useMemo(
    () =>
      buildSessionTapeRows({
        liveEvents: liveRun?.state.recent_events,
        receipts: liveRun ? [] : liveReceipts,
        logLines,
        pendingApproval: livePending,
        pendingProposals: liveRun ? [] : undecidedProposals,
        limit: 24,
      }),
    [liveRun, liveReceipts, logLines, livePending, undecidedProposals],
  );

  // LAST RECEIPT card — newest real step receipt, else the latest decided
  // P-10 receipt; omitted entirely when neither exists. `recordSeq` is set
  // only from a sealed receipt's real seq — never a gate's seq candidate.
  const lastReceipt = useMemo<SessionReceiptSummary | null>(() => {
    const newestStep = liveReceipts[liveReceipts.length - 1];
    if (newestStep) {
      return {
        seqLabel:
          typeof newestStep.recordSeq === "number"
            ? `Record #${newestStep.recordSeq}`
            : `${newestStep.kind} receipt`,
        detail: `step.${newestStep.status}`,
        recordSeq: newestStep.recordSeq,
        inspect: { kind: "step", item: newestStep },
      };
    }
    const decided = [
      ...Object.values(receipts ?? {}),
      ...Object.values(decidedReceipts),
    ];
    if (decided.length === 0) return null;
    const newest = decided.reduce((a, b) =>
      Date.parse(b.decidedAt) > Date.parse(a.decidedAt) ? b : a,
    );
    return {
      seqLabel: typeof newest.recordSeq === "number" ? `Record #${newest.recordSeq}` : `${newest.decision} receipt`,
      detail: `gate.${newest.decision}`,
      recordSeq: newest.recordSeq,
      inspect: {
        kind: "gate",
        proposal: effectiveProposals.find((p) => p.id === newest.proposalId) ?? null,
        receipt: newest,
      },
    };
  }, [liveReceipts, receipts, decidedReceipts, effectiveProposals]);

  // A session with zero recorded content gets ONE composed statement —
  // not a blank conversation beside four scattered "No X yet" lines.
  // Log-only streams are runtime noise, not session content; the Logs
  // drawer keeps them.
  const sessionIsEmpty =
    !liveRun &&
    messages.length === 0 &&
    liveReceipts.length === 0 &&
    effectiveProposals.length === 0 &&
    livePlanSteps.length === 0 &&
    streamRows.every((row) => row.tag === "log");

  const renderProposalCard = useCallback(
    (proposal: P10ApprovalProposal) => {
      const effectiveReceipt =
        receipts?.[proposal.id] ?? decidedReceipts[proposal.id] ?? null;
      return (
        <P10ApprovalCard
          key={proposal.id}
          proposal={proposal}
          receipt={effectiveReceipt}
          headingRef={proposal.id === firstPendingId ? setFirstHeadingRef : undefined}
          enableKeyboardShortcuts={proposal.id === activeShortcutProposalId}
          onFocusCapture={
            !effectiveReceipt ? () => setFocusedPendingId(proposal.id) : undefined
          }
          onSubmitDecision={(payload) => handleProposalDecision(proposal, payload)}
          onRetryPreview={onRetryPreview}
          onCreateScopedRule={onCreateScopedRule}
          onInspect={() =>
            setInspected({ kind: "gate", proposal, receipt: effectiveReceipt })
          }
          onOpenEvidenceSeq={onOpenEvidenceSeq}
        />
      );
    },
    [
      receipts,
      decidedReceipts,
      firstPendingId,
      activeShortcutProposalId,
      setFirstHeadingRef,
      handleProposalDecision,
      onRetryPreview,
      onCreateScopedRule,
      onOpenEvidenceSeq,
    ],
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-canvas text-fg md:flex-row">
      {!onPoliteAnnouncement ? (
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {localAnnouncement}
        </div>
      ) : null}

      {sessions && !isCompanion ? (
        <SessionsRail
          sessions={sessions}
          activeTaskId={taskId}
          onSelectSession={onSelectSession}
        />
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <section
          aria-labelledby={workspaceHeadingId}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4"
        >
          <header className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {onBackToQueue ? (
                <Button size="sm" variant="ghost" onClick={onBackToQueue}>
                  ← Runs
                </Button>
              ) : null}
              <div className="min-w-0">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim">
                  {`Session · ${activeModelLabel}`}
                </p>
                <div className="flex min-w-0 items-center gap-2">
                  <h1 id={workspaceHeadingId} className="truncate text-sm font-semibold text-fg">
                    {taskTitle}
                  </h1>
                  <code dir="ltr" className="unicode-bidi-isolate font-mono text-xs text-fg-muted">
                    {workspaceBranch}
                  </code>
                  <SemanticBadge kind="opencore" detail={activeModelLabel} />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {effectiveRunning ? (
                <Button size="sm" variant="danger-ghost" shortcutHint="⌘." onClick={handleStopRun}>
                  Stop
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="secondary"
                aria-expanded={isReviewOpen}
                onClick={() => toggleReviewPane(!isReviewOpen)}
              >
                {`Review changes (${activeHunks.length})`}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                shortcutHint="⌘J"
                aria-expanded={isLogsOpen}
                onClick={() => toggleLogsPane(!isLogsOpen)}
              >
                Logs &amp; Terminal
              </Button>
            </div>
          </header>

          {!runtimeReachable ? (
            <CalloutBanner
              variant="runtime-unreachable"
              title="Local runtime unreachable on 127.0.0.1"
              description="Your composer draft is preserved locally. Reconnect OpenCore daemon before sending."
              className="mb-3"
            />
          ) : null}

          <BosunDock
            state={companionState}
            rawStatus={liveRun?.state.status}
            onAsk={updateComposerValue}
            className="mb-3"
          />

          {liveRun ? (
            <div
              data-testid="live-agent-run"
              className="mb-3 rounded-sm border border-accent-border bg-accent-subtle/40 px-3 py-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-fg">Live agent run</span>
                  <code dir="ltr" className="unicode-bidi-isolate font-mono text-[11px] text-fg-muted">
                    {liveRun.taskId}
                  </code>
                  <span className="rounded-xs border border-border px-1.5 py-0.5 font-mono text-[11px] uppercase text-fg-muted">
                    {liveRun.state.status}
                  </span>
                  {liveRun.state.live === false ? (
                    <span className="rounded-xs border border-warning/40 bg-warning/10 px-1.5 py-0.5 font-mono text-[11px] uppercase text-warning">
                      persisted
                    </span>
                  ) : null}
                  <span className="text-[11px] text-fg-muted">
                    {`${liveRun.state.events_count} events · policy ${liveRun.state.policy}`}
                  </span>
                  {activitySegments ? (
                    <ActivityStrip segments={activitySegments} />
                  ) : null}
                  <SemanticBadge kind="unmeasured" labelOverride="context · unmeasured" bare />
                  {sessionLocked ? (
                    <SemanticBadge kind="locked" labelOverride="run locked" bare />
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  {liveRun.state.live === false ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={liveRunBusy || liveRun.state.resumable === false || liveRun.state.ended === true}
                      onClick={handleResumeRun}
                    >
                      {liveRun.state.resumable === false || liveRun.state.ended === true
                        ? "Run closed"
                        : "Resume run"}
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="danger-ghost"
                    disabled={
                      !liveRunIsLive ||
                      liveRunBusy ||
                      liveRun.state.status === "cancelled" ||
                      liveRun.state.status === "completed"
                    }
                    onClick={handleCancelRun}
                  >
                    Cancel run
                  </Button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2">
                {liveRun.state.live === false ? (
                  <span className="text-[11px] text-fg-muted">
                    Persisted run — resume to step or decide pending approvals.
                  </span>
                ) : (
                  <>
                <label htmlFor="live-step-tool" className="text-[11px] font-medium text-fg-muted">
                  Step tool
                </label>
                <select
                  id="live-step-tool"
                  value={stepTool}
                  onChange={(e) => {
                    const tool = e.target.value;
                    setStepTool(tool);
                    setStepArgsText(JSON.stringify(defaultStepArgs(tool, liveRun.goal)));
                  }}
                  className="rounded-xs border border-border bg-surface px-1.5 py-1 font-mono text-[11px] text-fg"
                >
                  {STEPABLE_TOOLS.map((tool) => (
                    <option key={tool} value={tool}>{tool}</option>
                  ))}
                </select>
                <label htmlFor="live-step-args" className="sr-only">
                  Tool arguments (JSON)
                </label>
                <input
                  id="live-step-args"
                  value={stepArgsText}
                  onChange={(e) => setStepArgsText(e.target.value)}
                  spellCheck={false}
                  className="min-w-40 flex-1 rounded-xs border border-border bg-surface px-1.5 py-1 font-mono text-[11px] text-fg"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={
                    !liveRunIsLive ||
                    liveRunBusy ||
                    liveRun.state.status === "cancelled" ||
                    liveRun.state.status === "completed"
                  }
                  onClick={handleStepTool}
                >
                  Run step
                </Button>
                  </>
                )}
              </div>
              {liveQuorumPending ? (
                <p className="mt-2 text-[11px] text-warning" role="note">
                  {`Pending action requires ${liveQuorumPending.required_roles?.join(" + ") ?? "unreported"} quorum approval — single-approver card hidden.`}
                </p>
              ) : null}
            </div>
          ) : null}

          {sessionIsEmpty ? (
            <EmptyState
              className="my-8"
              kicker="Empty run"
              title="Nothing in this run yet"
              body={
                isCompanion
                  ? "This session has no recorded events — the plan, activity, and receipts appear here as the agent works."
                  : "Describe an outcome below — the plan, activity stream, and receipts appear here as the agent works."
              }
            />
          ) : (
            <>
          {!liveRun && livePlanSteps.length > 0 ? (
            <div className="mb-3 rounded-sm border border-border-strong bg-surface">
              <button
                type="button"
                aria-expanded={isPlanExpanded}
                onClick={() => setIsPlanExpanded((prev) => !prev)}
                className="flex min-h-row w-full items-center justify-between gap-2 px-3 py-1.5 text-start text-xs hover:bg-surface-elevated"
              >
                <span className="font-semibold text-fg">
                  {`Plan · ${completedPlanCount}/${livePlanSteps.length} steps`}
                </span>
                <span className="text-[11px] text-fg-muted">
                  {!isPlanExpanded && undecidedProposals.length > 0
                    ? "Collapsed while approval pending · Expand"
                    : isPlanExpanded
                      ? "Collapse"
                      : "Expand"}
                </span>
              </button>
              {isPlanExpanded ? (
                <div className="border-t border-border px-3 py-2">
                  <SessionPlanList steps={livePlanSteps} />
                </div>
              ) : null}
            </div>
          ) : null}

          {!liveRun && liveReceipts.length > 0 ? (
            <div className="mb-3 space-y-1.5">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                Execution receipts
              </h2>
              {liveReceipts.map((item) => (
                <StepReceiptRow
                  key={item.id}
                  item={item}
                  onInspect={(receipt) => setInspected({ kind: "step", item: receipt })}
                  onOpenEvidenceSeq={onOpenEvidenceSeq}
                />
              ))}
            </div>
          ) : null}

          {liveRun ? (
            <TaskTimeline
              entries={timelineEntries}
              pendingApprovalCount={undecidedProposals.length}
              renderApprovalCard={renderProposalCard}
              onInspectReceipt={(item) => setInspected({ kind: "step", item })}
              onOpenEvidenceSeq={onOpenEvidenceSeq}
            />
          ) : (
          <div className="flex-1 space-y-3">
            <h2 className="sr-only">Conversation and human approvals</h2>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-sm border px-3 py-2 text-xs ${
                  msg.role === "user"
                    ? "border-border-strong bg-surface-elevated text-fg"
                    : "border-border bg-surface text-fg"
                }`}
              >
                <div className="mb-0.5 font-mono text-[11px] uppercase text-fg-dim">
                  {msg.role === "user" ? "You" : "Agent"}
                </div>
                <p className="whitespace-pre-wrap">{msg.content}</p>
              </div>
            ))}

            {effectiveProposals.map((proposal) => renderProposalCard(proposal))}
          </div>
          )}

          <section aria-label="Run event stream" className="mt-4">
            <h2 className="mb-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-dim">
              Stream
            </h2>
            {streamRows.length === 0 ? (
              <p className="text-xs text-fg-muted">No events recorded.</p>
            ) : (
              <SessionTapeList
                rows={streamRows}
                onOpenEvidenceSeq={onOpenEvidenceSeq}
                onInspectRow={setInspected}
              />
            )}
          </section>
            </>
          )}

          {isCompanion ? (
            <p className="border-t border-border px-2 py-2 text-[11px] text-fg-dim">
              Authoring stays on the desktop — the watch is for gates and reads.
            </p>
          ) : (
            <AgentComposer
              value={effectiveComposerValue}
              onChange={updateComposerValue}
              onSubmitPrompt={() => void submitComposerPrompt()}
              runtimeReachable={runtimeReachable}
              busy={liveRunBusy}
              textareaRef={activeComposerRef}
              activeModelLabel={activeModelLabel}
              onSelectActiveModel={onSelectActiveModel}
              preflight={composerPreflight}
            />
          )}
        </section>

        {!renderLogsInShell && isLogsOpen ? (
          <LogsDrawerSection
            tab={logsTab}
            onTabChange={setLogsTab}
            onClose={() => toggleLogsPane(false)}
            logLines={logLines}
            terminalCommand={terminalCommand}
            onTerminalCommandChange={setTerminalCommand}
            terminalRunning={terminalRunning}
            terminalHistory={terminalHistory}
            onRunTerminal={handleRunTerminal}
            egressMode={egressMode}
            airGapEnabled={airGapEnabled}
            onToggleAirGap={handleToggleAirGap}
          />
        ) : null}
      </div>

      {!isCompanion ? (
        <SessionContextPanel
          hunks={activeHunks}
          activity={streamRows}
          planSteps={livePlanSteps}
          lastReceipt={lastReceipt}
          onOpenReview={() => toggleReviewPane(true)}
          onOpenEvidenceSeq={onOpenEvidenceSeq}
          onInspectReceipt={setInspected}
        />
      ) : null}

      {!renderReviewInShell && isReviewOpen ? (
        <aside
          aria-label="Review changes"
          tabIndex={-1}
          data-programmatic-focus="true"
          className="flex w-review max-md:w-full shrink-0 flex-col overflow-hidden border-t border-border bg-surface md:border-s md:border-t-0"
        >
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <h2 className="text-xs font-semibold text-fg">Review changes</h2>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Close review pane"
              onClick={() => toggleReviewPane(false)}
            >
              Close
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <ReviewChangesContent
              hunks={activeHunks}
              reviewStatus={reviewStatus}
              sessionLocked={sessionLocked}
              onKeepChanges={() => setReviewStatus("kept")}
              onRevertAll={() => {
                setActiveHunks([]);
                setReviewStatus("reverted");
              }}
              onAskForChanges={(hunk) => {
                const endLine = hunk.newStart != null && hunk.additions != null ? Math.max(
                  hunk.newStart,
                  hunk.newStart + Math.max(hunk.additions - 1, 0),
                ) : null;
                updateComposerValue(`Please revise ${hunk.path}${endLine != null ? `:${hunk.newStart}-${endLine}` : ""} — `);
                activeComposerRef.current?.focus();
              }}
            />
          </div>
        </aside>
      ) : null}

      <Drawer
        open={inspected !== null}
        onOpenChange={(open) => {
          if (!open) setInspected(null);
        }}
        title={inspected ? inspectTitle(inspected) : "Receipt"}
        description="Verbatim execution record — no fields synthesized."
      >
        {inspected ? (
          <ReceiptInspectorBody inspect={inspected} onOpenEvidenceSeq={onOpenEvidenceSeq} />
        ) : null}
      </Drawer>
    </div>
  );
}
