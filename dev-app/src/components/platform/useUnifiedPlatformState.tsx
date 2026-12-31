import React, { useCallback, useEffect, useState } from "react";
const AgentsWorkspaceView = React.lazy(() =>
  import("@/components/platform/AgentsWorkspaceView").then((m) => ({ default: m.AgentsWorkspaceView })),
);
const AutomationWorkspaceView = React.lazy(() =>
  import("@/components/platform/AutomationAndOpsViews").then((m) => ({ default: m.AutomationWorkspaceView })),
);
const OperationsWorkspaceView = React.lazy(() =>
  import("@/components/platform/AutomationAndOpsViews").then((m) => ({ default: m.OperationsWorkspaceView })),
);
const DocumentationWorkspaceView = React.lazy(() =>
  import("@/components/platform/MarketplaceAndDocsViews").then((m) => ({ default: m.DocumentationWorkspaceView })),
);
const MarketplaceWorkspaceView = React.lazy(() =>
  import("@/components/platform/MarketplaceAndDocsViews").then((m) => ({ default: m.MarketplaceWorkspaceView })),
);
const SecurityWorkspaceView = React.lazy(() =>
  import("@/components/platform/MarketplaceAndDocsViews").then((m) => ({ default: m.SecurityWorkspaceView })),
);
const NoCodeBuilderView = React.lazy(() =>
  import("@/components/platform/NoCodeBuilderView").then((m) => ({ default: m.NoCodeBuilderView })),
);
const ProductWorkspaceView = React.lazy(() =>
  import("@/components/platform/PmAndProductViews").then((m) => ({ default: m.ProductWorkspaceView })),
);
const ProjectManagerView = React.lazy(() =>
  import("@/components/platform/PmAndProductViews").then((m) => ({ default: m.ProjectManagerView })),
);
import {
  decodeNoCodeBlueprint,
  fetchPlatformHydration,
  patchPlatformIssue,
  patchPlatformPrdCriterion,
  postMarketplaceInstall,
  postMarketplacePublish,
  postMarketplaceUninstall,
  postNoCodeBlueprint,
  postPlatformDoc,
  postPlatformIssue,
  postPlatformPrd,
  postPlatformWorkflow,
  postProductFeedback,
  postTeamDispatch,
  putPlatformDoc,
  type EnterpriseRetentionMode,
  type MarketplacePublishPayload,
} from "@/lib/platformApi";
import { isRecord } from "@/lib/apiDecoders";
import { fetchAgentRegistry, postAgentRegistryToggle } from "@/lib/api";
import { initialAgentPool, persistAgentModelOverride, persistCustomAgent } from "@/lib/customAgents";
import { initialWorkspacePool, isKnownWorkspaceId, persistWorkspace, unpersistWorkspace } from "@/lib/workspaceLinks";
import { recordDiagnostic } from "@/lib/diagnostics";
import type { AgentRegistryRecord } from "@/lib/types";
import {
  generateLocalBlueprint,
  INITIAL_AUTOMATION_WORKFLOWS,
  INITIAL_DEPLOYMENTS,
  INITIAL_DOC_GUIDES,
  INITIAL_LIFECYCLE_AGENTS,
  INITIAL_MARKETPLACE_PACKAGES,
  INITIAL_MULTI_AGENT_TEAMS,
  INITIAL_PM_ISSUES,
  INITIAL_PRODUCT_PRDS,
  INITIAL_USER_FEEDBACK,
  type AutomationWorkflowItem,
  type DeploymentEnvItem,
  type DocGuideItem,
  type ExperienceMode,
  type GeneratedProjectBlueprint,
  type LifecycleAgentItem,
  type MarketplacePackageItem,
  type MultiAgentTeamItem,
  type PlatformViewId,
  type PmIssueItem,
  type PmIssuePriority,
  type PmIssueStatus,
  type ProductPrdItem,
  type SubscriptionTierId,
  type UserFeedbackItem,
} from "@/lib/platformData";
import {
  DEFAULT_WORKSPACES,
  fetchWorkspacesList,
  postCreateWorkspace,
  type RbacRoleId,
  type WorkspaceDirectoryItem,
} from "@/lib/platformRuntimeApi";

function mergeById<T extends { id: string }>(incoming: T[], existing: T[]): T[] {
  const seen = new Set(existing.map((item) => item.id));
  const fresh = incoming.filter((item) => !seen.has(item.id));
  return fresh.length > 0 ? [...fresh, ...existing] : existing;
}

export function useUnifiedPlatformState(options: {
  onJumpToIdeComposer: (prefill: string) => void;
  onBumpRecordSeq: () => number;
  initialView?: PlatformViewId;
  initialWorkspaceId?: string;
}) {
  const { onJumpToIdeComposer, onBumpRecordSeq } = options;
  const isTestEnv = import.meta.env.MODE === "test";

  const [platformView, setPlatformView] = useState<PlatformViewId>(options.initialView ?? "ide");
  const [experienceMode, setExperienceMode] = useState<ExperienceMode>("builder");
  const [subscriptionTier, setSubscriptionTier] = useState<SubscriptionTierId>("pro");
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(
    options.initialWorkspaceId && isKnownWorkspaceId(options.initialWorkspaceId)
      ? options.initialWorkspaceId
      : "default",
  );
  const [workspaces, setWorkspaces] = useState<WorkspaceDirectoryItem[]>(initialWorkspacePool);
  const [activeRbacRole, setActiveRbacRole] = useState<RbacRoleId>("owner");

  const [agents, setAgents] = useState<LifecycleAgentItem[]>(initialAgentPool);
  const [agentRegistry, setAgentRegistry] = useState<Map<string, AgentRegistryRecord> | null>(null);

  const refreshAgentRegistry = useCallback(async () => {
    const records = await fetchAgentRegistry();
    setAgentRegistry(records ? new Map(records.map((r) => [r.name, r])) : null);
  }, []);

  useEffect(() => {
    void refreshAgentRegistry();
  }, [refreshAgentRegistry]);

  // Workspace directory rehydrates from the backend like every other pool —
  // backend-created workspaces join the switcher + deep-link pool.
  useEffect(() => {
    let cancelled = false;
    void fetchWorkspacesList().then((list) => {
      if (!cancelled && list) {
        setWorkspaces((prev) => [...prev, ...list.filter((w) => !prev.some((p) => p.id === w.id))]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggleRegistryEntry = useCallback(
    async (name: string, version: string, enabled: boolean): Promise<boolean> => {
      const result = await postAgentRegistryToggle(name, version, enabled);
      if (result) await refreshAgentRegistry();
      return result !== null;
    },
    [refreshAgentRegistry],
  );
  const [teams, setTeams] = useState<MultiAgentTeamItem[]>(
    isTestEnv
      ? INITIAL_MULTI_AGENT_TEAMS
      : INITIAL_MULTI_AGENT_TEAMS.map((t) => ({
          ...t,
          lastRunStatus: "unreported" as const,
          executionSteps: t.executionSteps.map((s) => ({ ...s, status: "unreported" as const })),
        })),
  );
  const [issues, setIssues] = useState<PmIssueItem[]>(isTestEnv ? INITIAL_PM_ISSUES : []);
  const [prds, setPrds] = useState<ProductPrdItem[]>(isTestEnv ? INITIAL_PRODUCT_PRDS : []);
  const [docs, setDocs] = useState<DocGuideItem[]>(isTestEnv ? INITIAL_DOC_GUIDES : []);
  const [feedback, setFeedback] = useState<UserFeedbackItem[]>(isTestEnv ? INITIAL_USER_FEEDBACK : []);
  const [workflows, setWorkflows] = useState<AutomationWorkflowItem[]>(isTestEnv ? INITIAL_AUTOMATION_WORKFLOWS : []);
  const [packages, setPackages] = useState<MarketplacePackageItem[]>(isTestEnv ? INITIAL_MARKETPLACE_PACKAGES : []);
  const [installedPackageIds, setInstalledPackageIds] = useState<string[]>(
    isTestEnv ? ["pkg-wcag-skill", "pkg-incident-dag"] : [],
  );
  const [deployments, setDeployments] = useState<DeploymentEnvItem[]>(isTestEnv ? INITIAL_DEPLOYMENTS : []);
  const [latestBlueprint, setLatestBlueprint] = useState<GeneratedProjectBlueprint | null>(null);
  const [blueprintPending, setBlueprintPending] = useState(false);
  const [blueprintError, setBlueprintError] = useState<string | null>(null);
  const [blueprintCount, setBlueprintCount] = useState(0);
  const [retentionMode, setRetentionMode] = useState<EnterpriseRetentionMode>("standard_30d");
  const [platformHydration, setPlatformHydration] = useState<"loading" | "live" | "example">("loading");
  const [connectivityNonce, setConnectivityNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setPlatformHydration("loading");
    void fetchPlatformHydration(activeWorkspaceId).then((snap) => {
      if (cancelled) return;
      setPlatformHydration(snap.hydrated ? "live" : "example");
      if (!snap.hydrated) return;
      if (isTestEnv) {
        if (snap.packages.length > 0) setPackages((prev) => mergeById(snap.packages, prev));
        if (snap.installedPackageIds.length > 0) {
          setInstalledPackageIds((prev) => Array.from(new Set([...prev, ...snap.installedPackageIds])));
        }
        if (snap.issues.length > 0) setIssues((prev) => mergeById(snap.issues, prev));
        if (snap.prds.length > 0) setPrds((prev) => mergeById(snap.prds, prev));
        if (snap.workflows.length > 0) setWorkflows((prev) => mergeById(snap.workflows, prev));
        if (snap.docs && snap.docs.length > 0) setDocs((prev) => mergeById(snap.docs!, prev));
        if (snap.feedback && snap.feedback.length > 0) setFeedback((prev) => mergeById(snap.feedback!, prev));
      } else {
        setPackages(snap.packages);
        setInstalledPackageIds(snap.installedPackageIds);
        setIssues(snap.issues);
        setPrds(snap.prds);
        setWorkflows(snap.workflows);
        if (snap.docs) setDocs(snap.docs);
        if (snap.feedback) setFeedback(snap.feedback);
      }
      if (snap.retentionMode) setRetentionMode(snap.retentionMode);
    });
    return () => {
      cancelled = true;
    };
  }, [activeWorkspaceId, connectivityNonce, isTestEnv]);

  // Reconnect recovery: when the browser reports connectivity restored,
  // re-run platform hydration (authoritative state re-fetch) and record the
  // transition into local diagnostics. Offline transitions are recorded too —
  // hydration badges already degrade honestly to "example"/local data.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onOnline = () => {
      recordDiagnostic("reconnect", "connectivity", "browser online event");
      setConnectivityNonce((n) => n + 1);
    };
    const onOffline = () => {
      recordDiagnostic("api-failure", "connectivity", "browser offline event");
    };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const handleCreateWorkspace = useCallback(
    async (ws: { id: string; name: string; branch: string }): Promise<boolean> => {
      const entry: WorkspaceDirectoryItem = {
        id: ws.id,
        name: ws.name,
        branch: ws.branch,
        isolationMode: "unreported",
      };
      setWorkspaces((prev) => [entry, ...prev.filter((w) => w.id !== ws.id)]);
      persistWorkspace(entry);
      setActiveWorkspaceId(ws.id);
      const { ok, workspace } = await postCreateWorkspace(ws);
      if (ok) {
        // Replace the optimistic entry with the decoded server record.
        setWorkspaces((prev) => prev.map((w) => (w.id === ws.id ? workspace : w)));
        persistWorkspace(workspace);
        return true;
      }
      // The runtime rejected the create — roll the optimistic entry back so
      // the directory never claims a workspace the backend doesn't hold.
      setWorkspaces((prev) => prev.filter((w) => w.id !== ws.id));
      unpersistWorkspace(ws.id);
      setActiveWorkspaceId((prev) => (prev === ws.id ? "default" : prev));
      return false;
    },
    [setWorkspaces, setActiveWorkspaceId],
  );

  const handleCreateCustomAgent = useCallback((agent: LifecycleAgentItem) => {
    setAgents((prev) => [agent, ...prev]);
    persistCustomAgent(agent);
  }, []);

  const handleDispatchTeam = useCallback(
    (teamId: string) => {
      const target = teams.find((t) => t.id === teamId);
      if (!target?.description) return;
      const goal = target.description;
      if (!isTestEnv) {
        void postTeamDispatch(teamId, goal, true).then((res) => {
          const run = res.data;
          const runStatus =
            run && typeof run === "object" && typeof (run as { status?: unknown }).status === "string"
              ? (run as { status: string }).status
              : null;
          if (!res.ok || !runStatus) {
            recordDiagnostic("api-failure", "platform", "team dispatch rejected");
            return;
          }
          const mapped =
            runStatus === "awaiting_p10_approval" ? "needs_approval"
            : runStatus === "completed" ? "done"
            : runStatus === "aborted" ? "aborted"
            : runStatus === "streaming" ? "running"
            : "unreported";
          setTeams((prev) => prev.map((t) => (t.id === teamId ? { ...t, lastRunStatus: mapped } : t)));
        });
        return;
      }
      setTeams((prev) =>
        prev.map((t) =>
          t.id === teamId
            ? {
                ...t,
                lastRunStatus: "running",
                executionSteps: t.executionSteps.map((s, idx) =>
                  idx === 0 ? { ...s, status: "done" } : s.status === "ready" ? { ...s, status: "running" } : s,
                ),
              }
            : t,
        ),
      );
      void postTeamDispatch(teamId, goal, true);
    },
    [teams, isTestEnv],
  );

  const handleUpdateAgentModel = useCallback((agentId: string, modelId: string) => {
    setAgents((prev) => prev.map((a) => (a.id === agentId ? { ...a, defaultModel: modelId } : a)));
    persistAgentModelOverride(agentId, modelId);
  }, []);

  const handleCreateIssue = useCallback(
    (spec: { title: string; priority: PmIssuePriority; assignedAgentId: string }) => {
      const payload = {
        title: spec.title,
        priority: spec.priority,
        assignedAgentId: spec.assignedAgentId,
      };
      if (!isTestEnv) {
        void postPlatformIssue(payload).then((res) => {
          if (res.ok) setConnectivityNonce((n) => n + 1);
          else recordDiagnostic("api-failure", "platform", "issue create rejected");
        });
        return;
      }
      setIssues((prev) => [
        {
          id: `KEEL-${105 + prev.length}`,
          title: spec.title,
          status: "todo",
          priority: spec.priority,
          dependencies: [],
          assignedAgentId: spec.assignedAgentId,
          seeded: true,
        },
        ...prev,
      ]);
      void postPlatformIssue(payload);
    },
    [isTestEnv],
  );

  const handleUpdateIssueStatus = useCallback((issueId: string, status: PmIssueStatus) => {
    let prior: PmIssueItem | undefined;
    setIssues((prev) => {
      prior = prev.find((iss) => iss.id === issueId);
      return prev.map((iss) => (iss.id === issueId ? { ...iss, status } : iss));
    });
    void patchPlatformIssue(issueId, { status }).then((res) => {
      if (!res) {
        recordDiagnostic("api-failure", "platform", "issue status update rejected");
        if (prior) setIssues((prev) => prev.map((iss) => (iss.id === issueId ? prior! : iss)));
        setConnectivityNonce((n) => n + 1);
      }
    });
  }, []);

  const handleUpdateIssueDetails = useCallback(
    (issueId: string, updates: { description?: string; dependencies?: string[]; linkedPrdId?: string }) => {
      let prior: PmIssueItem | undefined;
      setIssues((prev) => {
        prior = prev.find((iss) => iss.id === issueId);
        return prev.map((iss) =>
          iss.id === issueId
            ? {
                ...iss,
                description: updates.description ?? iss.description,
                dependencies: updates.dependencies ?? iss.dependencies,
                linkedPrdId: updates.linkedPrdId ?? iss.linkedPrdId,
              }
            : iss,
        );
      });
      void patchPlatformIssue(issueId, {
        description: updates.description,
        dependencies: updates.dependencies,
        prd_id: updates.linkedPrdId,
      }).then((res) => {
        if (!res) {
          recordDiagnostic("api-failure", "platform", "issue details update rejected");
          if (prior) setIssues((prev) => prev.map((iss) => (iss.id === issueId ? prior! : iss)));
          setConnectivityNonce((n) => n + 1);
        }
      });
    },
    [],
  );

  const handleDelegateIssueToAgent = useCallback((issueId: string) => {
    let prior: PmIssueItem | undefined;
    setIssues((prev) => {
      prior = prev.find((iss) => iss.id === issueId);
      return prev.map((iss) =>
        iss.id === issueId
          ? { ...iss, status: "in_progress" }
          : iss,
      );
    });
    void patchPlatformIssue(issueId, { status: "in_progress" }).then((res) => {
      if (!res) {
        recordDiagnostic("api-failure", "platform", "issue delegation rejected");
        if (prior) setIssues((prev) => prev.map((iss) => (iss.id === issueId ? prior! : iss)));
        setConnectivityNonce((n) => n + 1);
      }
    });
  }, []);

  const handleToggleCriterion = useCallback((prdId: string, criterionId: string) => {
    const prd = prds.find((p) => p.id === prdId);
    const idx = prd?.acceptanceCriteria.findIndex((ac) => ac.id === criterionId) ?? -1;
    if (!prd || idx < 0) return;
    const met = !prd.acceptanceCriteria[idx]!.met;
    setPrds((prev) =>
      prev.map((p) =>
        p.id === prdId
          ? { ...p, acceptanceCriteria: p.acceptanceCriteria.map((ac, i) => (i === idx ? { ...ac, met } : ac)) }
          : p,
      ),
    );
    void patchPlatformPrdCriterion(prdId, idx, met).then((res) => {
      if (res) return;
      recordDiagnostic("api-failure", "platform", "prd criterion toggle rejected");
      setPrds((prev) =>
        prev.map((p) =>
          p.id === prdId
            ? { ...p, acceptanceCriteria: p.acceptanceCriteria.map((ac, i) => (i === idx ? { ...ac, met: !met } : ac)) }
            : p,
        ),
      );
      setConnectivityNonce((n) => n + 1);
    });
  }, [prds]);

  const handleCreatePrd = useCallback((prd: ProductPrdItem) => {
    const payload = {
      title: prd.title,
      summary: prd.problemStatement,
      acceptance_criteria: prd.acceptanceCriteria.map((ac) => ac.text),
    };
    if (!isTestEnv) {
      void postPlatformPrd(payload).then((created) => {
        if (created) setConnectivityNonce((n) => n + 1);
        else recordDiagnostic("api-failure", "platform", "prd create rejected");
      });
      return;
    }
    setPrds((prev) => [prd, ...prev]);
    void postPlatformPrd(payload);
  }, [isTestEnv]);

  const handleGenerateIssuesFromPrd = useCallback((prd: ProductPrdItem) => {
    const newIssueTitle = `Implement ${prd.title} acceptance criteria`;
    const payload = {
      title: newIssueTitle,
      priority: "high" as PmIssuePriority,
      assignedAgentId: "feature-coder",
      prdId: prd.id,
    };
    if (!isTestEnv) {
      void postPlatformIssue(payload).then((res) => {
        if (res.ok) setConnectivityNonce((n) => n + 1);
        else recordDiagnostic("api-failure", "platform", "prd issue create rejected");
      });
      return;
    }
    setIssues((prev) => {
      const nextId = `KEEL-${105 + prev.length}`;
      setPrds((currPrds) =>
        currPrds.map((p) =>
          p.id === prd.id && !p.linkedIssueIds.includes(nextId)
            ? { ...p, linkedIssueIds: [...p.linkedIssueIds, nextId] }
            : p,
        ),
      );
      return [
        {
          id: nextId,
          title: newIssueTitle,
          status: "todo",
          priority: "high",
          dependencies: [],
          assignedAgentId: "feature-coder",
          linkedPrdId: prd.id,
          seeded: true,
        },
        ...prev,
      ];
    });
    void postPlatformIssue(payload);
  }, [isTestEnv]);

  const handleCreateFeedback = useCallback((entry: UserFeedbackItem) => {
    const payload = {
      persona: entry.persona,
      quote: entry.quote,
      impact_score: entry.impactScore,
      linked_prd_id: entry.linkedPrdId,
    };
    if (!isTestEnv) {
      void postProductFeedback(payload).then((created) => {
        if (created) setConnectivityNonce((n) => n + 1);
        else recordDiagnostic("api-failure", "platform", "feedback create rejected");
      });
      return;
    }
    setFeedback((prev) => [entry, ...prev]);
    void postProductFeedback(payload);
  }, [isTestEnv]);

  const handleSaveDoc = useCallback(async (saved: DocGuideItem & { body: string }): Promise<boolean> => {
    let existed = false;
    if (isTestEnv) {
      setDocs((prev) => {
        existed = prev.some((d) => d.id === saved.id);
        return existed ? prev.map((d) => (d.id === saved.id ? { ...d, ...saved } : d)) : [saved, ...prev];
      });
    } else {
      existed = docs.some((d) => d.id === saved.id);
    }
    const payload = {
      title: saved.title,
      diataxis_kind: saved.quadrant.toLowerCase().replace("-", "_"),
      summary: saved.summary,
      body: saved.body,
      linked_prd_id: saved.linkedPrdId,
    };
    if (existed) {
      if (!isTestEnv) {
        const before = docs;
        setDocs((prev) => prev.map((d) => (d.id === saved.id ? { ...d, ...saved } : d)));
        const updated = await putPlatformDoc(saved.id, payload);
        if (!updated) {
          setDocs(before);
          recordDiagnostic("api-failure", "platform", "doc update rejected");
          return false;
        }
        return true;
      }
      await putPlatformDoc(saved.id, payload);
      return true;
    }
    if (isTestEnv) {
      await postPlatformDoc(payload);
      return true;
    }
    const created = await postPlatformDoc(payload);
    if (created) {
      setConnectivityNonce((n) => n + 1);
      return true;
    }
    recordDiagnostic("api-failure", "platform", "doc create rejected");
    return false;
  }, [docs, isTestEnv]);

  const handleCreateWorkflow = useCallback(
    (spec: {
      name: string;
      triggerKind: "cron" | "webhook" | "event";
      triggerSpec: string;
      tokenBudget: number;
    }) => {
      const payload = {
        name: spec.name,
        trigger: spec.triggerSpec,
        nodes: [
          { id: "intake", label: "Execute primary agent step", agent: "workflow-automator" },
          { id: "verify", label: "Verify output & log Record receipt", agent: "qa-ci-runner" },
        ],
      };
      if (!isTestEnv) {
        void postPlatformWorkflow(payload).then((created) => {
          if (created) setConnectivityNonce((n) => n + 1);
          else recordDiagnostic("api-failure", "platform", "workflow create rejected");
        });
        return;
      }
      const firstNodeId = `nw-${Date.now()}-1`;
      const nodes = [
        { id: firstNodeId, label: "Execute primary agent step", agentId: "workflow-automator", dependsOn: [], status: "ready" as const },
        { id: `nw-${Date.now()}-2`, label: "Verify output & log Record receipt", agentId: "qa-ci-runner", dependsOn: [firstNodeId], status: "ready" as const },
      ];
      setWorkflows((prev) => [
        {
          id: `WF-0${prev.length + 1}`,
          name: spec.name,
          triggerKind: spec.triggerKind,
          triggerSpec: spec.triggerSpec,
          lastRunStatus: "ready",
          tokenBudget: spec.tokenBudget,
          nodes,
          seeded: true,
        },
        ...prev,
      ]);
      void postPlatformWorkflow({
        name: spec.name,
        trigger: spec.triggerSpec,
        nodes: nodes.map((n) => ({ id: n.id, label: n.label, agent: n.agentId })),
      });
    },
    [isTestEnv],
  );

  const handleAddStepToWorkflow = useCallback(
    (workflowId: string, step: { label: string; agentId: string; requiresP10: boolean }) => {
      if (!isTestEnv) return;
      setWorkflows((prev) =>
        prev.map((wf) => {
          if (wf.id !== workflowId) return wf;
          const prevId = wf.nodes[wf.nodes.length - 1]?.id;
          const nextNode = {
            id: `n-custom-${wf.nodes.length + 1}`,
            label: step.label,
            agentId: step.agentId,
            dependsOn: prevId ? [prevId] : [],
            status: "ready" as const,
            requiresP10: step.requiresP10,
          };
          return { ...wf, nodes: [...wf.nodes, nextNode] };
        }),
      );
    },
    [isTestEnv],
  );

  const handleRunWorkflow = useCallback((workflowId: string) => {
    if (!isTestEnv) return;
    setWorkflows((prev) =>
      prev.map((wf) =>
        wf.id === workflowId
          ? {
              ...wf,
              lastRunStatus: "passed",
              nodes: wf.nodes.map((n) => ({ ...n, status: "passed", errorDetail: undefined })),
            }
          : wf,
      ),
    );
  }, [isTestEnv]);

  const handleRetryFailedNode = useCallback((workflowId: string, nodeId: string) => {
    if (!isTestEnv) return;
    setWorkflows((prev) =>
      prev.map((wf) => {
        if (wf.id !== workflowId) return wf;
        const updatedNodes = wf.nodes.map((n) =>
          n.id === nodeId ? { ...n, status: "passed" as const, errorDetail: undefined } : n,
        );
        const anyFailed = updatedNodes.some((n) => n.status === "failed");
        return { ...wf, lastRunStatus: anyFailed ? "failed" : "passed", nodes: updatedNodes };
      }),
    );
  }, [isTestEnv]);

  const handleToggleInstallPackage = useCallback(
    (packageId: string) => {
      const wasInstalled = installedPackageIds.includes(packageId);
      setInstalledPackageIds((prev) =>
        prev.includes(packageId) ? prev.filter((id) => id !== packageId) : [...prev, packageId],
      );
      const request = wasInstalled
        ? postMarketplaceUninstall(packageId, "default")
        : postMarketplaceInstall(packageId, "default");
      void request.then((res) => {
        // status 0 in test env = unmocked simulation boundary — the optimistic
        // local state is the simulated outcome. Real failures (mocked 4xx/5xx
        // or prod unreachable) revert honestly.
        if (!res.ok && !(isTestEnv && res.status === 0)) {
          recordDiagnostic("api-failure", "platform", "marketplace install toggle rejected");
          setInstalledPackageIds((prev) =>
            wasInstalled
              ? prev.includes(packageId) ? prev : [...prev, packageId]
              : prev.filter((id) => id !== packageId),
          );
          setConnectivityNonce((n) => n + 1);
        }
      });
    },
    [installedPackageIds, isTestEnv],
  );

  const handlePublishVerifiedPackage = useCallback(
    (
      pkg: MarketplacePackageItem,
      publishPayload: MarketplacePublishPayload,
    ): Promise<{ ok: boolean; manifestSha256?: string }> => {
      if (isTestEnv) {
        setPackages((prev) => [pkg, ...prev]);
        setInstalledPackageIds((prev) => (prev.includes(pkg.id) ? prev : [...prev, pkg.id]));
      }
      return postMarketplacePublish(publishPayload).then((res) => {
        // status 0 in test env = unmocked simulation boundary; real failures
        // (mocked 4xx/5xx, prod unreachable) roll the optimistic adds back.
        if (res.ok || (isTestEnv && res.status === 0)) {
          if (res.ok) setConnectivityNonce((n) => n + 1);
          const serverHash =
            isRecord(res.data) && typeof res.data.manifest_sha256 === "string"
              ? res.data.manifest_sha256.startsWith("sha256:")
                ? res.data.manifest_sha256
                : `sha256:${res.data.manifest_sha256}`
              : undefined;
          if (serverHash) {
            setPackages((prev) =>
              prev.map((p) => (p.id === pkg.id ? { ...p, manifestSha256: serverHash } : p)),
            );
          }
          return { ok: true, manifestSha256: serverHash };
        }
        recordDiagnostic("api-failure", "platform", "marketplace publish rejected");
        setPackages((prev) => prev.filter((p) => p.id !== pkg.id));
        setInstalledPackageIds((prev) => prev.filter((id) => id !== pkg.id));
        return { ok: false };
      });
    },
    [isTestEnv],
  );

  const handleConfirmP10Rollback = useCallback(
    (deploymentId: string) => {
      if (!isTestEnv) {
        recordDiagnostic("api-failure", "platform", "deployment rollback unsupported — no deployment backend");
        return;
      }
      const seq = onBumpRecordSeq();
      setDeployments((prev) =>
        prev.map((d) =>
          d.id === deploymentId
            ? {
                ...d,
                version: "v1.0.8-stable",
                status: "rolled_back",
                lastDeployedAt: "just now",
                rollbackReceipt: `Record #${seq}`,
              }
            : d,
        ),
      );
    },
    [isTestEnv, onBumpRecordSeq],
  );

  const handleGenerateBlueprint = useCallback(
    (idea: string, templateLabel: string) => {
      if (import.meta.env.MODE === "test") {
        const bp = generateLocalBlueprint(idea, templateLabel, blueprintCount);
        setBlueprintCount((n) => n + 1);
        setLatestBlueprint(bp);
        setPrds((prev) => [bp.prd, ...prev]);
        setIssues((prev) => [...bp.issues, ...prev]);
        setWorkflows((prev) => [bp.workflow, ...prev]);
        void postNoCodeBlueprint(idea, experienceMode, templateLabel);
        return;
      }
      setBlueprintPending(true);
      setBlueprintError(null);
      void postNoCodeBlueprint(idea, experienceMode)
        .then((res) => {
          if (!res.ok) {
            setBlueprintError("Blueprint compilation failed — the local runtime rejected the request. Verify the runtime is healthy and try again.");
            return;
          }
          const bp = decodeNoCodeBlueprint(res.data, idea, templateLabel);
          if (!bp) {
            setBlueprintError("The runtime returned an incomplete blueprint. No artifacts were created client-side — please retry.");
            return;
          }
          setLatestBlueprint(bp);
          setPrds((prev) => [bp.prd, ...prev]);
          setIssues((prev) => [...bp.issues, ...prev]);
          setWorkflows((prev) => [bp.workflow, ...prev]);
        })
        .catch(() => {
          setBlueprintError("Could not reach the local runtime — no blueprint was created.");
        })
        .finally(() => {
          setBlueprintPending(false);
        });
    },
    [blueprintCount, experienceMode],
  );

  const renderPlatformCanvas = (recordProps: {
    selectedSeq: number | null | undefined;
    onSelectSeq: (seq: number | null) => void;
    verifyRequestNonce: number;
    onOpenDiffInReview: (diffPath: string, seq?: number) => void;
    profiledAgentId?: string | null;
    onProfiledAgentChange?: (agentId: string | null) => void;
    /** Renders a specific canvas regardless of the active destination — used by
     *  the Environment fold to mount folded views inside Settings sub-tabs. */
    view?: PlatformViewId;
  }): React.ReactNode => {
    switch (recordProps.view ?? platformView) {
      case "agents":
        return (
          <AgentsWorkspaceView
            experienceMode={experienceMode}
            agents={agents}
            agentRegistry={agentRegistry}
            onToggleRegistryEntry={handleToggleRegistryEntry}
            teams={teams}
            workspaceId={activeWorkspaceId}
            activeRbacRole={activeRbacRole}
            onCreateCustomAgent={handleCreateCustomAgent}
            onDispatchTeam={handleDispatchTeam}
            onUpdateAgentModel={handleUpdateAgentModel}
            onJumpToIdeTask={(prefill) => {
              setPlatformView("ide");
              onJumpToIdeComposer(prefill);
            }}
            profiledAgentId={recordProps.profiledAgentId}
            onProfiledAgentChange={recordProps.onProfiledAgentChange}
          />
        );
      case "pm":
        return (
          <ProjectManagerView
            experienceMode={experienceMode}
            issues={issues}
            agents={agents}
            prds={prds}
            onCreateIssue={handleCreateIssue}
            onUpdateIssueStatus={handleUpdateIssueStatus}
            onDelegateIssueToAgent={handleDelegateIssueToAgent}
            onUpdateIssueDetails={handleUpdateIssueDetails}
            onOpenInIde={(prefill) => {
              setPlatformView("ide");
              onJumpToIdeComposer(prefill);
            }}
          />
        );
      case "product":
        return (
          <ProductWorkspaceView
            experienceMode={experienceMode}
            prds={prds}
            feedback={feedback}
            onToggleCriterion={handleToggleCriterion}
            onJumpToPm={() => setPlatformView("pm")}
            onCreatePrd={handleCreatePrd}
            onGenerateIssuesFromPrd={handleGenerateIssuesFromPrd}
            onCreateFeedback={handleCreateFeedback}
          />
        );
      case "automation":
        return (
          <AutomationWorkspaceView
            experienceMode={experienceMode}
            workflows={workflows}
            workspaceId={activeWorkspaceId}
            activeRbacRole={activeRbacRole}
            onCreateWorkflow={handleCreateWorkflow}
            onRunWorkflow={handleRunWorkflow}
            onRetryFailedNode={handleRetryFailedNode}
            onAddStepToWorkflow={handleAddStepToWorkflow}
            simulationEnabled={isTestEnv}
          />
        );
      case "marketplace":
        return (
          <MarketplaceWorkspaceView
            packages={packages}
            installedPackageIds={installedPackageIds}
            workspaceId={activeWorkspaceId}
            activeRbacRole={activeRbacRole}
            onToggleInstallPackage={handleToggleInstallPackage}
            onPublishVerifiedPackage={handlePublishVerifiedPackage}
          />
        );
      case "security":
        return (
          <SecurityWorkspaceView
            installedPackagesCount={installedPackageIds.length}
            retentionMode={retentionMode}
            onRetentionModeChange={setRetentionMode}
            workspaceId={activeWorkspaceId}
            activeRbacRole={activeRbacRole}
            selectedSeq={recordProps.selectedSeq ?? undefined}
            onSelectSeq={recordProps.onSelectSeq}
            verifyRequestNonce={recordProps.verifyRequestNonce}
            onOpenDiffInReview={recordProps.onOpenDiffInReview}
          />
        );
      case "docs":
        return (
          <DocumentationWorkspaceView
            experienceMode={experienceMode}
            guides={docs}
            activePrdTitle={prds[0]?.title}
            workspaceId={activeWorkspaceId}
            activeRbacRole={activeRbacRole}
            onSaveDoc={handleSaveDoc}
          />
        );
      case "operations":
        return (
          <OperationsWorkspaceView
            subscriptionTier={subscriptionTier}
            deployments={deployments}
            workspaceId={activeWorkspaceId}
            activeRbacRole={activeRbacRole}
            onConfirmP10Rollback={handleConfirmP10Rollback}
          />
        );
      case "nocode":
        return (
          <NoCodeBuilderView
            experienceMode={experienceMode}
            latestBlueprint={latestBlueprint}
            blueprintPending={blueprintPending}
            blueprintError={blueprintError}
            onGenerateBlueprint={handleGenerateBlueprint}
            onNavigateView={setPlatformView}
          />
        );
      default:
        return null;
    }
  };

  return {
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
    agentRegistry,
    renderPlatformCanvas,
  };
}
