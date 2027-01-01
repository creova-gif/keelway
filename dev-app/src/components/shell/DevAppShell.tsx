import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import * as Tabs from "@radix-ui/react-tabs";
import {
  formatEgressBytes,
  resolveEgressDisplay,
  StatusBarEgress,
} from "@/components/shell/StatusBarEgress";
import { DesktopTitleBar } from "@/components/shell/DesktopTitleBar";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SemanticBadge, type SemanticBadgeKind } from "@/components/ui/SemanticBadge";
import { bosunGlyph } from "@/components/screens/BosunAscii";
import { COMPANION_LABEL, motionClass, type CompanionState } from "@/lib/companion";
import type { ChainVerificationState, EgressTelemetryState, RailSection, SidebarAgentItem, SidebarTaskItem, TaskStatus } from "@/lib/types";
import { describeApiFailure, fetchAgentRuns, fetchRuntimeHealth, fetchVaultStatus, subscribeApiErrors, subscribeDataFallbacks, verifyAuditChain, type AgentRunSummary, type ApiRequestError, type VaultStatusInfo } from "@/lib/api";
import { hasUnreadNotificationGroup, pushNotification, useNotifications, type NotificationTarget } from "@/lib/notifications";
import { NotificationCenterDrawer } from "@/components/shell/NotificationCenterDrawer";

export { formatEgressBytes, resolveEgressDisplay };

export type LogsDrawerTab = "logs" | "terminal" | "network";
export type CompanionTab = "approvals" | "tasks" | "record" | "status";

export interface DevAppShellProps {
  activeSection: RailSection;
  onSelectSection: (section: RailSection) => void;
  tasks?: SidebarTaskItem[];
  activeTaskId?: string;
  onSelectTask?: (taskId: string) => void;
  onNewTask?: () => void;
  agents?: SidebarAgentItem[];
  onSelectAgent?: (agentId: string) => void;
  pendingApprovalCount?: number;
  onJumpToApprovalHeading?: (taskId?: string) => void;
  /** Opens the ⌘⇧O fleet overlay — Direction-B session table as overlay mode. */
  onOpenFleetOverlay?: () => void;
  contextSidebarContent?: React.ReactNode;
  contextSidebarLabel?: string;
  viewNavContent?: React.ReactNode;
  reviewDrawerOpen?: boolean;
  onToggleReviewDrawer?: (open: boolean) => void;
  reviewDrawerContent?: React.ReactNode;
  reviewDrawerTitle?: string;
  logsDrawerOpen?: boolean;
  defaultLogsDrawerOpen?: boolean;
  onToggleLogsDrawer?: (open: boolean) => void;
  logsTab?: LogsDrawerTab;
  onSelectLogsTab?: (tab: LogsDrawerTab) => void;
  logsDrawerContent?: React.ReactNode | Partial<Record<LogsDrawerTab, React.ReactNode>>;
  notificationsOpen?: boolean;
  defaultNotificationsOpen?: boolean;
  onToggleNotifications?: (open: boolean) => void;
  onOpenNotificationTarget?: (target: NotificationTarget) => void;
  egress?: EgressTelemetryState;
  offlineSetting?: boolean;
  deployPending?: boolean;
  onSwitchToLocalModel?: () => void;
  onGoOffline?: () => void;
  onOpenCommandPalette?: () => void;
  workspaceName?: string;
  workspaceBranch?: string;
  activeModelLabel?: string;
  recordSeqLatest?: number;
  /** Opens the Evidence destination — a real tape seq deep-selects the row. */
  onOpenRecord?: (seq?: number) => void;
  mainAriaLabel?: string;
  politeAnnouncement?: string;
  isDesktopApp?: boolean;
  isMobileCompanion?: boolean;
  activeCompanionTab?: CompanionTab | null;
  onSelectCompanionTab?: (tab: CompanionTab) => void;
  /** Reports the runtime health probe result so parent views can gate mutating chrome (offline read-only honesty). */
  onRuntimeHealthChange?: (health: RuntimeHealthState) => void;
  workspaceHeader?: React.ReactNode;
  sidebarHeader?: React.ReactNode;
  hideSidebar?: boolean;
  children: React.ReactNode;
}

const DEFAULT_EGRESS: EgressTelemetryState = {
  mode: "unmeasured", cloudCallsCount: null, bytesSent: null, airGapLocked: false, endpoints: [],
};

export type RuntimeHealthState = "checking" | "ok" | "degraded" | "unreachable";
type ChainBarState = ChainVerificationState["status"] | "idle" | "unreachable";

const TASK_STATUS_PRIORITY: Record<TaskStatus, number> = {
  needs_approval: 0, running: 1, queued: 2, ready: 3, failed: 4, done: 5,
};

const TASK_STATUS_TO_BADGE: Record<TaskStatus, SemanticBadgeKind> = {
  needs_approval: "needs-approval", running: "running", queued: "queued",
  done: "done", ready: "ready", failed: "failed",
};

const RAIL_ITEMS: Array<{ section: RailSection; label: string; glyph: string }> = [
  { section: "tasks", label: "Runs", glyph: "◈" },
  { section: "files", label: "Files", glyph: "▤" },
  { section: "record", label: "Evidence", glyph: "⛓" },
  { section: "settings", label: "Settings", glyph: "⚙" },
];

function isTabMap(v: DevAppShellProps["logsDrawerContent"]): v is Partial<Record<LogsDrawerTab, React.ReactNode>> {
  return typeof v === "object" && v !== null && !React.isValidElement(v) && ("logs" in v || "terminal" in v || "network" in v);
}

interface TasksQueueListProps {
  tasks: SidebarTaskItem[];
  activeTaskId?: string;
  onSelectTask?: (taskId: string) => void;
  onNewTask?: () => void;
}

function TasksQueueList({
  tasks,
  activeTaskId,
  onSelectTask,
  onNewTask,
}: TasksQueueListProps): React.JSX.Element {
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-fg-muted">Runs</span>
        {onNewTask ? (
          <Button size="sm" variant="secondary" onClick={onNewTask}>
            New run
          </Button>
        ) : null}
      </div>
      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {tasks.length === 0 ? (
          <EmptyState
            className="px-3 py-8"
            kicker="Runs · 0"
            title="No runs in this workspace yet."
          />
        ) : (
          tasks.map((task) => {
            const isPending = task.status === "needs_approval";
            const isSelected = task.id === activeTaskId;
            return (
              <button
                key={task.id}
                type="button"
                aria-current={isSelected ? "true" : undefined}
                onClick={() => onSelectTask?.(task.id)}
                className={`flex min-h-task-row w-full flex-col gap-1 rounded-sm border px-2.5 py-2 text-start transition-colors duration-fast ease-state ${
                  isPending
                    ? "border-s-2 border-ochre bg-ochre-subtle/30 hover:bg-ochre-subtle/50"
                    : isSelected
                      ? "border-accent/45 bg-surface-elevated"
                      : "border-transparent hover:border-border-strong hover:bg-surface"
                } ${isSelected && isPending ? "ring-1 ring-accent" : ""}`}
              >
                <span className="line-clamp-2 text-xs font-medium text-fg">{task.title}</span>
                <div className="flex w-full flex-wrap items-center justify-between gap-1.5">
                  <SemanticBadge kind={TASK_STATUS_TO_BADGE[task.status]} bare />
                  <span className="font-mono text-[11px] text-fg-dim">{task.updatedAt}</span>
                </div>
                {task.branch ? (
                  <div className="truncate font-mono text-[11px] text-fg-muted">
                    <code dir="ltr" className="unicode-bidi-isolate">{task.branch}</code>
                  </div>
                ) : null}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export interface AgentsRailListProps {
  agents: SidebarAgentItem[];
  onSelectAgent?: (agentId: string) => void;
}

const AGENT_STATUS_DOT: Record<TaskStatus | "unreported", { label: string; dot: string } | null> = {
  needs_approval: { label: "Needs approval", dot: "bg-ochre" },
  running: { label: "Running", dot: "bg-running" },
  queued: { label: "Queued", dot: "bg-fg-dim" },
  ready: null,
  done: { label: "Done", dot: "bg-fg-muted" },
  failed: { label: "Failed", dot: "bg-danger" },
  unreported: { label: "Unreported", dot: "bg-fg-dim" },
};

export function AgentsRailList({ agents, onSelectAgent }: AgentsRailListProps): React.JSX.Element {
  const [collapsed, setCollapsed] = useState(true);
  const listRef = useRef<HTMLDivElement | null>(null);
  const attentionCount = agents.filter((a) => AGENT_STATUS_DOT[a.status] !== null).length;
  const jumpToAttention = () => {
    setCollapsed(false);
    requestAnimationFrame(() => {
      listRef.current?.querySelector<HTMLElement>("[data-agent-attention]")?.focus();
    });
  };
  return (
    <section aria-label="Agents" className="flex max-h-[45%] shrink-0 flex-col border-t border-border">
      <div className="flex items-stretch border-b border-border">
        <button
          type="button"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((v) => !v)}
          className="flex flex-1 items-center justify-between gap-2 px-3 py-2 text-start transition-colors duration-fast ease-state hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
        >
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-fg-muted">
            <span aria-hidden="true" className={`font-mono text-[11px] transition-transform ${collapsed ? "" : "rotate-90"}`}>▸</span>
            Agents
          </span>
          <span className="font-mono text-[11px] text-fg-dim">{agents.length} registered</span>
        </button>
        {attentionCount > 0 ? (
          <button
            type="button"
            onClick={jumpToAttention}
            title="Expand and jump to the first agent needing attention"
            className="border-s border-border px-3 font-mono text-[11px] text-warning transition-colors duration-fast ease-state hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
          >
            {attentionCount} need attention
          </button>
        ) : null}
      </div>
      {!collapsed ? (
        <div ref={listRef} className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {agents.map((agent) => {
            const status = AGENT_STATUS_DOT[agent.status];
            return (
              <button
                key={agent.id}
                type="button"
                data-agent-attention={status !== null ? true : undefined}
                onClick={() => onSelectAgent?.(agent.id)}
                className="flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-start transition-colors duration-fast ease-state hover:bg-surface"
              >
                <span className="flex min-w-0 flex-col">
                  <code className="truncate font-mono text-[11px] font-medium text-fg">{agent.name}</code>
                  <span className="truncate text-[11px] text-fg-dim">{agent.roleTitle}</span>
                </span>
                {status ? (
                  <span className="flex shrink-0 items-center gap-1 font-mono text-[11px] text-fg-muted">
                    <span aria-hidden="true" className={`inline-block h-1.5 w-1.5 rounded-full ${status.dot}`} />
                    {status.label}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

export function DevAppShell(props: DevAppShellProps): React.JSX.Element {
  const {
    activeSection, onSelectSection, tasks = [], activeTaskId, onSelectTask, onNewTask,
    agents = [], onSelectAgent,
    pendingApprovalCount, onJumpToApprovalHeading, onOpenFleetOverlay, contextSidebarContent, contextSidebarLabel, viewNavContent,
    reviewDrawerOpen = false, onToggleReviewDrawer, reviewDrawerContent, reviewDrawerTitle = "Review",
    logsDrawerOpen: controlledLogsOpen, defaultLogsDrawerOpen = false, onToggleLogsDrawer,
    logsTab: controlledLogsTab, onSelectLogsTab, logsDrawerContent,
    notificationsOpen: controlledNotificationsOpen, defaultNotificationsOpen = false, onToggleNotifications,
    onOpenNotificationTarget,
    egress = DEFAULT_EGRESS,
    offlineSetting = true, deployPending = false, onSwitchToLocalModel, onGoOffline,
    onOpenCommandPalette, workspaceName, workspaceBranch, activeModelLabel, recordSeqLatest, onOpenRecord,
    mainAriaLabel = "Agent workspace", politeAnnouncement, isDesktopApp = false, isMobileCompanion,
    activeCompanionTab = "tasks", onSelectCompanionTab, onRuntimeHealthChange, workspaceHeader, sidebarHeader, hideSidebar = false, children,
  } = props;

  const [uncontrolledLogsOpen, setUncontrolledLogsOpen] = useState(defaultLogsDrawerOpen);
  const [uncontrolledLogsTab, setUncontrolledLogsTab] = useState<LogsDrawerTab>("logs");
  const [uncontrolledNotificationsOpen, setUncontrolledNotificationsOpen] = useState(defaultNotificationsOpen);
  const notifications = useNotifications();
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 767px)").matches
      : false,
  );
  const isLogsOpen = controlledLogsOpen ?? uncontrolledLogsOpen;
  const currentLogsTab = controlledLogsTab ?? uncontrolledLogsTab;
  const effectiveMobileCompanion = isMobileCompanion ?? isNarrowViewport;
  // F16/F9: the 768–1099px band cannot hold five docked columns — drawers
  // become overlays over the canvas, and secondary status-bar fields fold
  // into one "Status" popover.
  const [isMidViewport, setIsMidViewport] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 1099px)").matches
      : false,
  );
  const overlayPanels = !effectiveMobileCompanion && isMidViewport;
  const [fallbackResponseCount, setFallbackResponseCount] = useState(0);
  const [lastApiError, setLastApiError] = useState<ApiRequestError | null>(null);
  const [runtimeHealth, setRuntimeHealth] = useState<RuntimeHealthState>("checking");
  const [vaultStatus, setVaultStatus] = useState<VaultStatusInfo | null>(null);
  const [agentRuns, setAgentRuns] = useState<AgentRunSummary[] | null>(null);
  const [chainState, setChainState] = useState<ChainBarState>("idle");

  useEffect(() => subscribeDataFallbacks(setFallbackResponseCount), []);
  useEffect(() => {
    onRuntimeHealthChange?.(runtimeHealth);
  }, [runtimeHealth, onRuntimeHealthChange]);
  useEffect(() => subscribeApiErrors(setLastApiError), []);

  const checkRuntimeHealth = useCallback(async (): Promise<RuntimeHealthState> => {
    const info = await fetchRuntimeHealth();
    return info === null ? "unreachable" : info.databaseConnected ? "ok" : "degraded";
  }, []);

  useEffect(() => {
    let cancelled = false;
    const probe = async () => {
      const next = await checkRuntimeHealth();
      if (!cancelled) setRuntimeHealth(next);
      if (!cancelled) {
        if (next === "unreachable") {
          setVaultStatus(null);
          setAgentRuns(null);
        } else {
          const vault = await fetchVaultStatus();
          if (!cancelled) setVaultStatus(vault);
          const runs = await fetchAgentRuns();
          if (!cancelled) setAgentRuns(runs);
        }
      }
    };
    void probe();
    const intervalId = window.setInterval(() => void probe(), 30_000);
    const onOnline = () => void probe();
    window.addEventListener("online", onOnline);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener("online", onOnline);
    };
  }, [checkRuntimeHealth]);

  const recheckRuntime = useCallback(() => {
    void checkRuntimeHealth().then(setRuntimeHealth);
  }, [checkRuntimeHealth]);

  const refreshChain = useCallback(() => {
    setChainState("checking");
    verifyAuditChain()
      .then((state) => setChainState(state.status))
      .catch(() => setChainState("unreachable"));
  }, []);

  useEffect(() => {
    refreshChain();
  }, [refreshChain]);

  useEffect(() => {
    if (
      isMobileCompanion !== undefined ||
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mql = window.matchMedia("(max-width: 767px)");
    setIsNarrowViewport(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setIsNarrowViewport(e.matches);
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    }
    mql.addListener?.(onChange);
    return () => mql.removeListener?.(onChange);
  }, [isMobileCompanion]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(max-width: 1099px)");
    setIsMidViewport(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setIsMidViewport(e.matches);
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    }
    mql.addListener?.(onChange);
    return () => mql.removeListener?.(onChange);
  }, []);

  const primaryRailRef = useRef<HTMLElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const reviewRef = useRef<HTMLElement | null>(null);
  const logsRef = useRef<HTMLElement | null>(null);
  const notificationsRef = useRef<HTMLElement | null>(null);
  const alertsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const statusBarRef = useRef<HTMLElement | null>(null);

  const sortedTasks = useMemo(
    () =>
      tasks
        .map((item, idx) => ({ item, idx }))
        .sort((a, b) => {
          const diff = TASK_STATUS_PRIORITY[a.item.status] - TASK_STATUS_PRIORITY[b.item.status];
          return diff !== 0 ? diff : a.idx - b.idx;
        })
        .map(({ item }) => item),
    [tasks],
  );

  const effectivePendingCount = useMemo(
    () =>
      typeof pendingApprovalCount === "number"
        ? pendingApprovalCount
        : tasks.filter((t) => t.status === "needs_approval").length,
    [pendingApprovalCount, tasks],
  );

  const runningCount = useMemo(
    () => tasks.filter((t) => t.status === "running").length,
    [tasks],
  );

  // Bosun mini glyph — honest projection of shell-level signals: transport
  // reachability, real agent-loop runs (30s probe), and sidebar task states.
  // Absence renders nothing rather than a false "idle".
  const liveRunCount = useMemo(
    () => agentRuns?.filter((r) => r.live && !r.ended).length ?? 0,
    [agentRuns],
  );
  const statusBarCompanion: CompanionState | null = useMemo(() => {
    if (runtimeHealth === "unreachable") return "offline";
    const liveRuns = (agentRuns ?? []).filter((r) => r.live && !r.ended);
    if (liveRuns.some((r) => r.status === "awaiting_approval" || r.pendingApproval)) return "awaiting_approval";
    if (liveRuns.some((r) => r.status === "executing_tool")) return "executing";
    if (liveRuns.some((r) => r.status === "planning")) return "planning";
    if (tasks.some((t) => t.status === "needs_approval")) return "awaiting_approval";
    if (runningCount > 0 || liveRuns.length > 0) return "running";
    return null;
  }, [runtimeHealth, agentRuns, tasks, runningCount]);

  const isNotificationsOpen = controlledNotificationsOpen ?? uncontrolledNotificationsOpen;
  const setNotificationsOpen = useCallback(
    (next: boolean) => {
      if (controlledNotificationsOpen === undefined) setUncontrolledNotificationsOpen(next);
      onToggleNotifications?.(next);
    },
    [controlledNotificationsOpen, onToggleNotifications],
  );

  const closeNotifications = useCallback(() => {
    // Return focus to the Alerts trigger when it sat inside the drawer —
    // navigation closes (onOpenTarget) keep their destination focus.
    const active = document.activeElement;
    setNotificationsOpen(false);
    if (active instanceof Node && notificationsRef.current?.contains(active)) {
      alertsTriggerRef.current?.focus();
    }
  }, [setNotificationsOpen]);

  const unreadNotificationCount = useMemo(
    () => notifications.reduce((count, n) => (n.read ? count : count + 1), 0),
    [notifications],
  );

  // Notification center feeds — every push records a real observed event.
  // Runtime health: notify on transitions into/out of bad states; a normal
  // boot resolving checking→ok is not an event worth a notification.
  const prevHealthRef = useRef<RuntimeHealthState>("checking");
  useEffect(() => {
    const prev = prevHealthRef.current;
    prevHealthRef.current = runtimeHealth;
    if (runtimeHealth === prev || runtimeHealth === "checking") return;
    if (prev === "checking" && runtimeHealth === "ok") return;
    if (runtimeHealth === "unreachable") {
      pushNotification({
        kind: "error",
        title: "Local runtime unreachable",
        detail: "Actions that need the runtime are read-only.",
        target: { type: "view", view: "operations" },
      });
    } else if (runtimeHealth === "degraded") {
      pushNotification({
        kind: "system",
        title: "Runtime degraded",
        detail: "Runtime is reachable but the database check failed.",
        target: { type: "view", view: "operations" },
      });
    } else if (runtimeHealth === "ok" && (prev === "unreachable" || prev === "degraded")) {
      pushNotification({
        kind: "success",
        title: "Runtime recovered",
        detail: "Local runtime is healthy again.",
      });
    }
  }, [runtimeHealth]);

  // API errors: identical signature within 60s is deduped, and a systemic
  // failure (e.g. every endpoint 401ing) produces ONE wake per status — the
  // unread item stands while affected endpoints accumulate for the next wake.
  const lastNotifiedApiErrorRef = useRef<{ signature: string; at: number } | null>(null);
  const apiErrorPathsRef = useRef(new Map<string, Set<string>>());
  useEffect(() => {
    if (!lastApiError) return;
    const signature = `${lastApiError.path}:${lastApiError.status}:${lastApiError.kind}`;
    const groupKey = `api-${lastApiError.status || lastApiError.kind}`;
    const now = Date.now();
    const prev = lastNotifiedApiErrorRef.current;
    if (prev && prev.signature === signature && now - prev.at < 60_000) return;
    const paths = apiErrorPathsRef.current.get(groupKey) ?? new Set<string>();
    paths.add(lastApiError.path);
    apiErrorPathsRef.current.set(groupKey, paths);
    if (hasUnreadNotificationGroup(groupKey)) return;
    lastNotifiedApiErrorRef.current = { signature, at: now };
    const { sentence } = describeApiFailure(lastApiError);
    const count = paths.size;
    pushNotification({
      kind: "error",
      title: lastApiError.status
        ? `API requests failing — HTTP ${lastApiError.status}`
        : `API request failed — ${lastApiError.kind}`,
      detail: `${sentence} · ${count} endpoint${count === 1 ? "" : "s"} affected · latest ${lastApiError.path}`,
      group: groupKey,
    });
    paths.clear();
  }, [lastApiError]);

  // Approval queue growth: notify on increases only; the initial mount value
  // is the baseline, not an event.
  const prevPendingRef = useRef<number | null>(null);
  useEffect(() => {
    if (prevPendingRef.current === null) {
      prevPendingRef.current = effectivePendingCount;
      return;
    }
    if (effectivePendingCount > prevPendingRef.current) {
      const added = effectivePendingCount - prevPendingRef.current;
      // U9 — one wake per need: while the approvals notification is unread,
      // additional gates queue silently (the unread count still reflects them).
      if (!hasUnreadNotificationGroup("approvals")) {
        pushNotification({
          kind: "approval",
          title: `${added} new approval${added === 1 ? "" : "s"} waiting`,
          detail: `${effectivePendingCount} P-10 gate${effectivePendingCount === 1 ? "" : "s"} pending a human decision.`,
          target: { type: "approvals" },
          group: "approvals",
        });
      }
    }
    prevPendingRef.current = effectivePendingCount;
  }, [effectivePendingCount]);

  // Session completions — U9: multi-agent completions batch into a single
  // wake; a second batch never stacks while the first is unread.
  const prevDoneIdsRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    const doneIds = new Set(tasks.filter((t) => t.status === "done").map((t) => t.id));
    const prev = prevDoneIdsRef.current;
    prevDoneIdsRef.current = doneIds;
    if (prev === null) return; // mount baseline is not an event
    const newlyDone = doneIds.size - [...prev].filter((id) => doneIds.has(id)).length;
    if (newlyDone <= 0) return;
    if (hasUnreadNotificationGroup("session-completions")) return;
    pushNotification({
      kind: "success",
      title: `${newlyDone} session${newlyDone === 1 ? "" : "s"} completed`,
      detail: "Finished runs are in the Done group of the task queue.",
      target: { type: "view", view: "ide" },
      group: "session-completions",
    });
  }, [tasks]);

  const setLogsOpen = useCallback(
    (next: boolean) => {
      if (controlledLogsOpen === undefined) setUncontrolledLogsOpen(next);
      onToggleLogsDrawer?.(next);
    },
    [controlledLogsOpen, onToggleLogsDrawer],
  );

  const handleTabChange = useCallback(
    (value: string) => {
      const nextTab = value as LogsDrawerTab;
      if (controlledLogsTab === undefined) setUncontrolledLogsTab(nextTab);
      onSelectLogsTab?.(nextTab);
    },
    [controlledLogsTab, onSelectLogsTab],
  );

  const shouldRenderViewNav = !effectiveMobileCompanion && !hideSidebar;
  const shouldRenderSidebar = shouldRenderViewNav && activeSection !== "record";

  // Paper 08.1: no free-text terminal on mobile — buttons never shells.
  const visibleLogsTabs: readonly LogsDrawerTab[] = effectiveMobileCompanion
    ? ["logs", "network"]
    : ["logs", "terminal", "network"];
  const effectiveLogsTab: LogsDrawerTab =
    effectiveMobileCompanion && currentLogsTab === "terminal" ? "logs" : currentLogsTab;

  const resolvedSidebarLabel =
    contextSidebarLabel ??
    (activeSection === "tasks" ? "Runs" : activeSection === "files" ? "Files" : activeSection === "record" ? "Evidence" : "Settings");

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"]:not([aria-modal="false"])')) return;
      if (event.key === "F6") {
        event.preventDefault();
        const slots = [
          {
            target: sidebarRef.current ?? primaryRailRef.current,
            contains: (el: Element | null) =>
              Boolean(el && (primaryRailRef.current?.contains(el) || sidebarRef.current?.contains(el))),
          },
          { target: mainRef.current, contains: (el: Element | null) => Boolean(el && mainRef.current?.contains(el)) },
          ...(reviewDrawerOpen && reviewRef.current
            ? [{ target: reviewRef.current, contains: (el: Element | null) => Boolean(el && reviewRef.current?.contains(el)) }]
            : []),
          ...(isLogsOpen && logsRef.current
            ? [{ target: logsRef.current, contains: (el: Element | null) => Boolean(el && logsRef.current?.contains(el)) }]
            : []),
          ...(isNotificationsOpen && notificationsRef.current
            ? [{ target: notificationsRef.current, contains: (el: Element | null) => Boolean(el && notificationsRef.current?.contains(el)) }]
            : []),
          { target: statusBarRef.current, contains: (el: Element | null) => Boolean(el && statusBarRef.current?.contains(el)) },
        ].filter((s) => s.target !== null);
        if (slots.length === 0) return;
        const idx = slots.findIndex((s) => s.contains(document.activeElement));
        const nextIdx =
          idx === -1
            ? event.shiftKey ? slots.length - 1 : 0
            : event.shiftKey ? (idx - 1 + slots.length) % slots.length : (idx + 1) % slots.length;
        slots[nextIdx]?.target?.focus();
        return;
      }

      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const lowerKey = event.key.toLowerCase();
      if (event.shiftKey && lowerKey === "r") {
        if (isDesktopApp) {
          event.preventDefault();
          onSelectSection("record");
        }
        return;
      }
      if (event.shiftKey && lowerKey === "a") {
        if (effectivePendingCount > 0 && onJumpToApprovalHeading) {
          event.preventDefault();
          onJumpToApprovalHeading();
        }
        return;
      }
      if (event.shiftKey && lowerKey === "o") {
        if (onOpenFleetOverlay) {
          event.preventDefault();
          onOpenFleetOverlay();
        }
        return;
      }
      if (event.shiftKey) return;
      if (event.key === "1") {
        event.preventDefault();
        (sidebarRef.current ?? primaryRailRef.current)?.focus();
      } else if (event.key === "2") {
        event.preventDefault();
        mainRef.current?.focus();
      } else if (event.key === "3" && reviewDrawerOpen && reviewRef.current) {
        event.preventDefault();
        reviewRef.current.focus();
      } else if (lowerKey === "j") {
        event.preventDefault();
        setLogsOpen(!isLogsOpen);
      } else if (lowerKey === "k" && onOpenCommandPalette) {
        event.preventDefault();
        onOpenCommandPalette();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    effectivePendingCount, isDesktopApp, isLogsOpen, isNotificationsOpen, onJumpToApprovalHeading,
    onOpenCommandPalette, onOpenFleetOverlay, onSelectSection, reviewDrawerOpen, setLogsOpen,
  ]);

  // Secondary status-bar context — folds into the "Status" popover under
  // 1100px so the bar never collides with the egress chip.
  const statusContextItems = (
    <>
      {workspaceBranch ? (
        <span className="truncate font-mono text-fg-muted">
          <span aria-hidden="true" className="me-1">⎇</span>
          <code dir="ltr" className="unicode-bidi-isolate">{workspaceBranch}</code>
        </span>
      ) : null}
      {activeModelLabel ? (
        <span className="truncate font-mono text-fg-muted">
          {/^(local|cloud)\b/i.test(activeModelLabel)
            ? ""
            : egress.mode === "connected_warning" || offlineSetting === false
              ? "Model · "
              : "Local · "}
          <code dir="ltr" className="unicode-bidi-isolate">{activeModelLabel}</code>
        </span>
      ) : null}
      {typeof recordSeqLatest === "number" && recordSeqLatest > 0 ? (
        <button
          type="button"
          onClick={() => onOpenRecord?.(recordSeqLatest)}
          title="Open this record in Evidence"
          className="rounded-xs px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-fg-dim hover:bg-surface-elevated hover:text-fg"
        >
          {`Record #${recordSeqLatest}`}
        </button>
      ) : null}
      <button
        type="button"
        onClick={() => {
          refreshChain();
          onOpenRecord?.();
        }}
        title="Re-verify the SHA-256 receipt chain and open it in Evidence"
        className={`rounded-xs px-1.5 py-0.5 font-mono text-[11px] hover:bg-surface-elevated ${
          chainState === "broken"
            ? "text-danger"
            : chainState === "verified"
              ? "text-ok"
              : chainState === "unreachable"
                ? "text-warning"
                : "text-fg-muted"
        }`}
      >
        {`chain ${
          chainState === "idle" ? "not checked" : chainState
        }`}
      </button>
      {vaultStatus ? (
        <span
          className={`flex shrink-0 items-center gap-1.5 font-mono text-[11px] ${
            vaultStatus.closed ? "text-danger" : "text-fg-muted"
          }`}
          title={
            vaultStatus.closed
              ? "Vault connection closed — secrets unavailable"
              : `Secret vault · ${vaultStatus.encryption} · ${vaultStatus.journalMode.toUpperCase()} journal` +
                (vaultStatus.latestUpdateAt ? ` · last write ${vaultStatus.latestUpdateAt}` : "")
          }
        >
          <span
            aria-hidden="true"
            className={`inline-block h-1.5 w-1.5 rounded-full ${vaultStatus.closed ? "bg-danger" : "bg-ok"}`}
          />
          {vaultStatus.closed
            ? "vault sealed"
            : `vault ${vaultStatus.secretsCount} secret${vaultStatus.secretsCount === 1 ? "" : "s"}`}
        </span>
      ) : null}
      {runningCount > 0 ? (
        <button
          type="button"
          onClick={() => onOpenFleetOverlay?.()}
          title={`${runningCount} run${runningCount === 1 ? "" : "s"} running — open the fleet overlay (⌘⇧O)`}
          className="rounded-xs px-1.5 py-0.5 font-mono text-[11px] text-fg-muted hover:bg-surface-elevated hover:text-fg"
        >
          {`${runningCount} running`}
        </button>
      ) : null}
      {liveRunCount > 0 ? (
        <span className="font-mono text-[11px] text-fg-muted" title="Active agent-loop runs">
          {`${liveRunCount} live`}
        </span>
      ) : null}
    </>
  );

  const renderLogsTabBody = (tab: LogsDrawerTab): React.ReactNode => {
    if (isTabMap(logsDrawerContent) && logsDrawerContent[tab] !== undefined) {
      return logsDrawerContent[tab];
    }
    if (!isTabMap(logsDrawerContent) && logsDrawerContent !== undefined && tab === currentLogsTab) {
      return logsDrawerContent;
    }
    if (tab === "logs") {
      return (
        <div className="font-mono text-xs text-fg-muted">
          [loopback] Seatbelt workspace isolation active · awaiting stream events.
        </div>
      );
    }
    if (tab === "terminal") {
      return (
        <div className="font-mono text-xs text-fg-muted">
          Sandboxed workspace shell (<code dir="ltr" className="unicode-bidi-isolate">/v1/terminal/exec</code>) ready.
        </div>
      );
    }
    return (
      <div className="font-mono text-xs text-fg-muted">
        Egress monitor mode: <code dir="ltr" className="unicode-bidi-isolate">{egress.mode}</code>
      </div>
    );
  };

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-canvas text-fg">
      <DesktopTitleBar
        workspaceName={workspaceName}
        workspaceBranch={workspaceBranch}
        pendingGates={effectivePendingCount}
      />
      <div className="flex items-center gap-2">
        <a
          href="#kw-main-workspace"
          onClick={(e) => {
            e.preventDefault();
            mainRef.current?.focus();
          }}
          className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-popover focus:rounded-sm focus:border focus:border-border-focus focus:bg-surface-elevated focus:px-3 focus:py-1.5 focus:text-xs focus:font-semibold focus:text-fg"
        >
          Skip to Agent workspace
        </a>
        {effectivePendingCount > 0 ? (
          <button
            type="button"
            onClick={() => onJumpToApprovalHeading?.()}
            className="sr-only focus:not-sr-only focus:fixed focus:start-48 focus:top-2 focus:z-popover focus:rounded-sm focus:border focus:border-ochre focus:bg-surface-elevated focus:px-3 focus:py-1.5 focus:text-xs focus:font-semibold focus:text-ochre"
          >
            {`Jump to pending approval (${effectivePendingCount})`}
          </button>
        ) : null}
      </div>

      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
        data-testid="shell-polite-announcer"
      >
        {politeAnnouncement}
      </div>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {!effectiveMobileCompanion ? (
          <nav
            ref={primaryRailRef}
            aria-label="Primary navigation"
            tabIndex={-1}
            data-programmatic-focus="true"
            className="flex w-rail shrink-0 flex-col items-center justify-between border-e border-border bg-chrome py-2"
          >
            <div className="flex w-full flex-col items-center gap-1.5">
              <div className="mb-0.5 flex h-9 w-9 items-center justify-center rounded-sm text-fg">
                <BrandMark size={20} showWordmark={false} />
              </div>
              {RAIL_ITEMS.map((item) => {
                const isActive = activeSection === item.section;
                const showBadge = item.section === "tasks" && effectivePendingCount > 0;
                return (
                  <button
                    key={item.section}
                    type="button"
                    aria-label={
                      showBadge
                        ? `${item.label} — ${effectivePendingCount} pending gate${effectivePendingCount === 1 ? "" : "s"}`
                        : item.label
                    }
                    aria-current={isActive ? "page" : undefined}
                    title={item.label}
                    onClick={() => onSelectSection(item.section)}
                    className={`relative flex h-9 w-9 items-center justify-center rounded-xs border-s-2 transition-colors duration-fast ease-state ${
                      isActive
                        ? "border-s-accent text-accent"
                        : "border-s-transparent text-fg-muted hover:bg-surface-elevated hover:text-fg"
                    }`}
                  >
                    <span aria-hidden="true" className="font-mono text-sm leading-none">{item.glyph}</span>
                    {showBadge ? (
                      <span
                        aria-hidden="true"
                        className="absolute -end-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-ochre px-1 font-mono text-[11px] font-[640] leading-none text-ochre-ink"
                      >
                        {effectivePendingCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            {onOpenCommandPalette ? (
              <button
                type="button"
                aria-label="Open command palette"
                title="Command palette (⌘K)"
                onClick={onOpenCommandPalette}
                className="flex h-8 w-8 items-center justify-center rounded-sm border border-border-control/60 bg-surface text-fg-muted hover:border-fg-muted hover:text-fg"
              >
                <span aria-hidden="true" className="font-mono text-[11px]">⌘K</span>
              </button>
            ) : null}
          </nav>
        ) : null}

        {(shouldRenderViewNav && viewNavContent) || shouldRenderSidebar ? (
          <aside
            ref={sidebarRef}
            aria-label={resolvedSidebarLabel}
            tabIndex={-1}
            data-programmatic-focus="true"
            className="flex w-sidebar shrink-0 flex-col overflow-hidden border-e border-border bg-chrome"
          >
            {sidebarHeader}
            {viewNavContent}
            {shouldRenderSidebar ? (
              contextSidebarContent !== undefined ? (
                contextSidebarContent
              ) : (
                <div className="flex h-full flex-col overflow-hidden">
                  <div className="min-h-0 flex-1">
                    <TasksQueueList
                      tasks={sortedTasks}
                      activeTaskId={activeTaskId}
                      onSelectTask={onSelectTask}
                      onNewTask={onNewTask}
                    />
                  </div>
                  {agents.length > 0 ? (
                    <AgentsRailList agents={agents} onSelectAgent={onSelectAgent} />
                  ) : null}
                </div>
              )
            ) : null}
          </aside>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {!effectiveMobileCompanion && workspaceHeader ? workspaceHeader : null}
          {(runtimeHealth === "unreachable" || runtimeHealth === "degraded") ? (
            <div
              role={runtimeHealth === "unreachable" ? "alert" : "status"}
              data-testid="runtime-degraded-banner"
              className={`flex shrink-0 items-center justify-between gap-3 border-b px-3 py-2 text-xs ${
                runtimeHealth === "unreachable"
                  ? "border-danger/40 bg-danger-subtle text-danger"
                  : "border-warning/40 bg-warning-subtle text-warning"
              }`}
            >
              <p>
                {runtimeHealth === "unreachable"
                  ? "Local runtime unreachable — history, receipts, and audit views stay readable; anything that needs the runtime is disabled until it responds."
                  : "Runtime degraded — the database check failed; writes and agent runs may fail until it recovers."}
              </p>
              <Button size="sm" variant="secondary" onClick={recheckRuntime}>
                Re-check
              </Button>
            </div>
          ) : null}
          <main
            id="kw-main-workspace"
            ref={mainRef}
            aria-label={mainAriaLabel}
            tabIndex={-1}
            data-programmatic-focus="true"
            className="min-h-0 flex-1 overflow-y-auto bg-canvas"
          >
            {children}
          </main>

          {isLogsOpen ? (
            <section
              ref={logsRef}
              aria-label="Logs and terminal"
              tabIndex={-1}
              data-programmatic-focus="true"
              className="flex h-[300px] shrink-0 flex-col border-t border-border-strong bg-chrome"
            >
              <Tabs.Root value={effectiveLogsTab} onValueChange={handleTabChange} className="flex min-h-0 flex-1 flex-col">
                <div className="flex items-center justify-between border-b border-border px-3 py-1">
                  <Tabs.List aria-label="Workspace output tabs" className="flex items-center gap-1">
                    {visibleLogsTabs.map((tab) => (
                      <Tabs.Trigger
                        key={tab}
                        value={tab}
                        className="rounded-xs px-2.5 py-1 text-xs font-medium capitalize text-fg-muted data-[state=active]:bg-surface-elevated data-[state=active]:text-fg"
                      >
                        {tab}
                      </Tabs.Trigger>
                    ))}
                  </Tabs.List>
                  <Button size="sm" variant="ghost" aria-label="Close logs drawer" onClick={() => setLogsOpen(false)}>
                    Close
                  </Button>
                </div>
                {visibleLogsTabs.map((tab) => (
                  <Tabs.Content key={tab} value={tab} className="min-h-0 flex-1 overflow-y-auto bg-code p-3">
                    {renderLogsTabBody(tab)}
                  </Tabs.Content>
                ))}
              </Tabs.Root>
            </section>
          ) : null}
        </div>

        {!effectiveMobileCompanion && reviewDrawerOpen ? (
          <aside
            ref={reviewRef}
            aria-label={reviewDrawerTitle}
            tabIndex={-1}
            data-programmatic-focus="true"
            className={`flex w-review shrink-0 flex-col overflow-hidden border-s border-border bg-surface ${
              overlayPanels ? "absolute inset-y-0 end-0 z-overlay max-w-[85vw] shadow-modal" : ""
            }`}
          >
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
              <span className="text-xs font-semibold text-fg">{reviewDrawerTitle}</span>
              {onToggleReviewDrawer ? (
                <Button size="sm" variant="ghost" aria-label="Close review drawer" onClick={() => onToggleReviewDrawer(false)}>
                  Close
                </Button>
              ) : null}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">{reviewDrawerContent}</div>
          </aside>
        ) : null}

        {isNotificationsOpen ? (
          <aside
            ref={notificationsRef}
            aria-label="Notification center"
            tabIndex={-1}
            data-programmatic-focus="true"
            className={
              effectiveMobileCompanion
                ? "absolute inset-0 z-overlay flex justify-end bg-black/60 shadow-modal focus:outline-none"
                : overlayPanels
                  ? "absolute inset-y-0 end-0 z-overlay flex shadow-modal focus:outline-none"
                  : "contents"
            }
            onClick={effectiveMobileCompanion ? (e) => { if (e.target === e.currentTarget) closeNotifications(); } : undefined}
          >
            <NotificationCenterDrawer
              onClose={closeNotifications}
              onOpenTarget={(target) => {
                setNotificationsOpen(false);
                onOpenNotificationTarget?.(target);
              }}
            />
          </aside>
        ) : null}
      </div>

      {effectiveMobileCompanion ? (
        <nav aria-label="Companion navigation" className="grid grid-cols-5 gap-1 border-t border-border bg-chrome px-2 py-1">
          {(
            [
              { tab: "approvals", label: "Approvals", section: "tasks" as RailSection },
              { tab: "tasks", label: "Runs", section: "tasks" as RailSection },
              { tab: "record", label: "Evidence", section: "record" as RailSection },
              { tab: "status", label: "Status", section: "settings" as RailSection },
            ] as const
          ).map((item) => {
            const isCurrent = activeCompanionTab === item.tab;
            return (
              <button
                key={item.tab}
                type="button"
                aria-current={isCurrent ? "page" : undefined}
                onClick={() => {
                  onSelectCompanionTab?.(item.tab);
                  onSelectSection(item.section);
                  if (item.tab === "approvals") onJumpToApprovalHeading?.();
                }}
                aria-label={
                  item.tab === "approvals" && effectivePendingCount > 0
                    ? `${item.label} — ${effectivePendingCount} pending gate${effectivePendingCount === 1 ? "" : "s"}`
                    : item.label
                }
                className={`kw-underline flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xs px-2 text-xs ${
                  isCurrent ? "font-semibold text-accent" : "font-medium text-fg-muted hover:bg-surface-elevated hover:text-fg"
                }`}
              >
                <span>{item.label}</span>
                {item.tab === "approvals" && effectivePendingCount > 0 ? (
                  <span aria-hidden="true" className="rounded-full bg-ochre px-1.5 py-0.5 font-mono text-[11px] font-[640] leading-none text-ochre-ink">
                    {effectivePendingCount}
                  </span>
                ) : null}
              </button>
            );
          })}
          <button
            type="button"
            ref={alertsTriggerRef}
            aria-expanded={isNotificationsOpen}
            aria-controls="keelway-notification-center"
            aria-label={
              unreadNotificationCount > 0
                ? `Alerts — ${unreadNotificationCount} unread`
                : "Alerts"
            }
            onClick={() => setNotificationsOpen(!isNotificationsOpen)}
            className={`kw-underline flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xs px-2 text-xs font-medium ${
              isNotificationsOpen ? "text-accent" : "text-fg-muted hover:bg-surface-elevated hover:text-fg"
            }`}
          >
            <span>Alerts</span>
            {unreadNotificationCount > 0 ? (
              <span aria-hidden="true" className="rounded-full bg-ochre px-1.5 py-0.5 font-mono text-[11px] font-[640] leading-none text-ochre-ink">
                {unreadNotificationCount}
              </span>
            ) : null}
          </button>
        </nav>
      ) : null}

      {!effectiveMobileCompanion ? (
      <footer
        id="keelway-status-bar"
        ref={statusBarRef}
        role="contentinfo"
        aria-label="Workspace status bar"
        tabIndex={-1}
        data-programmatic-focus="true"
        className="flex h-statusbar min-h-statusbar shrink-0 items-center justify-between gap-3 border-t border-border bg-chrome px-3 text-[11px] leading-none"
      >
        <div className="flex min-w-0 items-center gap-3">
          {effectivePendingCount > 0 ? (
            <button
              type="button"
              onClick={() => onJumpToApprovalHeading?.()}
              title="P-10 gates pending a human decision — open the queue"
              className="flex shrink-0 items-center gap-1.5 rounded-xs px-1.5 py-0.5 font-mono text-[11px] font-medium text-warning hover:bg-surface-elevated"
            >
              <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-warning" />
              {`${effectivePendingCount} gate${effectivePendingCount === 1 ? "" : "s"}`}
            </button>
          ) : null}
          <span
            className="flex shrink-0 items-center gap-1.5"
            title={
              runtimeHealth === "unreachable"
                ? "Local runtime unreachable — actions that need it are read-only"
                : runtimeHealth === "degraded"
                  ? "Runtime reachable but database check failed"
                  : runtimeHealth === "checking"
                    ? "Checking runtime…"
                    : "Local runtime healthy"
            }
          >
            <span
              aria-hidden="true"
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                runtimeHealth === "ok"
                  ? "bg-ok"
                  : runtimeHealth === "degraded"
                    ? "bg-warning"
                    : runtimeHealth === "unreachable"
                      ? "bg-danger"
                      : "bg-fg-dim"
              }`}
            />
            <span
              className={`font-mono text-[11px] ${
                runtimeHealth === "unreachable"
                  ? "text-danger"
                  : runtimeHealth === "degraded"
                    ? "text-warning"
                    : "text-fg-muted"
              }`}
            >
              {runtimeHealth === "checking"
                ? "runtime …"
                : runtimeHealth === "unreachable"
                  ? "runtime unreachable"
                  : runtimeHealth === "degraded"
                    ? "runtime degraded"
                    : "runtime ok"}
            </span>
          </span>
          {overlayPanels ? (
            <Popover.Root>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  aria-label="Workspace status details"
                  title="Branch, model, record, chain, and vault status"
                  className="rounded-xs px-1.5 py-0.5 font-mono text-[11px] text-fg-muted hover:bg-surface-elevated hover:text-fg"
                >
                  Status
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  side="top"
                  align="start"
                  sideOffset={6}
                  aria-label="Workspace status"
                  className="z-popover w-72 rounded-md border border-border-strong bg-surface p-3 text-fg shadow-popover"
                >
                  <div className="flex flex-col items-start gap-2">{statusContextItems}</div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          ) : (
            statusContextItems
          )}
          {statusBarCompanion ? (
            <span
              className="flex items-center gap-1"
              title={`Bosun — ${COMPANION_LABEL[statusBarCompanion]}`}
            >
              <span
                aria-hidden="true"
                data-testid="statusbar-bosun-glyph"
                data-state={statusBarCompanion}
                className={`bosun-ascii--${motionClass(statusBarCompanion)} font-mono text-[11px] leading-none`}
              >
                {bosunGlyph(statusBarCompanion)}
              </span>
              <span className="sr-only">{`Bosun: ${COMPANION_LABEL[statusBarCompanion]}`}</span>
            </span>
          ) : null}
          <button
            type="button"
            ref={alertsTriggerRef}
            aria-expanded={isNotificationsOpen}
            aria-controls="keelway-notification-center"
            onClick={() => setNotificationsOpen(!isNotificationsOpen)}
            className="flex items-center gap-1 rounded-xs px-1.5 py-0.5 font-mono text-[11px] text-fg-muted hover:bg-surface-elevated hover:text-fg"
          >
            Alerts
            {unreadNotificationCount > 0 ? (
              <span
                aria-hidden="true"
                className="rounded-full bg-ochre px-1 py-px font-mono text-[11px] font-[640] leading-none text-ochre-ink"
              >
                {unreadNotificationCount}
              </span>
            ) : null}
            <span className="sr-only">
              {unreadNotificationCount > 0
                ? `Notifications, ${unreadNotificationCount} unread`
                : "Notifications"}
            </span>
          </button>
          <button
            type="button"
            aria-expanded={isLogsOpen}
            onClick={() => setLogsOpen(!isLogsOpen)}
            className="rounded-xs px-1.5 py-0.5 font-mono text-[11px] text-fg-muted hover:bg-surface-elevated hover:text-fg"
          >
            Logs (⌘J)
          </button>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onOpenCommandPalette ? (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="Command palette (⌘K)"
              aria-label="Command palette"
              className="rounded-xs px-1.5 py-0.5 font-mono text-[11px] text-fg-muted hover:bg-surface-elevated hover:text-fg"
            >
              ⌘K
            </button>
          ) : null}
          <StatusBarEgress
            egress={egress}
            offlineSetting={offlineSetting}
            deployPending={deployPending}
            fallbackResponseCount={fallbackResponseCount}
            apiError={lastApiError}
            onSwitchToLocalModel={onSwitchToLocalModel}
            onGoOffline={onGoOffline}
          />
        </div>
      </footer>
      ) : null}
    </div>
  );
}
