import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PlatformSidebarHeader } from "@/components/platform/PlatformSidebarHeader";
import { GoldenThreadJourneyBar, isGoldenThreadScopedView } from "@/components/platform/GoldenThreadJourneyBar";
import { PLATFORM_VIEWS, PlatformViewList } from "@/components/platform/PlatformViewList";
import { useUnifiedPlatformState } from "@/components/platform/useUnifiedPlatformState";
import { CommandPalette, type CommandPaletteSettingItem } from "@/components/shell/CommandPalette";
import { AgentsRailList, DevAppShell, type CompanionTab, type LogsDrawerTab, type RuntimeHealthState } from "@/components/shell/DevAppShell";
import { FleetOverlay } from "@/components/shell/FleetOverlay";
import { ToastViewport } from "@/components/shell/ToastViewport";
import { OnboardingModal } from "@/components/shell/OnboardingModal";
import {
  FilesExplorerSidebar, type FilesExplorerSidebarProps,
} from "@/components/screens/FilesExplorerSidebar";
import type { FilesNavigationTarget } from "@/components/screens/FilesWorkspace";
import { P10ApprovalCard } from "@/components/screens/P10ApprovalCard";
import {
  applyContrastToDocument, applyDensityToDocument, applyLocaleToDocument, applyReduceMotionToDocument, applyThemeToDocument,
  isEditableKeyboardTarget, SettingsSubNav,
} from "@/components/screens/settings/navigation";
import { CURRENT_PROMPT_VERSION, isRuleDrifted } from "@/components/screens/settings/rules";
import {
  buildLogsDrawerTabPanels, ReviewChangesContent, type TerminalExecEntry,
} from "@/components/screens/TasksDrawers";
import {
  connectStudioWebSocket, createApprovalRule, execSandboxTerminal, fetchAirGapAudit,
  fetchApprovalRules, fetchAuditEntries, fetchCodebaseSymbols,
  fetchFilesTree, fetchOpenCoreWeights, fetchStudioDiff, fetchWorkspaceRegistry, toggleAirGap,
} from "@/lib/api";
import { listAgentRuns, runSummaryToTaskItem } from "@/lib/agentLoopApi";
import { getFallbackDiffHunks } from "@/lib/apiFallbacks";
import { applyRouteToUrl, consoleDocumentTitle } from "@/lib/routing";
import {
  destinationForRoute, frozenViewsEnabled, isFrozenView, type ConsoleDestinationId,
} from "@/lib/console";
import { installGlobalDiagnostics, recordDiagnostic } from "@/lib/diagnostics";
import { publishAirGapState, subscribeCrossTabState } from "@/lib/crossTabSync";
import { ShellErrorFallback, ViewErrorBoundary } from "@/components/shell/ViewErrorBoundary";
import { BrandLoader } from "@/components/ui/BrandLoader";
import { SurfaceState } from "@/components/ui/StateKit";
import { Button } from "@/components/ui/Button";
import { OperatorHelpCenter } from "@/components/platform/OperatorHelpCenter";
import { pushToast } from "@/lib/toasts";
import type { NotificationTarget } from "@/lib/notifications";
import {
  buildApprovalReceipt, buildPaletteModelsAndSettings,
  INITIAL_PROPOSALS, INITIAL_TASKS,
  mergeFocusedDiffHunks, readInitialUrlState, resolveMainAriaLabel,
} from "@/lib/appStateHelpers";
import { isKnownAgentId } from "@/lib/customAgents";
import { isKnownWorkspaceId } from "@/lib/workspaceLinks";
import type { TaskQueueFilters } from "@/components/screens/TaskQueueView";
import type {
  CodeSymbolItem, ContrastMode, DensityMode, EgressTelemetryState, FileDiffHunk, LocaleCode,
  OpenCoreWeightItem, P10ApprovalDecisionPayload, P10ApprovalReceipt, P10DecisionSubmitMeta, P10ScopedRuleSpec,
  PlatformViewId, RailSection, ApprovalRuleItem, SettingsSubSection, SidebarTaskItem, TaskStatus, ThemeMode,
  WorkspaceFileNode,
} from "@/lib/types";

const TasksWorkspace = lazy(() =>
  import("@/components/screens/TasksWorkspace").then((m) => ({ default: m.TasksWorkspace })),
);
const TaskQueueView = lazy(() =>
  import("@/components/screens/TaskQueueView").then((m) => ({ default: m.TaskQueueView })),
);
const ApprovalQueueView = lazy(() =>
  import("@/components/screens/ApprovalQueueView").then((m) => ({ default: m.ApprovalQueueView })),
);
const HomeOverviewView = lazy(() =>
  import("@/components/screens/HomeOverviewView").then((m) => ({ default: m.HomeOverviewView })),
);
const ChatWorkspaceView = lazy(() =>
  import("@/components/screens/ChatWorkspaceView").then((m) => ({ default: m.ChatWorkspaceView })),
);
const FilesWorkspace = lazy(() =>
  import("@/components/screens/FilesWorkspace").then((m) => ({ default: m.FilesWorkspace })),
);
const EvidenceWorkspace = lazy(() =>
  import("@/components/screens/EvidenceWorkspace").then((m) => ({ default: m.EvidenceWorkspace })),
);
const SettingsWorkspace = lazy(() =>
  import("@/components/screens/SettingsWorkspace").then((m) => ({ default: m.SettingsWorkspace })),
);

/** Render-time fault injector — armed only via the `__KEELWAY_FAULT_VIEW__`
 *  test/CDP global; never triggered by shipping code paths. */
function FaultThrower({ view }: { view: string }): never {
  throw new Error(`Injected render fault for view "${view}"`);
}

const lazyScreenFallback = <BrandLoader motion="assemble" />;

// Sentinel for "New agent run" draft state: no real task bound, so the
// workspace renders the composer instead of a run detail. Never serialized
// to ?task= and never matched against /v1/agent/runs ids.
const NEW_RUN_DRAFT_ID = "__new_run__";

export interface AppProps {
  initialSection?: RailSection;
  initialSettingsSubSection?: SettingsSubSection;
  initialOnboardingOpen?: boolean;
  isDesktopApp?: boolean;
  isMobileCompanion?: boolean;
}

export function App({
  initialSection,
  initialSettingsSubSection,
  initialOnboardingOpen,
  isDesktopApp = false,
  isMobileCompanion,
}: AppProps): React.JSX.Element {
  const urlInit = useMemo(() => readInitialUrlState(), []);

  const [activeSection, setActiveSection] = useState<RailSection>(
    initialSection ?? urlInit.section ?? "tasks",
  );
  const [settingsSubSection, setSettingsSubSection] = useState<SettingsSubSection>(
    initialSettingsSubSection ?? urlInit.settings ?? "permissions",
  );
  const [companionTab, setCompanionTab] = useState<CompanionTab>("tasks");
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(max-width: 767px)").matches
      : false,
  );
  const effectiveMobileCompanion = isMobileCompanion ?? (urlInit.companion || isNarrowViewport);
  const [runtimeHealth, setRuntimeHealth] = useState<RuntimeHealthState>("checking");
  const runtimeOffline = runtimeHealth === "unreachable";

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(max-width: 767px)");
    const onChange = (e: MediaQueryListEvent) => setIsNarrowViewport(e.matches);
    setIsNarrowViewport(mql.matches);
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    }
    return undefined;
  }, []);

  const [themeMode, setThemeMode] = useState<ThemeMode>("dark");
  const [contrastMode, setContrastMode] = useState<ContrastMode>(() =>
    typeof document !== "undefined" && document.documentElement.dataset.contrast === "high"
      ? "high"
      : "standard",
  );
  const [densityMode, setDensityMode] = useState<DensityMode>("default");
  const [locale, setLocale] = useState<LocaleCode>("en-US");
  const [reduceMotion, setReduceMotion] = useState(false);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    if (themeMode !== "system" || typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => applyThemeToDocument("system");
    applyThemeToDocument("system");
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    }
    return undefined;
  }, [themeMode]);

  const [workspacePath, setWorkspacePath] = useState(
    import.meta.env.MODE === "test" ? "/workspace/keelway" : "",
  );
  const [workspaceBranch, setWorkspaceBranch] = useState("feat/unified-dev-app");
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(() => {
    if (initialOnboardingOpen !== undefined) return initialOnboardingOpen;
    if (urlInit.onboarding) return true;
    if (import.meta.env.MODE === "test") return false;
    try {
      return window.localStorage.getItem("keelway.onboarded") !== "1";
    } catch {
      return false;
    }
  });
  const markOnboarded = useCallback(() => {
    try {
      window.localStorage.setItem("keelway.onboarded", "1");
    } catch { /* private mode */ }
  }, []);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [fleetOverlayOpen, setFleetOverlayOpen] = useState(false);
  // The palette opens programmatically (no Dialog.Trigger), so Radix cannot
  // restore focus on close — capture the invoker and return focus ourselves
  // (WCAG 2.4.3 focus order continuity).
  const paletteReturnFocusRef = useRef<HTMLElement | null>(null);
  const handlePaletteOpenChange = useCallback((next: boolean) => {
    if (next) {
      paletteReturnFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    } else {
      const target = paletteReturnFocusRef.current;
      paletteReturnFocusRef.current = null;
      if (target && target.isConnected) {
        window.setTimeout(() => target.focus(), 0);
      }
    }
    setPaletteOpen(next);
  }, []);

  // Zero-demo policy: seeded fixtures exist only under the test runner.
  // Production task state hydrates exclusively from `/v1/agent/runs`.
  const isTestEnv = import.meta.env.MODE === "test";
  const [tasks, setTasks] = useState<SidebarTaskItem[]>(() => (isTestEnv ? INITIAL_TASKS : []));
  const [activeTaskId, setActiveTaskId] = useState<string>(() => {
    if (urlInit.task) return urlInit.task;
    return isTestEnv ? INITIAL_TASKS[0]!.id : "";
  });
  const [receiptsByProposalId, setReceiptsByProposalId] = useState<Record<string, P10ApprovalReceipt>>({});
  // Boot-time task deep links can't be judged against the seed list in prod —
  // the authoritative list arrives via listAgentRuns. Defer the verdict.
  const pendingTaskIdRef = useRef<string | null>(null);
  // Level-1 task queue (NO_CODE_TASKS_V2 §2): the Tasks rail section contains
  // a queue surface and the Level-2 workspace. Unfrozen, the workspace stays
  // the default landing (legacy IA + deep-link contract); under the P4
  // console IA the queue is the Runs destination landing. `?task=` deep
  // links always open the workspace; `?pane=approvals` opens the P-10 queue.
  const [taskDetailOpen, setTaskDetailOpen] = useState<boolean>(() => {
    if (urlInit.task) return true;
    if (urlInit.pane === "approvals") return false;
    if (frozenViewsEnabled() && (urlInit.section ?? "tasks") === "tasks") return false;
    return true;
  });
  // Level-1 pane within the Tasks section: the task queue (default) or the
  // consolidated P-10 approval queue (artboard 25.9). Serialized as ?pane=.
  const [tasksPane, setTasksPane] = useState<"queue" | "approvals">(
    urlInit.pane === "approvals" ? "approvals" : "queue",
  );
  const [taskQueueFilters, setTaskQueueFilters] = useState<TaskQueueFilters>(() => ({
    status: urlInit.taskStatus ?? "",
    agent: urlInit.taskAgent ?? "",
    priority: urlInit.taskPriority ?? "",
    branch: urlInit.taskBranch ?? "",
    q: urlInit.taskQ ?? "",
  }));
  const [composerValue, setComposerValue] = useState("");
  const [politeAnnouncement, setPoliteAnnouncement] = useState("");

  const [reviewOpen, setReviewOpen] = useState(false);
  const [diffHunks, setDiffHunks] = useState<FileDiffHunk[]>(() =>
    isTestEnv ? getFallbackDiffHunks() : [],
  );
  const [reviewStatus, setReviewStatus] = useState<"pending" | "kept" | "reverted">("pending");

  const [logsOpen, setLogsOpen] = useState(false);
  const [logsTab, setLogsTab] = useState<LogsDrawerTab>("logs");
  const [logLines, setLogLines] = useState<string[]>(() =>
    isTestEnv
      ? ["[loopback] Seatbelt workspace isolation active · writes scoped to project root."]
      : [],
  );
  const [terminalCommand, setTerminalCommand] = useState("");
  const [terminalRunning, setTerminalRunning] = useState(false);
  const [terminalHistory, setTerminalHistory] = useState<TerminalExecEntry[]>([]);

  const [egress, setEgress] = useState<EgressTelemetryState>({
    mode: "unmeasured",
    cloudCallsCount: 0,
    bytesSent: null,
    airGapLocked: false,
    endpoints: [],
  });

  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFileNode[]>([]);
  const [workspaceSymbols, setWorkspaceSymbols] = useState<CodeSymbolItem[]>([]);
  const [openCoreWeights, setOpenCoreWeights] = useState<OpenCoreWeightItem[]>([]);
  const [filesNavTarget, setFilesNavTarget] = useState<FilesNavigationTarget | undefined>(undefined);
  const [filesSidebarProps, setFilesSidebarProps] = useState<FilesExplorerSidebarProps | null>(null);

  const [recordSelectedSeq, setRecordSelectedSeq] = useState<number | null | undefined>(urlInit.seq);
  const [activeAgentProfileId, setActiveAgentProfileId] = useState<string | null>(
    urlInit.agent && isKnownAgentId(urlInit.agent)
      ? urlInit.agent
      : null,
  );
  const [recordVerifyNonce, setRecordVerifyNonce] = useState(0);
  const [recordSeqLatest, setRecordSeqLatest] = useState(isTestEnv ? 1283 : 0);

  const [scopedRules, setScopedRules] = useState<ApprovalRuleItem[]>([]);
  const [activeModelId, setActiveModelId] = useState("keelway-core:7b");
  const [activeModelLabel, setActiveModelLabel] = useState("coder-7b v2.5.1");

  const approvalHeadingNodeRef = useRef<HTMLHeadingElement | null>(null);
  const approvalHeadingFocusPendingRef = useRef(false);
  // Callback ref: when a jump-to-gate is pending, focus the heading the
  // moment it mounts instead of racing a timer against the commit.
  const approvalHeadingRef = useCallback((node: HTMLHeadingElement | null) => {
    approvalHeadingNodeRef.current = node;
    if (node && approvalHeadingFocusPendingRef.current) {
      approvalHeadingFocusPendingRef.current = false;
      // Defer past the palette's close/focus-restore so the gate heading wins.
      setTimeout(() => node.focus(), 0);
    }
  }, []);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const navNonceRef = useRef(0);
  const airGapLockedRef = useRef(egress.airGapLocked);
  airGapLockedRef.current = egress.airGapLocked;
  const airGapModeRef = useRef(egress.mode);
  airGapModeRef.current = egress.mode;
  const airGapReqSeqRef = useRef(0);

  // Server-authoritative task list: `/v1/agent/runs` merges live loops with
  // persisted sessions (COL-002), so sidebar rows reflect real executions —
  // including runs created before an app restart. Polls while the view is
  // mounted; a failed fetch keeps the last known list (offline honesty).
  useEffect(() => {
    let cancelled = false;
    const hydrateRuns = () => {
      void listAgentRuns().then((res) => {
        if (cancelled || !res.ok || !res.data || !Array.isArray(res.data.runs)) return;
        const mapped = res.data.runs.map(runSummaryToTaskItem);
        setTasks((prev) => {
          if (!isTestEnv) return mapped;
          const realIds = new Set(mapped.map((t) => t.id));
          return [...mapped, ...prev.filter((t) => !realIds.has(t.id))];
        });
        setActiveTaskId((prev) =>
          prev === NEW_RUN_DRAFT_ID
            ? prev
            : prev && mapped.some((t) => t.id === prev)
              ? prev
              : (mapped[0]?.id ?? prev),
        );
        const pendingTaskId = pendingTaskIdRef.current;
        if (pendingTaskId) {
          pendingTaskIdRef.current = null;
          if (!mapped.some((t) => t.id === pendingTaskId)) {
            recordDiagnostic("route-failure", "routing", "unknown task id — opened default task");
            setPoliteAnnouncement("Unknown task in the URL — opened the default task.");
          }
        }
      });
    };
    hydrateRuns();
    const interval = window.setInterval(hydrateRuns, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real audit head seq for receipt candidates — replaces the hardcoded 1283.
  useEffect(() => {
    if (isTestEnv) return;
    void fetchAuditEntries(1)
      .then((entries) => {
        const seq = entries[0]?.seq;
        if (typeof seq === "number") {
          setRecordSeqLatest((prev) => Math.max(prev, seq));
        }
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBumpRecordSeq = useCallback(() => {
    let nextVal = 1284;
    setRecordSeqLatest((prev) => {
      nextVal = prev + 1;
      return nextVal;
    });
    return nextVal;
  }, []);

  const handleJumpToIdeComposer = useCallback(
    (prefill: string) => {
      setComposerValue(prefill);
      setActiveSection("tasks");
      setTaskDetailOpen(true);
      setTimeout(() => composerTextareaRef.current?.focus(), 0);
    },
    [],
  );

  const {
    platformView,
    setPlatformView,
    experienceMode,
    setExperienceMode,
    subscriptionTier,
    setSubscriptionTier,
    activeWorkspaceId,
    setActiveWorkspaceId,
    workspaces,
    handleCreateWorkspace,
    activeRbacRole,
    setActiveRbacRole,
    platformHydration,
    agents,
    renderPlatformCanvas,
  } = useUnifiedPlatformState({
    onJumpToIdeComposer: handleJumpToIdeComposer,
    onBumpRecordSeq: handleBumpRecordSeq,
    initialView: urlInit.view,
    initialWorkspaceId: urlInit.workspace,
  });

  // Canonical gate count: task gates + agent-level P-10 holds. Every chrome
  // surface (title, rail chip, Overview stat, queue) derives from this so the
  // numbers can never disagree.
  const pendingApprovalCount = useMemo(
    () =>
      tasks.filter((t) => t.status === "needs_approval").length +
      agents.filter((a) => a.status === "needs_approval").length,
    [tasks, agents],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      const next = readInitialUrlState();
      setPlatformView(next.view ?? "ide");
      setActiveSection(next.section ?? "tasks");
      setSettingsSubSection(next.settings ?? "permissions");
      if (next.task && tasks.some((t) => t.id === next.task)) setActiveTaskId(next.task);
      setTaskDetailOpen(Boolean(next.task));
      setTasksPane(next.pane === "approvals" ? "approvals" : "queue");
      setTaskQueueFilters({
        status: next.taskStatus ?? "",
        agent: next.taskAgent ?? "",
        priority: next.taskPriority ?? "",
        branch: next.taskBranch ?? "",
        q: next.taskQ ?? "",
      });
      setRecordSelectedSeq(next.seq);
      setActiveAgentProfileId(
        next.agent && agents.some((a) => a.id === next.agent) ? next.agent : null,
      );
      setActiveWorkspaceId(
        next.workspace && workspaces.some((w) => w.id === next.workspace)
          ? next.workspace
          : "default",
      );
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [setPlatformView, tasks, agents, workspaces, setActiveWorkspaceId]);

  useEffect(() => installGlobalDiagnostics(), []);

  // Adopt the server's real workspace root (filesystem registry auto-registers
  // the launch cwd) instead of a fabricated default path.
  useEffect(() => {
    if (isTestEnv) return;
    void fetchWorkspaceRegistry()
      .then((items) => {
        const active = items.find((w) => w.isActive) ?? items[0];
        if (!active) return;
        setWorkspacePath((prev) => prev || active.path);
        if (active.gitBranch) setWorkspaceBranch(active.gitBranch);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const urlSyncMountedRef = useRef(false);
  const urlNavSigRef = useRef("");
  useEffect(() => {
    if (typeof window === "undefined" || !window.history?.replaceState) return;
    try {
      const url = new URL(window.location.href);
      const taskParam =
        activeTaskId === NEW_RUN_DRAFT_ID
          ? undefined
          : platformView === "chat"
            ? activeTaskId
            : platformView === "ide" && (activeSection !== "tasks" || taskDetailOpen)
              ? activeTaskId
              : undefined;
      const paneParam =
        platformView === "ide" && activeSection === "tasks" && !taskDetailOpen && tasksPane === "approvals"
          ? "approvals"
          : undefined;
      const agentParam =
        platformView === "agents" && agents.some((a) => a.id === activeAgentProfileId)
          ? (activeAgentProfileId ?? undefined)
          : undefined;
      const workspaceParam = activeWorkspaceId !== "default" ? activeWorkspaceId : undefined;
      applyRouteToUrl(url, {
        view: platformView,
        section: activeSection,
        settings: settingsSubSection,
        task: taskParam,
        taskStatus: platformView === "ide" && activeSection === "tasks" ? taskQueueFilters.status || undefined : undefined,
        taskAgent: platformView === "ide" && activeSection === "tasks" ? taskQueueFilters.agent || undefined : undefined,
        taskPriority: platformView === "ide" && activeSection === "tasks" ? taskQueueFilters.priority || undefined : undefined,
        taskBranch: platformView === "ide" && activeSection === "tasks" ? taskQueueFilters.branch || undefined : undefined,
        taskQ: platformView === "ide" && activeSection === "tasks" ? taskQueueFilters.q || undefined : undefined,
        pane: paneParam,
        seq: typeof recordSelectedSeq === "number" ? recordSelectedSeq : undefined,
        agent: agentParam,
        workspace: workspaceParam,
      });
      const next = `${url.pathname}${url.search}${url.hash}`;
      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (next === current) return;
      // Structural navigation pushes a history entry; transient filter/search
      // params replace in place so typing doesn't bury the Back button.
      const navSig = [platformView, activeSection, settingsSubSection ?? "", taskParam ?? "", paneParam ?? "", String(recordSelectedSeq ?? ""), agentParam ?? "", workspaceParam ?? ""].join("|");
      const shouldPush = urlSyncMountedRef.current && urlNavSigRef.current !== navSig;
      urlSyncMountedRef.current = true;
      urlNavSigRef.current = navSig;
      if (shouldPush) {
        window.history.pushState(window.history.state, "", next);
      } else {
        window.history.replaceState(window.history.state, "", next);
      }
    } catch {
      /* constrained env — URL sync is best-effort */
    }
  }, [platformView, activeSection, settingsSubSection, activeTaskId, taskDetailOpen, tasksPane, taskQueueFilters, recordSelectedSeq, activeAgentProfileId, agents, activeWorkspaceId]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = consoleDocumentTitle({
        view: platformView,
        section: activeSection,
        pane:
          activeSection === "tasks" && !taskDetailOpen && tasksPane === "approvals"
            ? "approvals"
            : undefined,
        pendingGates: pendingApprovalCount,
      });
    }
  }, [platformView, activeSection, taskDetailOpen, tasksPane, pendingApprovalCount]);

  useEffect(() => {
    if (urlInit.invalidView) {
      recordDiagnostic("route-failure", "routing", `unknown view param — fell back to ide`);
      setPoliteAnnouncement("Unknown view in the URL — opened the IDE workspace instead.");
    } else if (urlInit.invalidSeq) {
      recordDiagnostic("route-failure", "routing", "invalid seq param — ignored");
      setPoliteAnnouncement("Invalid record sequence in the URL — ignored.");
    } else if (urlInit.task && !INITIAL_TASKS.some((t) => t.id === urlInit.task)) {
      if (isTestEnv) {
        recordDiagnostic("route-failure", "routing", "unknown task id — opened default task");
        setPoliteAnnouncement("Unknown task in the URL — opened the default task.");
      } else {
        // Seed list is not authoritative in prod — wait for the runs fetch.
        pendingTaskIdRef.current = urlInit.task;
      }
    }
    if (urlInit.agent && !isKnownAgentId(urlInit.agent)) {
      recordDiagnostic("route-failure", "routing", "unknown agent id — opened agent registry");
      setPoliteAnnouncement("Unknown agent in the URL — opened the agent registry.");
    }
    if (urlInit.workspace && !isKnownWorkspaceId(urlInit.workspace)) {
      pendingWorkspaceIdRef.current = urlInit.workspace;
      recordDiagnostic("route-failure", "routing", "unknown workspace id — opened default workspace (pending directory)");
      setPoliteAnnouncement("Unknown workspace in the URL — opened the default workspace.");
    }
  }, [urlInit]);

  // Boot-time workspace ids that failed validation may resolve once the
  // backend directory merges (fetchWorkspacesList) — adopt on arrival.
  const pendingWorkspaceIdRef = useRef<string | null>(null);
  useEffect(() => {
    const pending = pendingWorkspaceIdRef.current;
    if (pending && workspaces.some((w) => w.id === pending)) {
      pendingWorkspaceIdRef.current = null;
      setActiveWorkspaceId(pending);
      recordDiagnostic("route-recovery", "routing", `workspace ${pending} resolved after directory load`);
      setPoliteAnnouncement("Workspace in the URL resolved — switched to it.");
    }
  }, [workspaces, setActiveWorkspaceId]);

  const handleSelectSection = useCallback(
    (next: RailSection) => {
      setPlatformView("ide");
      setActiveSection(next);
    },
    [setPlatformView],
  );

  const openTaskDetail = useCallback(
    (taskId?: string) => {
      if (taskId) setActiveTaskId(taskId);
      setPlatformView("ide");
      setActiveSection("tasks");
      setTaskDetailOpen(true);
    },
    [setPlatformView],
  );

  const handleNewTask = useCallback(() => {
    // A task only exists once a real `/v1/agent/run` is submitted —
    // "New task" opens the Level-2 workspace composer in draft state
    // (no task bound) instead of fabricating a local-only row.
    setActiveTaskId(NEW_RUN_DRAFT_ID);
    setTaskDetailOpen(true);
    setTasksPane("queue");
    handleSelectSection("tasks");
    setTimeout(() => composerTextareaRef.current?.focus(), 60);
  }, [handleSelectSection]);

  const handleSelectPlatformView = useCallback(
    (nextView: PlatformViewId) => {
      setPlatformView(nextView);
      if (nextView === "ide" && activeSection !== "tasks" && activeSection !== "files") {
        setActiveSection("tasks");
      } else if (nextView === "security") {
        setActiveSection("record");
      }
    },
    [activeSection, setPlatformView],
  );

  // P4 console destinations — each maps to the canonical view/section/pane
  // composite (IA_AND_NAV §2). Frozen views are never addressed here.
  const handleSelectDestination = useCallback(
    (destination: ConsoleDestinationId) => {
      switch (destination) {
        case "overview":
          setPlatformView("home");
          break;
        case "runs":
          setPlatformView("ide");
          setActiveSection("tasks");
          setTasksPane("queue");
          setTaskDetailOpen(false);
          break;
        case "approvals":
          setPlatformView("ide");
          setActiveSection("tasks");
          setTasksPane("approvals");
          setTaskDetailOpen(false);
          break;
        case "evidence":
          setPlatformView("ide");
          setActiveSection("record");
          break;
        case "environment":
          setPlatformView("ide");
          setActiveSection("settings");
          break;
        default: {
          const _exhaustive: never = destination;
          return _exhaustive;
        }
      }
    },
    [setPlatformView],
  );

  // T4 — every "Record #N"/"open record audit" affordance lands on the
  // Evidence destination; a real seq deep-selects the tape row (?seq=N).
  const handleOpenEvidenceSeq = useCallback(
    (seq: number) => {
      setRecordSelectedSeq(seq);
      handleSelectDestination("evidence");
    },
    [handleSelectDestination],
  );

  const handleOpenRecordAudit = useCallback(
    (seq?: number) => {
      setRecordSelectedSeq(
        typeof seq === "number" ? seq : recordSeqLatest > 0 ? recordSeqLatest : null,
      );
      handleSelectDestination("evidence");
    },
    [handleSelectDestination, recordSeqLatest],
  );

  const handleOpenNotificationTarget = useCallback(
    (target: NotificationTarget) => {
      switch (target.type) {
        case "approvals":
          setPlatformView("ide");
          setActiveSection("tasks");
          setTaskDetailOpen(false);
          setTasksPane("approvals");
          break;
        case "view":
          handleSelectPlatformView(target.view);
          break;
        case "task":
          openTaskDetail(target.taskId);
          break;
        default: {
          const _exhaustive: never = target;
          return _exhaustive;
        }
      }
    },
    [handleSelectPlatformView, openTaskDetail, setPlatformView],
  );

  const handleSelectSettingsSubSection = useCallback(
    (nextSub: SettingsSubSection) => {
      setPlatformView("ide");
      setActiveSection("settings");
      setSettingsSubSection(nextSub);
    },
    [setPlatformView],
  );

  useEffect(() => {
    let cancelled = false;
    const noteLoadFailure = (label: string, err: unknown) => {
      if (!cancelled) setLogLines((prev) => [...prev, `[load] ${label} failed: ${err instanceof Error ? err.message : "unknown error"}`]);
    };
    fetchFilesTree().then((nodes) => { if (!cancelled) setWorkspaceFiles(nodes); }).catch((err) => noteLoadFailure("workspace tree", err));
    fetchCodebaseSymbols().then((syms) => { if (!cancelled) setWorkspaceSymbols(syms); }).catch((err) => noteLoadFailure("codebase symbols", err));
    fetchStudioDiff().then((hunks) => { if (!cancelled) setDiffHunks(hunks); }).catch((err) => noteLoadFailure("studio diff", err));
    fetchOpenCoreWeights().then((w) => { if (!cancelled) setOpenCoreWeights(w); }).catch((err) => noteLoadFailure("OpenCore weights", err));
    fetchApprovalRules().then((res) => { if (!cancelled) setScopedRules(res.rules); }).catch((err) => noteLoadFailure("approval rules", err));
    fetchAirGapAudit()
      .then((audit) => {
        if (!cancelled && airGapReqSeqRef.current === 0) {
          airGapLockedRef.current = audit.airGapLocked;
          setEgress(audit);
        }
      })
      .catch((err) => {
        if (!cancelled) setLogLines((prev) => [...prev, `[load] air-gap audit failed: ${err instanceof Error ? err.message : "unknown error"}`]);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const sub = connectStudioWebSocket((evt) => {
      setLogLines((prev) => [...prev, `[ws:${evt.type}] ${evt.timestamp}`]);
      const maybeSeq = evt.payload.seq ?? evt.payload.recordSeq;
      if (typeof maybeSeq === "number") {
        setRecordSeqLatest((prev) => Math.max(prev, maybeSeq));
      }
    });
    return () => sub.close();
  }, []);

  // Adopt air-gap posture broadcast by sibling tabs — the toggle is
  // server-side state, so we mirror it without re-calling the API.
  useEffect(() => {
    return subscribeCrossTabState((msg) => {
      if (!mountedRef.current) return;
      airGapLockedRef.current = msg.airGapLocked;
      setEgress((curr) => ({ ...curr, airGapLocked: msg.airGapLocked, mode: msg.mode }));
      recordDiagnostic("cross-tab", "air-gap", `posture adopted from sibling tab: ${msg.airGapLocked ? "locked" : "unlocked"}`);
    });
  }, []);

  const handleToggleAirGap = useCallback(async (explicitNext?: boolean) => {
    const previous = airGapLockedRef.current;
    const desired = explicitNext ?? !previous;
    airGapLockedRef.current = desired;
    const reqSeq = ++airGapReqSeqRef.current;
    const previousMode = airGapModeRef.current;
    setEgress((prev) => ({
      ...prev,
      airGapLocked: desired,
      mode: desired ? "air_gapped_unverified" : "unmeasured",
    }));
    try {
      const res = await toggleAirGap(desired);
      if (!mountedRef.current || reqSeq !== airGapReqSeqRef.current) return;
      airGapLockedRef.current = res.airGapEnabled;
      setEgress((curr) => ({ ...curr, airGapLocked: res.airGapEnabled, mode: res.mode, lastCheckedAt: res.verifiedAt }));
      publishAirGapState(res.airGapEnabled, res.mode);
    } catch {
      if (!mountedRef.current || reqSeq !== airGapReqSeqRef.current) return;
      airGapLockedRef.current = previous;
      setEgress((curr) => ({ ...curr, airGapLocked: previous, mode: previousMode }));
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"]:not([aria-modal="false"]), [role="alertdialog"]')) return;
      if (isEditableKeyboardTarget(event.target)) return;
      if (
        event.altKey &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.shiftKey &&
        (event.code === "KeyA" || event.key.toLowerCase() === "a")
      ) {
        event.preventDefault();
        void handleToggleAirGap();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleToggleAirGap]);

  const handleJumpToApprovalHeading = useCallback((taskId?: string) => {
    const pendingTask = taskId
      ? tasks.find((t) => t.id === taskId)
      : tasks.find((t) => t.status === "needs_approval");
    if (pendingTask) {
      openTaskDetail(pendingTask.id);
    } else {
      // All gates are held by agents — land on the approvals queue
      // itself rather than a stale or empty task detail.
      setTaskDetailOpen(false);
      setTasksPane("approvals");
      handleSelectSection("tasks");
    }
    // Flag a pending focus — the callback ref fires on mount. If the heading
    // is already mounted (queue already open), focus directly.
    approvalHeadingFocusPendingRef.current = true;
    setTimeout(() => {
      const node = approvalHeadingNodeRef.current;
      if (node && approvalHeadingFocusPendingRef.current) {
        approvalHeadingFocusPendingRef.current = false;
        node.focus();
      }
    }, 0);
    // If no gate card mounts within a few seconds, drop the pending flag so
    // a later-unrelated mount doesn't steal focus.
    setTimeout(() => {
      approvalHeadingFocusPendingRef.current = false;
    }, 4000);
  }, [openTaskDetail, tasks, handleSelectSection]);

  const handleSelectActiveModel = useCallback(
    (nextModelId: string, nextModelLabel: string) => {
      setActiveModelId(nextModelId);
      setActiveModelLabel(nextModelLabel);
    },
    [],
  );

  const handleProposalDecision = useCallback(
    (payload: P10ApprovalDecisionPayload, meta?: P10DecisionSubmitMeta): P10ApprovalReceipt => {
      const proposal = INITIAL_PROPOSALS.find((p) => p.id === payload.proposalId);
      const recordSeq = meta?.recordSeq ?? proposal?.recordSeqCandidate;
      const receipt = buildApprovalReceipt(payload, recordSeq, meta?.proposalTitle ?? proposal?.title);
      setReceiptsByProposalId((prev) => ({ ...prev, [payload.proposalId]: receipt }));
      if (meta?.recordSeq != null) {
        setRecordSeqLatest((prev) => Math.max(prev, meta.recordSeq!));
      }
      const agentStatus = meta?.agentStatus;
      const nextStatus: TaskStatus | null =
        agentStatus === "awaiting_approval"
          ? "needs_approval"
          : agentStatus === "running"
            ? "running"
            : agentStatus === "completed"
              ? "done"
              : agentStatus === "failed"
                ? "failed"
                : null;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === payload.taskId
            ? { ...t, status: nextStatus ?? t.status, updatedAt: "just now" }
            : t,
        ),
      );
      pushToast(
        payload.decision === "deny" ? "danger" : "ok",
        payload.decision === "deny"
          ? "P-10 denied — run aborted"
          : recordSeq != null
            ? "P-10 approved — receipt sealed"
            : "P-10 approved — recorded",
        recordSeq != null ? `seq ${recordSeq} · ${payload.decision}` : `${payload.decision} · local record`,
      );
      return receipt;
    },
    [],
  );

  const handleCreateScopedRule = useCallback(
    (spec: P10ScopedRuleSpec) => {
      void createApprovalRule({
        toolName: spec.actionKind === "command" ? "run_command" : "edit_file",
        scope: spec.scopePattern,
        modelId: spec.modelId || activeModelId,
        promptVersion: spec.promptVersion,
      })
        .then(({ rule }) => {
          setScopedRules((prev) =>
            prev.some((r) => r.id === rule.id) ? prev : [rule, ...prev],
          );
        })
        .catch((err) => {
          setLogLines((prev) => [...prev, `[permissions] standing approval rule NOT saved: ${err instanceof Error ? err.message : "unknown error"}`]);
        });
    },
    [activeModelId],
  );

  const handleRunTerminal = (event: React.FormEvent) => {
    event.preventDefault();
    const cmd = terminalCommand.trim();
    if (!cmd || terminalRunning) return;
    setTerminalRunning(true);
    execSandboxTerminal(cmd)
      .then((res) => {
        setTerminalHistory((prev) => [
          ...prev,
          {
            id: `term-${++navNonceRef.current}`,
            command: cmd,
            stdout: res.stdout,
            stderr: res.stderr,
            exitCode: res.exitCode,
            durationMs: res.durationMs,
          },
        ]);
        setLogLines((prev) => [...prev, `[sandbox] $ ${cmd} -> exit ${res.exitCode}`]);
        setTerminalCommand("");
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : "unknown error";
        setLogLines((prev) => [...prev, `[sandbox] $ ${cmd} -> request failed: ${msg}`]);
        setTerminalHistory((prev) => [
          ...prev,
          { id: `term-${++navNonceRef.current}`, command: cmd, stdout: "", stderr: `request failed: ${msg}`, exitCode: -1, durationMs: 0 },
        ]);
      })
      .finally(() => setTerminalRunning(false));
  };

  const handleRunCommand = useCallback(
    (commandId: string) => {
      if (commandId === "verify-chain") {
        setRecordVerifyNonce((n) => n + 1);
        handleSelectSection("record");
        return;
      }
      if (commandId === "toggle-air-gap") {
        void handleToggleAirGap();
        return;
      }
      if (commandId === "switch-local-model") {
        handleSelectActiveModel("keelway-core:7b", "coder-7b v2.5.1");
        return;
      }
      if (commandId.startsWith("kstack-")) {
        const slash = commandId.replace("kstack-", "/");
        setComposerValue(`${slash} `);
        openTaskDetail();
        setTimeout(() => composerTextareaRef.current?.focus(), 0);
      }
    },
    [handleSelectActiveModel, handleToggleAirGap, openTaskDetail],
  );

  const handleSelectSettingOrModel = useCallback(
    (item: CommandPaletteSettingItem) => {
      if (item.kind === "model" && item.modelId) {
        handleSelectActiveModel(item.modelId, item.modelLabel ?? item.label);
        return;
      }
      if (item.settingsSection) {
        setPlatformView("ide");
        setSettingsSubSection(item.settingsSection);
        setActiveSection("settings");
      }
    },
    [handleSelectActiveModel, setPlatformView],
  );

  const handleOpenDiffInReview = useCallback(
    (diffPath: string, seq?: number) => {
      setDiffHunks((prev) => mergeFocusedDiffHunks(prev, [], diffPath, seq));
      setReviewStatus("pending");
      setReviewOpen(true);
      if (effectiveMobileCompanion) {
        setCompanionTab("tasks");
        handleSelectSection("tasks");
      }
      fetchStudioDiff(diffPath)
        .then((fetched) => {
          if (mountedRef.current) {
            setDiffHunks((curr) => mergeFocusedDiffHunks(curr, fetched, diffPath, seq));
          }
        })
        .catch((err) => {
          if (mountedRef.current) setLogLines((prev) => [...prev, `[load] diff refresh failed: ${err instanceof Error ? err.message : "unknown error"}`]);
        });
    },
    [effectiveMobileCompanion, handleSelectSection],
  );

  const paletteModelsAndSettings = useMemo(
    () => buildPaletteModelsAndSettings(openCoreWeights),
    [openCoreWeights],
  );

  const activeTask = useMemo(
    () =>
      activeTaskId === NEW_RUN_DRAFT_ID
        ? undefined
        : (tasks.find((t) => t.id === activeTaskId) ?? tasks[0]),
    [activeTaskId, tasks],
  );
  const activeTaskProposals = useMemo(
    () =>
      isTestEnv && activeTask
        ? INITIAL_PROPOSALS.filter((p) => p.taskId === activeTask.id)
        : [],
    [activeTask, isTestEnv],
  );
  // Consolidated P-10 queue (25.9): every proposal not yet decided, across
  // all tasks — the workspace card decides per-task, the queue decides the set.
  const pendingProposals = useMemo(
    () =>
      isTestEnv
        ? INITIAL_PROPOSALS.filter((p) => receiptsByProposalId[p.id] === undefined)
        : [],
    [receiptsByProposalId, isTestEnv],
  );
  const pendingGateProposal = useMemo(
    () => activeTaskProposals.find((p) => receiptsByProposalId[p.id] === undefined),
    [activeTaskProposals, receiptsByProposalId],
  );
  const ideGateActive =
    platformView === "ide" && activeSection === "files" && pendingGateProposal !== undefined;
  const driftedRulesCount = useMemo(
    () =>
      scopedRules.filter((r) => isRuleDrifted(r, activeModelId, CURRENT_PROMPT_VERSION)).length,
    [scopedRules, activeModelId],
  );

  const contextSidebarContent = useMemo(() => {
    // F6: the queue view already renders the full run listbox in the canvas —
    // the sidebar keeps only the agents rail there instead of a duplicate list.
    if (activeSection === "tasks" && !taskDetailOpen && tasksPane === "queue") {
      return <AgentsRailList agents={agents} onSelectAgent={(agentId) => {
        setActiveAgentProfileId(agentId);
        handleSelectPlatformView("agents");
      }} />;
    }
    if (activeSection === "files") {
      const effectiveProps: FilesExplorerSidebarProps = filesSidebarProps ?? {
        tree: workspaceFiles,
        symbols: workspaceSymbols,
        activeTab: "tree",
        onTabChange: () => {},
        activePath: filesNavTarget?.path ?? "",
        dirtyByPath: {},
        saveErrorsByPath: {},
        onSelectFile: (path: string) =>
          setFilesNavTarget({ path, line: 1, nonce: ++navNonceRef.current }),
        onSelectSymbol: (sym: CodeSymbolItem) =>
          setFilesNavTarget({ path: sym.path, line: sym.line ?? undefined, nonce: ++navNonceRef.current }),
      };
      return <FilesExplorerSidebar {...effectiveProps} />;
    }
    if (activeSection === "settings") {
      return (
        <SettingsSubNav
          activeSubSection={settingsSubSection}
          onSelectSubSection={handleSelectSettingsSubSection}
          driftedRulesCount={driftedRulesCount}
        />
      );
    }
    return undefined;
  }, [
    activeSection, agents, driftedRulesCount, filesNavTarget?.path, filesSidebarProps,
    handleSelectPlatformView, handleSelectSettingsSubSection, settingsSubSection,
    taskDetailOpen, tasksPane, workspaceFiles, workspaceSymbols,
  ]);

  const contextSidebarLabel =
    activeSection === "files"
      ? "Files explorer"
      : activeSection === "settings"
        ? "Settings navigation"
        : undefined;

  const activeWorkspaceName = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId)?.name,
    [workspaces, activeWorkspaceId],
  );

  const routePane =
    activeSection === "tasks" && !taskDetailOpen && tasksPane === "approvals"
      ? "approvals"
      : undefined;
  const activeDestination = destinationForRoute({
    view: platformView,
    section: activeSection,
    pane: routePane,
  });
  const mainAriaLabel = resolveMainAriaLabel(platformView, activeSection, routePane);

  // The companion's current tab reflects where the user actually is — not
  // the last tab tapped — so aria-current stays truthful after in-content
  // navigation (e.g. an open → jump into a gate or the record ledger).
  const activeGateTaskSelected = taskDetailOpen && tasks.some(
    (t) => t.id === activeTaskId && t.status === "needs_approval",
  );
  const derivedCompanionTab: CompanionTab | null =
    activeSection === "record"
      ? "record"
      : activeSection === "settings"
        ? "status"
        : activeSection === "tasks"
          ? tasksPane === "approvals" || activeGateTaskSelected
            ? "approvals"
            : "tasks"
          : null;

  const tasksWorkspaceEl = (
    <TasksWorkspace
      taskId={activeTask?.id ?? ""}
      taskTitle={activeTask?.title ?? "New agent run"}
      workspaceBranch={workspaceBranch}
      activeModelLabel={activeModelLabel}
      activeModelId={activeModelId}

      proposals={activeTaskProposals}
      receipts={receiptsByProposalId}
      diffHunks={diffHunks}
      reviewOpen={reviewOpen}
      onToggleReview={setReviewOpen}
      renderReviewInShell={!effectiveMobileCompanion}
      isCompanion={effectiveMobileCompanion}
      runtimeReachable={!runtimeOffline}
      onSelectActiveModel={handleSelectActiveModel}
      logsOpen={logsOpen}
      onToggleLogs={setLogsOpen}
      renderLogsInShell={true}
      composerValue={composerValue}
      onComposerValueChange={setComposerValue}
      composerTextareaRef={composerTextareaRef}
      approvalHeadingRef={approvalHeadingRef}
      onPoliteAnnouncement={setPoliteAnnouncement}
      onSubmitDecision={handleProposalDecision}
      onCreateScopedRule={handleCreateScopedRule}
      onBackToQueue={() => setTaskDetailOpen(false)}
      // 12.13 sessions rail — skipped inside ChatWorkspaceView, which renders
      // its own session switcher around this element.
      sessions={platformView === "chat" ? undefined : tasks}
      onSelectSession={openTaskDetail}
      onOpenEvidenceSeq={handleOpenEvidenceSeq}
    />
  );

  const taskQueueEl = (
    <TaskQueueView
      tasks={tasks}
      activeTaskId={activeTask?.id ?? ""}
      onSelectTask={openTaskDetail}
      onNewTask={handleNewTask}
      filters={taskQueueFilters}
      onFiltersChange={setTaskQueueFilters}
      approvalsCount={pendingApprovalCount}
      onOpenApprovals={() => {
        setTaskDetailOpen(false);
        setTasksPane("approvals");
      }}
      onOpenFleet={() => setFleetOverlayOpen(true)}
      isCompanion={effectiveMobileCompanion}
      offline={runtimeOffline}
    />
  );

  const approvalQueueEl = (
    <ApprovalQueueView
      proposals={pendingProposals}
      receipts={receiptsByProposalId}
      tasks={tasks}
      agents={agents}
      onSubmitDecision={handleProposalDecision}
      onCreateScopedRule={handleCreateScopedRule}
      onOpenTask={openTaskDetail}
      onOpenAgent={(agentId) => {
        setActiveAgentProfileId(agentId);
        handleSelectPlatformView("agents");
      }}
      onBackToQueue={() => setTasksPane("queue")}
      externalHeadingRef={approvalHeadingRef}
      offline={runtimeOffline}
      isCompanion={effectiveMobileCompanion}
    />
  );

  const faultView =
    typeof globalThis !== "undefined"
      ? (globalThis as Record<string, unknown>).__KEELWAY_FAULT_VIEW__
      : undefined;

  return (
    <ViewErrorBoundary
      boundaryName="Application shell"
      fallback={<ShellErrorFallback boundaryName="Application shell" />}
    >
    <>
      <DevAppShell
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        tasks={tasks}
        activeTaskId={activeTask?.id ?? ""}
        onSelectTask={openTaskDetail}
        onNewTask={handleNewTask}
        onJumpToApprovalHeading={handleJumpToApprovalHeading}
        contextSidebarContent={contextSidebarContent}
        contextSidebarLabel={contextSidebarLabel}
        viewNavContent={
          <PlatformViewList
            activeView={platformView}
            onSelectView={handleSelectPlatformView}
            activeDestination={activeDestination}
            onSelectDestination={handleSelectDestination}
          />
        }
        agents={agents}
        onSelectAgent={(agentId) => {
          setActiveAgentProfileId(agentId);
          handleSelectPlatformView("agents");
        }}
        sidebarHeader={
          <PlatformSidebarHeader
            activeView={platformView}
            onSelectView={handleSelectPlatformView}
            experienceMode={experienceMode}
            onChangeExperienceMode={setExperienceMode}
            subscriptionTier={subscriptionTier}
            onChangeSubscriptionTier={setSubscriptionTier}
            workspacePath={workspacePath}
            workspaceBranch={workspaceBranch}
            activeModelLabel={activeModelLabel}
            pendingApprovalCount={pendingApprovalCount}
            activeWorkspaceId={activeWorkspaceId}
            workspaces={workspaces}
            onSelectWorkspaceId={setActiveWorkspaceId}
            onCreateWorkspace={handleCreateWorkspace}
            activeRbacRole={activeRbacRole}
            onChangeRbacRole={setActiveRbacRole}
            platformHydration={platformHydration}
            inboxTasks={tasks}
            onInboxSelectTask={openTaskDetail}
            onInboxJumpToApproval={handleJumpToApprovalHeading}
            onOpenRecordAudit={handleOpenRecordAudit}
            egress={egress}
          />
        }
        workspaceHeader={
          isGoldenThreadScopedView(platformView, experienceMode) ? (
            <div className="flex shrink-0 items-center gap-2 border-b border-border bg-chrome px-3 py-1.5">
              <GoldenThreadJourneyBar
                activeView={platformView}
                onSelectView={handleSelectPlatformView}
                experienceMode={experienceMode}
              />
            </div>
          ) : null
        }
        reviewDrawerOpen={reviewOpen || ideGateActive}
        onToggleReviewDrawer={(next) => {
          if (ideGateActive && !next) return;
          setReviewOpen(next);
        }}
        reviewDrawerTitle={ideGateActive ? "P-10 gate — decision required" : "Review changes"}
        reviewDrawerContent={
          <>
            {ideGateActive && pendingGateProposal ? (
              <div className="sticky top-0 z-sticky mb-3">
                <P10ApprovalCard
                  proposal={pendingGateProposal}
                  receipt={receiptsByProposalId[pendingGateProposal.id] ?? null}
                  onSubmitDecision={handleProposalDecision}
                  onCreateScopedRule={handleCreateScopedRule}
                />
              </div>
            ) : null}
            <ReviewChangesContent
              hunks={diffHunks}
              reviewStatus={reviewStatus}
              onKeepChanges={() => setReviewStatus("kept")}
              onRevertAll={() => {
                setDiffHunks([]);
                setReviewStatus("reverted");
              }}
              onAskForChanges={(hunk) => {
                const endLine = hunk.newStart != null && hunk.additions != null ? Math.max(hunk.newStart, hunk.newStart + Math.max(hunk.additions - 1, 0)) : null;
                setComposerValue(`Please revise ${hunk.path}${endLine != null ? `:${hunk.newStart}-${endLine}` : ""} — `);
                openTaskDetail();
                setTimeout(() => composerTextareaRef.current?.focus(), 0);
              }}
            />
          </>
        }
        logsDrawerOpen={logsOpen}
        onToggleLogsDrawer={setLogsOpen}
        logsTab={logsTab}
        onSelectLogsTab={setLogsTab}
        logsDrawerContent={buildLogsDrawerTabPanels({
          logLines,
          terminalCommand,
          onTerminalCommandChange: setTerminalCommand,
          terminalRunning,
          terminalHistory,
          onRunTerminal: handleRunTerminal,
          egressMode: egress.mode,
          airGapEnabled: egress.airGapLocked,
          onToggleAirGap: () => void handleToggleAirGap(),
        })}
        egress={egress}
        offlineSetting={true}
        onSwitchToLocalModel={() => handleSelectActiveModel("keelway-core:7b", "coder-7b v2.5.1")}
        onGoOffline={() => void handleToggleAirGap(true)}
        onOpenCommandPalette={() => handlePaletteOpenChange(true)}
        onRuntimeHealthChange={setRuntimeHealth}
        onOpenFleetOverlay={() => setFleetOverlayOpen((v) => !v)}
        onOpenNotificationTarget={handleOpenNotificationTarget}
        workspaceName={activeWorkspaceName}
        workspaceBranch={workspaceBranch}
        activeModelLabel={activeModelLabel}
        recordSeqLatest={recordSeqLatest}
        onOpenRecord={handleOpenRecordAudit}
        mainAriaLabel={mainAriaLabel}
        politeAnnouncement={politeAnnouncement}
        isDesktopApp={isDesktopApp}
        isMobileCompanion={effectiveMobileCompanion}
        activeCompanionTab={derivedCompanionTab}
        onSelectCompanionTab={(tab) => {
          setCompanionTab(tab);
          if (tab === "status") setSettingsSubSection("health");
        }}
      >
        <ViewErrorBoundary
          boundaryName={`${platformView} view`}
          resetKey={platformView}
          onRecoverNavigation={() => handleSelectPlatformView("ide")}
        >
        <Suspense fallback={lazyScreenFallback}>
        {faultView === platformView ? (
          <FaultThrower view={platformView} />
        ) : frozenViewsEnabled() && platformView === "docs" ? (
          // The docs studio is frozen, but the operator Help center is a
          // console facility — the route serves help-only under the freeze.
          <div className="h-full overflow-y-auto">
            <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div className="space-y-1">
                  <h1 className="text-base font-semibold text-fg">Help center</h1>
                  <p className="text-xs text-fg-muted">
                    Operator guides, recovery paths and the console's vocabulary. The legacy docs studio stays frozen.
                  </p>
                </div>
              </div>
              <OperatorHelpCenter />
            </div>
          </div>
        ) : frozenViewsEnabled() && isFrozenView(platformView) ? (
          // Frozen surface — route stays live; the P4 console hides it behind
          // an honest restricted state instead of a 404 or deleted code.
          <div className="flex h-full items-center justify-center">
            <SurfaceState
              kind="restricted"
              title={`${PLATFORM_VIEWS.find((v) => v.id === platformView)?.label ?? platformView} is frozen in the P4 console`}
              body="This surface was frozen by the P4 information-architecture consolidation. Its route stays live for deep links and recovery — set VITE_KW_FROZEN_VIEWS=off or localStorage kw.frozen_views=off to unfreeze it."
              action={
                <Button size="sm" variant="secondary" onClick={() => handleSelectPlatformView("docs")}>
                  Open Help center
                </Button>
              }
            />
          </div>
        ) : platformView === "home" ? (
          <HomeOverviewView
            tasks={tasks}
            agents={agents}
            egress={egress}
            driftedRulesCount={driftedRulesCount}
            pendingApprovalCount={pendingApprovalCount}
            recordSeqLatest={recordSeqLatest}
            platformHydration={platformHydration}
            workspaceBranch={workspaceBranch}
            activeModelLabel={activeModelLabel}
            onOpenDestination={handleSelectDestination}
            onOpenEvidenceSeq={handleOpenEvidenceSeq}
            onNewTask={handleNewTask}
            onSetupWorkspace={() => handleSelectSettingsSubSection("models")}
            onOpenSession={openTaskDetail}
          />
        ) : platformView !== "ide" && platformView !== "chat" ? (
          renderPlatformCanvas({
            selectedSeq: recordSelectedSeq,
            onSelectSeq: setRecordSelectedSeq,
            profiledAgentId: activeAgentProfileId,
            onProfiledAgentChange: setActiveAgentProfileId,
            verifyRequestNonce: recordVerifyNonce,
            onOpenDiffInReview: handleOpenDiffInReview,
          })
        ) : platformView === "chat" ? (
          <ChatWorkspaceView
            tasks={tasks}
            activeTaskId={activeTask?.id ?? ""}
            onSelectTask={setActiveTaskId}
          >
            {tasksWorkspaceEl}
          </ChatWorkspaceView>
        ) : activeSection === "tasks" ? (
          taskDetailOpen ? tasksWorkspaceEl : tasksPane === "approvals" ? approvalQueueEl : taskQueueEl
        ) : activeSection === "files" ? (
          <div
            className={ideGateActive ? "h-full opacity-60" : "h-full"}
            data-ide-gated={ideGateActive || undefined}
          >
            <FilesWorkspace
              navigationTarget={filesNavTarget}
              egressMode={egress.mode}
              renderSidebarInShell={!effectiveMobileCompanion}
              onSidebarStateChange={setFilesSidebarProps}
              onTreeLoaded={setWorkspaceFiles}
              onSymbolsLoaded={setWorkspaceSymbols}
            />
          </div>
        ) : activeSection === "record" ? (
          // P4 T3 — the Evidence destination mounts the flagship workspace
          // (bundles + tape, verdict ladder). RecordAuditLedger stays live for
          // the unfrozen legacy Security surface, not this destination.
          <EvidenceWorkspace
            selectedSeq={recordSelectedSeq}
            onSelectSeq={setRecordSelectedSeq}
            verifyRequestNonce={recordVerifyNonce}
            onOpenDiffInReview={handleOpenDiffInReview}
            onOpenHelp={() => handleSelectPlatformView("docs")}
          />
        ) : (
          <SettingsWorkspace
            activeSubSection={settingsSubSection}
            onSelectSubSection={handleSelectSettingsSubSection}
            renderSidebarInShell={!effectiveMobileCompanion}
            themeMode={themeMode}
            onThemeModeChange={(next) => { setThemeMode(next); applyThemeToDocument(next); }}
            contrastMode={contrastMode}
            onContrastModeChange={(next) => { setContrastMode(next); applyContrastToDocument(next); }}
            densityMode={densityMode}
            onDensityModeChange={(next) => { setDensityMode(next); applyDensityToDocument(next); }}
            locale={locale}
            onLocaleChange={(next) => { setLocale(next); applyLocaleToDocument(next); }}
            reduceMotion={reduceMotion}
            onReduceMotionChange={(next) => { setReduceMotion(next); applyReduceMotionToDocument(next); }}
            airGapEnabled={egress.airGapLocked}
            onToggleAirGap={(enabled) => void handleToggleAirGap(enabled)}
            disableGlobalAirGapShortcut={true}
            scopedRules={scopedRules}
            onUpdateScopedRules={setScopedRules}
            activeModelId={activeModelId}
            onSelectActiveModel={handleSelectActiveModel}
            workspacePath={workspacePath}
            workspaceBranch={workspaceBranch}
            onOpenOnboarding={() => setOnboardingOpen(true)}
            onOpenRecordAudit={() => handleOpenRecordAudit()}
            subscriptionTier={subscriptionTier}
            onChangeSubscriptionTier={setSubscriptionTier}
            agentsPanel={renderPlatformCanvas({
              selectedSeq: recordSelectedSeq,
              onSelectSeq: setRecordSelectedSeq,
              profiledAgentId: activeAgentProfileId,
              onProfiledAgentChange: setActiveAgentProfileId,
              verifyRequestNonce: recordVerifyNonce,
              onOpenDiffInReview: handleOpenDiffInReview,
              view: "agents",
            })}
            infrastructurePanel={renderPlatformCanvas({
              selectedSeq: recordSelectedSeq,
              onSelectSeq: setRecordSelectedSeq,
              profiledAgentId: activeAgentProfileId,
              onProfiledAgentChange: setActiveAgentProfileId,
              verifyRequestNonce: recordVerifyNonce,
              onOpenDiffInReview: handleOpenDiffInReview,
              view: "operations",
            })}
            compliancePanel={renderPlatformCanvas({
              selectedSeq: recordSelectedSeq,
              onSelectSeq: setRecordSelectedSeq,
              profiledAgentId: activeAgentProfileId,
              onProfiledAgentChange: setActiveAgentProfileId,
              verifyRequestNonce: recordVerifyNonce,
              onOpenDiffInReview: handleOpenDiffInReview,
              view: "security",
            })}
          />
        )}
        </Suspense>
        </ViewErrorBoundary>
      </DevAppShell>

      <FleetOverlay
        open={fleetOverlayOpen}
        onOpenChange={setFleetOverlayOpen}
        tasks={tasks}
        onSelectTask={openTaskDetail}
      />

      <CommandPalette
        open={paletteOpen}
        onOpenChange={handlePaletteOpenChange}
        disableGlobalShortcut={true}
        tasks={tasks}
        files={workspaceFiles}
        symbols={workspaceSymbols}
        modelsAndSettings={paletteModelsAndSettings}
        onRunCommand={handleRunCommand}
        onSelectPlatformView={handleSelectPlatformView}
        onSelectDestination={handleSelectDestination}
        onSelectTask={openTaskDetail}
        onJumpToApprovalHeading={handleJumpToApprovalHeading}
        onSelectFile={(filePath) => {
          setFilesNavTarget({ path: filePath, line: 1, nonce: ++navNonceRef.current });
          handleSelectSection("files");
        }}
        onSelectSymbol={(sym) => {
          setFilesNavTarget({ path: sym.path, line: sym.line ?? undefined, nonce: ++navNonceRef.current });
          handleSelectSection("files");
        }}
        onSelectSettingOrModel={handleSelectSettingOrModel}
      />

      <ToastViewport />

      <OnboardingModal
        open={onboardingOpen}
        onOpenChange={(next) => {
          if (!next) markOnboarded();
          setOnboardingOpen(next);
        }}
        defaultWorkspacePath={workspacePath}
        onComplete={({ workspacePath: chosenPath, branch, firstTask, routingPolicy, defaultModel, defaultModelLabel }) => {
          markOnboarded();
          setWorkspacePath(chosenPath);
          if (branch) setWorkspaceBranch(branch);
          // Honor the step-2 choices — a routing pick that does nothing
          // would be a dishonest safety affordance.
          handleSelectActiveModel(defaultModel, defaultModelLabel);
          if (routingPolicy === "local_only") void handleToggleAirGap(true);
          if (firstTask) {
            setComposerValue(firstTask);
            handleNewTask();
          }
        }}
        onOpenSettingsLater={() => {
          setOnboardingOpen(false);
          handleSelectSection("settings");
        }}
      />
    </>
    </ViewErrorBoundary>
  );
}
export default App;
