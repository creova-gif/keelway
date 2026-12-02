import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PlatformWorkspaceBar } from "@/components/platform/PlatformWorkspaceBar";
import { PlatformViewList } from "@/components/platform/PlatformViewList";
import { useUnifiedPlatformState } from "@/components/platform/useUnifiedPlatformState";
import { CommandPalette, type CommandPaletteSettingItem } from "@/components/shell/CommandPalette";
import { DevAppShell, type CompanionTab, type LogsDrawerTab } from "@/components/shell/DevAppShell";
import { OnboardingModal } from "@/components/shell/OnboardingModal";
import { ToastViewport } from "@/components/shell/ToastViewport";
import {
  FilesExplorerSidebar, type FilesExplorerSidebarProps,
} from "@/components/screens/FilesExplorerSidebar";
import type { FilesNavigationTarget } from "@/components/screens/FilesWorkspace";
import { P10ApprovalCard } from "@/components/screens/P10ApprovalCard";
import {
  applyDensityToDocument, applyLocaleToDocument, applyReduceMotionToDocument, applyThemeToDocument,
  isEditableKeyboardTarget, SettingsSubNav,
} from "@/components/screens/settings/navigation";
import { CURRENT_PROMPT_VERSION, isRuleDrifted } from "@/components/screens/settings/rules";
import {
  buildLogsDrawerTabPanels, ReviewChangesContent, type TerminalExecEntry,
} from "@/components/screens/TasksDrawers";
import {
  EMPTY_TASK_QUEUE_FILTERS, type TaskQueueFilters,
} from "@/lib/types";
import {
  connectStudioWebSocket, createApprovalRule, execSandboxTerminal, fetchAirGapAudit,
  fetchApprovalRules, fetchAuditEntries, fetchCodebaseSymbols,
  fetchFilesTree, fetchOpenCoreWeights, fetchStudioDiff, toggleAirGap,
} from "@/lib/api";
import { listAgentRuns, runSummaryToTaskItem } from "@/lib/agentLoopApi";
import { getFallbackDiffHunks } from "@/lib/apiFallbacks";
import { applyRouteToUrl, routeDocumentTitle } from "@/lib/routing";
import { installGlobalDiagnostics, recordDiagnostic } from "@/lib/diagnostics";
import { publishAirGapState, subscribeCrossTabState } from "@/lib/crossTabSync";
import { ShellErrorFallback, ViewErrorBoundary } from "@/components/shell/ViewErrorBoundary";
import { pushToast } from "@/lib/toasts";
import {
  buildApprovalReceipt, buildPaletteModelsAndSettings,
  INITIAL_PROPOSALS, INITIAL_TASKS,
  mergeFocusedDiffHunks, readInitialUrlState, resolveMainAriaLabel,
} from "@/lib/appStateHelpers";
import { isKnownAgentId } from "@/lib/customAgents";
import { isKnownWorkspaceId } from "@/lib/workspaceLinks";
import type {
  CodeSymbolItem, DensityMode, EgressTelemetryState, FileDiffHunk, LocaleCode,
  OpenCoreWeightItem, P10ApprovalDecisionPayload, P10ApprovalReceipt, P10ScopedRuleSpec,
  PlatformViewId, RailSection, ApprovalRuleItem, SettingsSubSection, SidebarTaskItem, TaskStatus, ThemeMode,
  WorkspaceFileNode,
} from "@/lib/types";

const TasksWorkspace = lazy(() =>
  import("@/components/screens/TasksWorkspace").then((m) => ({ default: m.TasksWorkspace })),
);
const TaskQueueView = lazy(() =>
  import("@/components/screens/TaskQueueView").then((m) => ({ default: m.TaskQueueView })),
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
const RecordAuditLedger = lazy(() =>
  import("@/components/screens/RecordAuditLedger").then((m) => ({ default: m.RecordAuditLedger })),
);
const SettingsWorkspace = lazy(() =>
  import("@/components/screens/SettingsWorkspace").then((m) => ({ default: m.SettingsWorkspace })),
);

/** Render-time fault injector — armed only via the `__KEELWAY_FAULT_VIEW__`
 *  test/CDP global; never triggered by shipping code paths. */
function FaultThrower({ view }: { view: string }): never {
  throw new Error(`Injected render fault for view "${view}"`);
}

const lazyScreenFallback = (
  <div className="flex h-full items-center justify-center font-mono text-[11px] uppercase tracking-[0.14em] text-fg-muted">
    Loading
  </div>
);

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

  const [workspacePath, setWorkspacePath] = useState("/workspace/keelway");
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
  // Paper 25.2/25.3: the tasks section is a queue↔detail pair. Production
  // lands on the queue; `?task=` or an explicit row click opens the detail.
  // Test env keeps the legacy workspace-first boot so the fixture suite's
  // composer/P-10 flows stay intact — the queue is still reachable via the
  // Tasks rail (handleSelectSection) and covered by dedicated tests.
  const bootIsTaskQueue =
    (urlInit.view ?? "ide") === "ide" && (urlInit.section ?? "tasks") === "tasks";
  // Explicit queue filter params (`status=`/`q=`) signal queue intent even in
  // test env; a bare `?task=` or fixture boot lands on the workspace detail.
  const urlSignalsQueue = Boolean(
    urlInit.status || urlInit.q || (bootIsTaskQueue && urlInit.agent),
  );
  const [tasksPane, setTasksPane] = useState<"queue" | "detail">(() =>
    urlInit.task ? "detail" : urlSignalsQueue || !isTestEnv ? "queue" : "detail",
  );
  const [taskQueueFilters, setTaskQueueFilters] = useState<TaskQueueFilters>(() => ({
    q: bootIsTaskQueue ? urlInit.q ?? "" : "",
    status: bootIsTaskQueue ? ((urlInit.status as TaskStatus | "") ?? "") : "",
    agent: bootIsTaskQueue ? urlInit.agent ?? "" : "",
  }));
  const [receiptsByProposalId, setReceiptsByProposalId] = useState<Record<string, P10ApprovalReceipt>>({});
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

  const approvalHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const navNonceRef = useRef(0);
  const airGapLockedRef = useRef(egress.airGapLocked);
  airGapLockedRef.current = egress.airGapLocked;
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
          prev && mapped.some((t) => t.id === prev) ? prev : (mapped[0]?.id ?? prev),
        );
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
      setTasksPane("detail");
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

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      const next = readInitialUrlState();
      setPlatformView(next.view ?? "ide");
      setActiveSection(next.section ?? "tasks");
      setSettingsSubSection(next.settings ?? "permissions");
      if (next.task && tasks.some((t) => t.id === next.task)) setActiveTaskId(next.task);
      const nextIsTaskQueue =
        (next.view ?? "ide") === "ide" && (next.section ?? "tasks") === "tasks";
      if (nextIsTaskQueue) {
        const nextSignalsQueue = Boolean(next.status || next.q || next.agent);
        setTasksPane(next.task ? "detail" : nextSignalsQueue || !isTestEnv ? "queue" : "detail");
        setTaskQueueFilters({
          q: next.q ?? "",
          status: (next.status as TaskStatus | "") ?? "",
          agent: next.agent ?? "",
        });
      }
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

  const urlSyncMountedRef = useRef(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.history?.replaceState) return;
    try {
      const url = new URL(window.location.href);
      const tasksQueuePane =
        platformView === "ide" && activeSection === "tasks" && tasksPane === "queue";
      applyRouteToUrl(url, {
        view: platformView,
        section: activeSection,
        settings: settingsSubSection,
        task:
          (platformView === "ide" || platformView === "chat") && !tasksQueuePane
            ? activeTaskId
            : undefined,
        seq: typeof recordSelectedSeq === "number" ? recordSelectedSeq : undefined,
        agent:
          platformView === "agents"
            ? agents.some((a) => a.id === activeAgentProfileId)
              ? (activeAgentProfileId ?? undefined)
              : undefined
            : tasksQueuePane
              ? taskQueueFilters.agent || undefined
              : undefined,
        workspace: activeWorkspaceId !== "default" ? activeWorkspaceId : undefined,
        status: tasksQueuePane ? taskQueueFilters.status || undefined : undefined,
        q: tasksQueuePane ? taskQueueFilters.q.trim() || undefined : undefined,
      });
      const next = `${url.pathname}${url.search}${url.hash}`;
      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (next === current) return;
      if (!urlSyncMountedRef.current) {
        urlSyncMountedRef.current = true;
        window.history.replaceState(window.history.state, "", next);
      } else {
        window.history.pushState(window.history.state, "", next);
      }
    } catch {
      /* constrained env — URL sync is best-effort */
    }
  }, [platformView, activeSection, settingsSubSection, activeTaskId, recordSelectedSeq, activeAgentProfileId, agents, activeWorkspaceId, tasksPane, taskQueueFilters]);

  useEffect(() => {
    if (typeof document !== "undefined") document.title = routeDocumentTitle(platformView);
  }, [platformView]);

  useEffect(() => {
    if (urlInit.invalidView) {
      recordDiagnostic("route-failure", "routing", `unknown view param — fell back to ide`);
      setPoliteAnnouncement("Unknown view in the URL — opened the IDE workspace instead.");
    } else if (urlInit.invalidSeq) {
      recordDiagnostic("route-failure", "routing", "invalid seq param — ignored");
      setPoliteAnnouncement("Invalid record sequence in the URL — ignored.");
    } else if (isTestEnv && urlInit.task && !INITIAL_TASKS.some((t) => t.id === urlInit.task)) {
      recordDiagnostic("route-failure", "routing", "unknown task id — opened default task");
      setPoliteAnnouncement("Unknown task in the URL — opened the default task.");
    }
    // `agent=` doubles as the queue's agent facet under view=ide&section=tasks —
    // only validate it as an agent-profile id elsewhere.
    const agentParamIsQueueFacet = bootIsTaskQueue;
    if (urlInit.agent && !agentParamIsQueueFacet && !isKnownAgentId(urlInit.agent)) {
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
      // The tasks section lands on the Paper 25.2 queue; detail is entered
      // explicitly via openTaskDetail (row click, deep link, inbox, gate).
      if (next === "tasks") setTasksPane("queue");
    },
    [setPlatformView],
  );

  const openTaskDetail = useCallback(
    (taskId?: string) => {
      if (taskId) setActiveTaskId(taskId);
      setPlatformView("ide");
      setActiveSection("tasks");
      setTasksPane("detail");
    },
    [setPlatformView],
  );

  const handleBackToTaskQueue = useCallback(() => {
    setTasksPane("queue");
  }, []);

  const handleNewTask = useCallback(() => {
    // A task only exists once a real `/v1/agent/run` is submitted —
    // "New task" opens the workspace composer instead of fabricating
    // a local-only row.
    setPlatformView("ide");
    setActiveSection("tasks");
    setTasksPane("detail");
    setTimeout(() => composerTextareaRef.current?.focus(), 60);
  }, [setPlatformView]);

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

  const handleOpenTaskFromHome = useCallback(
    (taskId: string) => {
      setActiveTaskId(taskId);
      handleSelectPlatformView("chat");
    },
    [handleSelectPlatformView],
  );

  const handleSelectSettingsSubSection = useCallback(
    (nextSub: SettingsSubSection) => {
      setPlatformView("ide");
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
    setEgress((prev) => ({
      ...prev,
      airGapLocked: desired,
      mode: desired ? "air_gapped_verified" : "unmeasured",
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
      setEgress((curr) => ({ ...curr, airGapLocked: previous, mode: previous ? "air_gapped_verified" : "unmeasured" }));
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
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

  const handleJumpToApprovalHeading = useCallback(() => {
    const pendingTask = tasks.find((t) => t.status === "needs_approval");
    openTaskDetail(pendingTask?.id);
    setTimeout(() => approvalHeadingRef.current?.focus(), 0);
  }, [openTaskDetail, tasks]);

  const handleSelectActiveModel = useCallback(
    (nextModelId: string, nextModelLabel: string) => {
      setActiveModelId(nextModelId);
      setActiveModelLabel(nextModelLabel);
    },
    [],
  );

  const handleProposalDecision = useCallback(
    (payload: P10ApprovalDecisionPayload): P10ApprovalReceipt => {
      const nextSeq = recordSeqLatest + 1;
      const receipt = buildApprovalReceipt(payload, nextSeq);
      setReceiptsByProposalId((prev) => ({ ...prev, [payload.proposalId]: receipt }));
      setRecordSeqLatest(nextSeq);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === payload.taskId
            ? { ...t, status: payload.decision === "deny" ? "ready" : "done", updatedAt: "just now" }
            : t,
        ),
      );
      pushToast(
        payload.decision === "deny" ? "danger" : "ok",
        payload.decision === "deny" ? "P-10 denied — run aborted" : "P-10 approved — receipt sealed",
        `seq ${nextSeq} · ${payload.decision}`,
      );
      return receipt;
    },
    [recordSeqLatest],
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
    [handleSelectActiveModel, handleSelectSection, handleToggleAirGap, openTaskDetail],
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
        openTaskDetail();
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
    [effectiveMobileCompanion, openTaskDetail],
  );

  const paletteModelsAndSettings = useMemo(
    () => buildPaletteModelsAndSettings(openCoreWeights),
    [openCoreWeights],
  );

  const activeTask = useMemo(
    () => tasks.find((t) => t.id === activeTaskId) ?? tasks[0],
    [activeTaskId, tasks],
  );
  const activeTaskProposals = useMemo(
    () =>
      isTestEnv && activeTask
        ? INITIAL_PROPOSALS.filter((p) => p.taskId === activeTask.id)
        : [],
    [activeTask, isTestEnv],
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
          setFilesNavTarget({ path: sym.path, line: sym.line, nonce: ++navNonceRef.current }),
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
    activeSection, driftedRulesCount, filesNavTarget?.path, filesSidebarProps,
    handleSelectSettingsSubSection, settingsSubSection, workspaceFiles, workspaceSymbols,
  ]);

  const contextSidebarLabel =
    activeSection === "files"
      ? "Files explorer"
      : activeSection === "settings"
        ? "Settings navigation"
        : undefined;

  const pendingApprovalCount = useMemo(
    () => tasks.filter((t) => t.status === "needs_approval").length,
    [tasks],
  );

  const mainAriaLabel = resolveMainAriaLabel(platformView, activeSection);

  const tasksWorkspaceEl = (
    <TasksWorkspace
      taskId={activeTask?.id ?? ""}
      taskTitle={activeTask?.title ?? "New agent run"}
      workspaceBranch={workspaceBranch}
      taskStatus={activeTask?.status}
      taskUpdatedAtLabel={activeTask?.updatedAt}
      agentLabel={activeTask?.agentLabel ?? activeTask?.modelLabel}
      onBackToQueue={platformView === "ide" ? handleBackToTaskQueue : undefined}
      activeModelLabel={activeModelLabel}
      activeModelId={activeModelId}

      proposals={activeTaskProposals}
      receipts={receiptsByProposalId}
      diffHunks={diffHunks}
      reviewOpen={reviewOpen}
      onToggleReview={setReviewOpen}
      renderReviewInShell={!effectiveMobileCompanion}
      isCompanion={effectiveMobileCompanion}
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
        onSelectTask={(id) => openTaskDetail(id)}
        onNewTask={handleNewTask}
        onJumpToApprovalHeading={handleJumpToApprovalHeading}
        contextSidebarContent={contextSidebarContent}
        contextSidebarLabel={contextSidebarLabel}
        viewNavContent={
          <PlatformViewList activeView={platformView} onSelectView={handleSelectPlatformView} />
        }
        agents={agents}
        onSelectAgent={() => handleSelectPlatformView("agents")}
        topWorkspaceBar={
          <PlatformWorkspaceBar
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
            onInboxSelectTask={(id) => openTaskDetail(id)}
            onInboxJumpToApproval={handleJumpToApprovalHeading}
            onOpenRecordAudit={() => handleSelectPlatformView("security")}
          />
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
              <div className="sticky top-0 z-10 mb-3">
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
                const endLine = Math.max(hunk.newStart, hunk.newStart + Math.max(hunk.additions - 1, 0));
                setComposerValue(`Please revise ${hunk.path}:${hunk.newStart}-${endLine} — `);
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
        workspaceBranch={workspaceBranch}
        activeModelLabel={activeModelLabel}
        recordSeqLatest={recordSeqLatest}
        mainAriaLabel={mainAriaLabel}
        politeAnnouncement={politeAnnouncement}
        isDesktopApp={isDesktopApp}
        isMobileCompanion={effectiveMobileCompanion}
        activeCompanionTab={companionTab}
        onSelectCompanionTab={setCompanionTab}
        hideTasksList={activeSection === "tasks" && tasksPane === "queue"}
      >
        <ViewErrorBoundary
          boundaryName={`${platformView} view`}
          resetKey={platformView}
          onRecoverNavigation={() => handleSelectPlatformView("ide")}
        >
        <Suspense fallback={lazyScreenFallback}>
        {faultView === platformView ? (
          <FaultThrower view={platformView} />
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
            onSelectView={handleSelectPlatformView}
            onJumpToApproval={handleJumpToApprovalHeading}
            onSelectTask={handleOpenTaskFromHome}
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
          tasksPane === "queue" ? (
            <Suspense fallback={lazyScreenFallback}>
              <TaskQueueView
                tasks={tasks}
                activeTaskId={activeTask?.id ?? ""}
                filters={taskQueueFilters}
                onFiltersChange={setTaskQueueFilters}
                onSelectTask={(id) => openTaskDetail(id)}
                onNewTask={handleNewTask}
              />
            </Suspense>
          ) : (
            tasksWorkspaceEl
          )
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
          <RecordAuditLedger
            selectedSeq={recordSelectedSeq}
            onSelectSeq={setRecordSelectedSeq}
            verifyRequestNonce={recordVerifyNonce}
            onOpenDiffInReview={handleOpenDiffInReview}
          />
        ) : (
          <SettingsWorkspace
            activeSubSection={settingsSubSection}
            onSelectSubSection={handleSelectSettingsSubSection}
            renderSidebarInShell={!effectiveMobileCompanion}
            themeMode={themeMode}
            onThemeModeChange={(next) => { setThemeMode(next); applyThemeToDocument(next); }}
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
            onOpenRecordAudit={() => handleSelectPlatformView("security")}
            subscriptionTier={subscriptionTier}
            onChangeSubscriptionTier={setSubscriptionTier}
          />
        )}
        </Suspense>
        </ViewErrorBoundary>
      </DevAppShell>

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
        onSelectTask={(taskId) => openTaskDetail(taskId)}
        onJumpToApprovalHeading={handleJumpToApprovalHeading}
        onSelectFile={(filePath) => {
          setFilesNavTarget({ path: filePath, line: 1, nonce: ++navNonceRef.current });
          handleSelectSection("files");
        }}
        onSelectSymbol={(sym) => {
          setFilesNavTarget({ path: sym.path, line: sym.line, nonce: ++navNonceRef.current });
          handleSelectSection("files");
        }}
        onSelectSettingOrModel={handleSelectSettingOrModel}
      />

      <OnboardingModal
        open={onboardingOpen}
        onOpenChange={(next) => {
          if (!next) markOnboarded();
          setOnboardingOpen(next);
        }}
        defaultWorkspacePath={workspacePath}
        onComplete={({ workspacePath: chosenPath, branch }) => {
          markOnboarded();
          setWorkspacePath(chosenPath);
          if (branch) setWorkspaceBranch(branch);
        }}
        onOpenSettingsLater={() => {
          setOnboardingOpen(false);
          handleSelectSection("settings");
        }}
      />

      <ToastViewport />
    </>
    </ViewErrorBoundary>
  );
}
export default App;
