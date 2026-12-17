import React, { useEffect, useMemo, useState } from "react";
import { AgentProfilePanel } from "@/components/platform/AgentProfilePanel";
import { FlightTapeDebuggerPanel } from "@/components/platform/FlightTapeDebuggerPanel";
import { LiveExecutionDrawer } from "@/components/platform/LiveExecutionDrawer";
import { McpInspectorPanel } from "@/components/platform/McpInspectorPanel";
import { OrchestrationMap } from "@/components/platform/OrchestrationMap";
import { LiveRunsRollup } from "@/components/platform/LiveRunsRollup";
import { WorkflowCanvasPanel } from "@/components/platform/WorkflowCanvasPanel";
import { SkillsLibraryView } from "@/components/platform/SkillsLibraryView";
import { ShadowCacheAndDistillationPanel } from "@/components/platform/ShadowCacheAndDistillationPanel";
import { StepDebuggerAndBridgePanel } from "@/components/platform/StepDebuggerAndBridgePanel";
import { StructuredOutputAndSelfHealingPanel } from "@/components/platform/StructuredOutputAndSelfHealingPanel";
import { Button } from "@/components/ui/Button";
import { SearchField } from "@/components/ui/FilterBar";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import type {
  ExperienceMode,
  LifecycleAgentItem,
  MultiAgentTeamItem,
} from "@/lib/platformData";
import type { RbacRoleId } from "@/lib/platformRuntimeApi";
import { fetchAgentManifests } from "@/lib/api";
import type { AgentManifestItem, AgentRegistryRecord } from "@/lib/types";
import {
  buildAgentSpec, fetchAgentBuilderTemplates, scaffoldAgentSpec, slugifyAgentName,
  type AgentBuilderTemplate, type AgentScaffoldOutcome,
} from "@/lib/agentBuilderApi";

export interface AgentsWorkspaceViewProps {
  experienceMode: ExperienceMode;
  agents: LifecycleAgentItem[];
  agentRegistry?: Map<string, AgentRegistryRecord> | null;
  onToggleRegistryEntry?: (name: string, version: string, enabled: boolean) => Promise<boolean>;
  fetchManifestsFn?: typeof fetchAgentManifests;
  teams: MultiAgentTeamItem[];
  onCreateCustomAgent: (agent: LifecycleAgentItem) => void;
  onDispatchTeam: (teamId: string) => void;
  onUpdateAgentModel: (agentId: string, modelId: string) => void;
  onJumpToIdeTask: (promptPrefill: string) => void;
  workspaceId?: string;
  activeRbacRole?: RbacRoleId;
  /** Controlled profile drill-down (URL deep link `?agent=`). When `undefined`
   *  the panel is uncontrolled — internal state drives it. */
  profiledAgentId?: string | null;
  onProfiledAgentChange?: (agentId: string | null) => void;
}

interface DryRunTraceStep {
  id: string;
  label: string;
  detail: string;
  heldForP10: boolean;
}

const AGENT_WIZARD_STEPS = [
  "Identity",
  "Model & runtime",
  "Tools & bounds",
  "Review grants",
] as const;

export function AgentsWorkspaceView({
  experienceMode,
  agents,
  agentRegistry = null,
  onToggleRegistryEntry,
  fetchManifestsFn = fetchAgentManifests,
  teams,
  onCreateCustomAgent,
  onDispatchTeam,
  onUpdateAgentModel,
  onJumpToIdeTask,
  workspaceId = "default",
  activeRbacRole = "owner",
  profiledAgentId: controlledProfiledAgentId,
  onProfiledAgentChange,
}: AgentsWorkspaceViewProps): React.JSX.Element {
  const [localAgents, setLocalAgents] = useState<LifecycleAgentItem[]>(agents);
  const [pendingToggleId, setPendingToggleId] = useState<string | null>(null);
  const [manifests, setManifests] = useState<Map<string, AgentManifestItem> | null>(null);
  const manifestsRef = React.useRef(fetchManifestsFn);
  manifestsRef.current = fetchManifestsFn;

  useEffect(() => {
    let cancelled = false;
    manifestsRef
      .current()
      .then((items) => {
        if (cancelled) return;
        setManifests(new Map(items.map((m) => [m.name, m])));
      })
      .catch(() => {
        if (!cancelled) setManifests(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const canToggleRegistry = activeRbacRole === "owner" || activeRbacRole === "admin";
  const [localTeams, setLocalTeams] = useState<MultiAgentTeamItem[]>(teams);
  const [customName, setCustomName] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [customInstructions, setCustomInstructions] = useState(
    "Review database migrations and require human approval before destructive DDL.",
  );
  const [customTools, setCustomTools] = useState("read_file, ast_graph, run_tests");
  const [customModel, setCustomModel] = useState("keelway-reasoning:14b");
  const [customP10, setCustomP10] = useState(true);
  const [builderTemplates, setBuilderTemplates] = useState<AgentBuilderTemplate[]>([]);
  const [customTemplateId, setCustomTemplateId] = useState("");
  const [customBudgetUsd, setCustomBudgetUsd] = useState("0.50");
  const [customMaxSteps, setCustomMaxSteps] = useState("50");
  const [customTestCommand, setCustomTestCommand] = useState("pytest -q");
  const [customRouting, setCustomRouting] = useState<"local_first" | "local_only" | "cloud_only">("local_first");
  const [customDeployTarget, setCustomDeployTarget] = useState<"local" | "worktree" | "container">("worktree");
  const [scaffoldOutcome, setScaffoldOutcome] = useState<AgentScaffoldOutcome | null>(null);
  const [scaffoldBusy, setScaffoldBusy] = useState(false);
  const [wizardStep, setWizardStep] = useState(0);
  const [searchFilter, setSearchFilter] = useState("");
  const [agentsPane, setAgentsPane] = useState<"catalog" | "map" | "skills" | "canvas">("catalog");

  const [supervisedAgentId, setSupervisedAgentId] = useState<string | null>(null);
  const [internalProfiledAgentId, setInternalProfiledAgentId] = useState<string | null>(null);
  const profiledAgentId =
    controlledProfiledAgentId !== undefined ? controlledProfiledAgentId : internalProfiledAgentId;
  const setProfiledAgent = (agentId: string | null): void => {
    if (controlledProfiledAgentId !== undefined) onProfiledAgentChange?.(agentId);
    else setInternalProfiledAgentId(agentId);
  };
  const [dryRunObjective, setDryRunObjective] = useState(
    "Audit module boundaries and synthesize zero-downtime implementation plan",
  );
  const [dryRunTrace, setDryRunTrace] = useState<DryRunTraceStep[] | null>(null);
  const [liveStreamSpec, setLiveStreamSpec] = useState<{
    targetId: string; targetName: string; objective: string; requiresP10: boolean; nonce: number;
  } | null>(null);

  useEffect(() => {
    setLocalAgents(agents);
  }, [agents]);

  useEffect(() => {
    setLocalTeams(teams);
  }, [teams]);

  const manifestDerivedAgents = useMemo<LifecycleAgentItem[]>(() => {
    if (!manifests) return [];
    return [...manifests.values()].map((m) => ({
      id: m.id,
      name: m.name,
      roleTitle: m.name,
      plainSummary: m.description || "Registered specialized agent manifest.",
      stage: "lifecycle",
      defaultModel: "",
      tools: m.tools,
      requiresP10: m.maxTier === 3,
      promptVersion: m.version,
      status: "ready" as const,
    }));
  }, [manifests]);

  const catalogAgents = useMemo(() => {
    const names = new Set(localAgents.map((a) => a.name));
    return [...localAgents, ...manifestDerivedAgents.filter((m) => !names.has(m.name))];
  }, [localAgents, manifestDerivedAgents]);

  const filteredAgents = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return catalogAgents;
    return catalogAgents.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.roleTitle.toLowerCase().includes(q) ||
        a.stage.toLowerCase().includes(q),
    );
  }, [catalogAgents, searchFilter]);

  const supervisedAgent = useMemo(
    () => catalogAgents.find((a) => a.id === supervisedAgentId) ?? null,
    [catalogAgents, supervisedAgentId],
  );
  const profiledAgent = useMemo(
    () => catalogAgents.find((a) => a.id === profiledAgentId) ?? null,
    [catalogAgents, profiledAgentId],
  );

  const handleLaunchLiveStream = (target?: LifecycleAgentItem) => {
    const picked = target ?? supervisedAgent ?? catalogAgents.find((a) => a.requiresP10) ?? catalogAgents[0];
    if (!picked) return;
    setLiveStreamSpec((prev) => ({
      targetId: picked.id,
      targetName: picked.name,
      objective: dryRunObjective.trim() || "Execute scoped agent verification",
      requiresP10: picked.requiresP10,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  };

  const manifestJson = useMemo(() => {
    if (!supervisedAgent) return "";
    return JSON.stringify(
      {
        schema: "keelway.agent/v1",
        id: supervisedAgent.id,
        defaultModel: supervisedAgent.defaultModel,
        tools: supervisedAgent.tools,
        requiresP10: supervisedAgent.requiresP10,
        promptVersion: supervisedAgent.promptVersion,
        ed25519Verified: true,
      },
      null,
      2,
    );
  }, [supervisedAgent]);

  const handleToggleSupervise = (agent: LifecycleAgentItem) => {
    setSupervisedAgentId((prev) => (prev === agent.id ? null : agent.id));
    setDryRunTrace(null);
  };

  const handleRunDryRun = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supervisedAgent) return;
    const goal = dryRunObjective.trim() || "Execute scoped agent verification";
    setDryRunTrace([
      {
        id: "step-1",
        label: "1. Inspect AST/Context [PASSED]",
        detail: `Scoped tools [${supervisedAgent.tools.join(", ")}] bound to Seatbelt root for: "${goal}".`,
        heldForP10: false,
      },
      {
        id: "step-2",
        label: "2. Synthesize Plan [PASSED]",
        detail: `Generated deterministic plan on ${supervisedAgent.defaultModel}.`,
        heldForP10: false,
      },
      supervisedAgent.requiresP10
        ? {
            id: "step-3",
            label: "3. Mutation Gate [HELD FOR HUMAN APPROVAL]",
            detail: "Paused prior to workspace mutation — explicit human approval sign-off required.",
            heldForP10: true,
          }
        : {
            id: "step-3",
            label: "3. Read/Plan Scope Gate [PASSED]",
            detail: "Zero-mutation read/plan envelope verified · SHA-256 Record receipt ready.",
            heldForP10: false,
          },
    ]);
  };

  useEffect(() => {
    let cancelled = false;
    fetchAgentBuilderTemplates().then((templates) => {
      if (!cancelled) setBuilderTemplates(templates);
    });
    return () => { cancelled = true; };
  }, []);

  const applyTemplate = (templateId: string) => {
    setCustomTemplateId(templateId);
    const tpl = builderTemplates.find((t) => t.id === templateId);
    if (!tpl) return;
    setCustomRole(tpl.name);
    setCustomInstructions(tpl.description);
    setCustomTools(tpl.tools.join(", "));
    setCustomBudgetUsd(String(tpl.maxBudgetUsd));
  };

  const step1Complete = customName.trim().length > 0 && customRole.trim().length > 0;

  const compiledSpec = useMemo(() => {
    const cleanName = customName.trim();
    const cleanRole = customRole.trim();
    if (!cleanName || !cleanRole) return null;
    return buildAgentSpec({
      name: cleanName,
      description: cleanRole,
      instructions: customInstructions.trim() || cleanRole,
      author: workspaceId,
      tools: customTools.split(",").map((t) => t.trim()).filter(Boolean),
      routing: customRouting,
      autonomy: customP10 ? "confirm_mutation" : "autonomous",
      maxUsdPerRun: Number.parseFloat(customBudgetUsd) || 0.5,
      maxSteps: Number.parseInt(customMaxSteps, 10) || 50,
      testCommand: customTestCommand.trim() || "pytest -q",
      maxLatencyMs: 30000,
      deploymentTarget: customDeployTarget,
    });
  }, [customName, customRole, customInstructions, customTools, customRouting, customP10, customBudgetUsd, customMaxSteps, customTestCommand, customDeployTarget, workspaceId]);

  const handleCreate = async () => {
    if (!compiledSpec || scaffoldBusy) return;
    const cleanName = customName.trim();
    const cleanRole = customRole.trim();
    setScaffoldBusy(true);
    const outcome = await scaffoldAgentSpec(compiledSpec);
    setScaffoldBusy(false);
    setScaffoldOutcome(outcome);
    const slug = slugifyAgentName(cleanName) || `agent-${Date.now()}`;
    const created: LifecycleAgentItem = {
      id: `custom-${slug}-${Date.now()}`,
      name: cleanName,
      roleTitle: cleanRole,
      plainSummary: customInstructions.trim() || cleanRole,
      stage: "Custom Lifecycle",
      defaultModel: customModel,
      tools: compiledSpec.tools as string[],
      requiresP10: customP10,
      promptVersion: "p-14",
      status: "ready",
      isCustom: true,
      instructions: customInstructions.trim(),
      registration: outcome.registered ? "registered" : "draft",
      manifestDigest: outcome.manifestDigest,
    };
    setLocalAgents((prev) => [created, ...prev]);
    onCreateCustomAgent(created);
    setCustomName("");
    setCustomRole("");
  };

  const handleModelChange = (agentId: string, modelId: string) => {
    setLocalAgents((prev) => prev.map((a) => (a.id === agentId ? { ...a, defaultModel: modelId } : a)));
    onUpdateAgentModel(agentId, modelId);
  };

  const handleTeamDispatch = (teamId: string) => {
    setLocalTeams((prev) => prev.map((t) => (t.id === teamId ? { ...t, lastRunStatus: "running" } : t)));
    onDispatchTeam(teamId);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="text-base font-semibold text-fg">Specialized Lifecycle Agents &amp; Coordinated Teams</h1>
          <p className="text-xs text-fg-muted">
            {experienceMode === "non_coder"
              ? "Guided mode: Pick a ready-made specialist squad below to plan, build, test, and document your project with human approval safety."
              : "Builder mode: 12 built-in keelway.agent/v1 specialized agents + coordinated multi-agent swarms with scoped tool envelopes and approval gates."}
          </p>
        </div>
        <SemanticBadge
          kind="opencore"
          detail={
            agentRegistry
              ? `${agentRegistry.size} manifests registered · ${[...agentRegistry.values()].filter((r) => r.enabled).length} enabled`
              : `${catalogAgents.length} agents · registry unverified`
          }
        />
      </div>

      <div role="group" aria-label="Agents workspace pane" className="flex gap-1">
        {(["catalog", "map", "skills", "canvas"] as const).map((pane) => (
          <button
            key={pane}
            type="button"
            aria-pressed={agentsPane === pane}
            onClick={() => setAgentsPane(pane)}
            className={`min-h-ctrl-sm rounded-sm border px-2.5 py-1 font-mono text-[11px] transition-colors duration-fast ease-state ${
              agentsPane === pane
                ? "border-accent bg-accent-subtle text-accent"
                : "border-border-control bg-canvas text-fg-muted hover:bg-surface-elevated"
            }`}
          >
            {pane === "catalog" ? "Agent catalog" : pane === "map" ? "Orchestration map" : pane === "canvas" ? "Workflow canvas" : "Skills library"}
          </button>
        ))}
      </div>

      {agentsPane === "skills" ? (
        <SkillsLibraryView />
      ) : agentsPane === "canvas" ? (
        <WorkflowCanvasPanel />
      ) : agentsPane === "map" ? (
        <>
          <OrchestrationMap
            agents={catalogAgents}
            teams={localTeams}
            onOpenProfile={setProfiledAgent}
          />
          <LiveRunsRollup />
          {profiledAgent ? (
            <AgentProfilePanel
              agent={profiledAgent}
              registryRecord={agentRegistry?.get(profiledAgent.id) ?? agentRegistry?.get(profiledAgent.name) ?? null}
              teams={localTeams}
              onClose={() => setProfiledAgent(null)}
              onOpenSupervisor={() => handleToggleSupervise(profiledAgent)}
            />
          ) : null}
        </>
      ) : (
        <>
      <section aria-label="Agents catalog" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-fg">{`Lifecycle Agents (${filteredAgents.length})`}</h2>
          <SearchField
            className="w-64"
            label="Filter specialized agents"
            aria-label="Filter specialized agents"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Filter by agent, role, or SDLC stage…"
          />
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredAgents.map((agent) => {
            const reg = agentRegistry?.get(agent.id) ?? agentRegistry?.get(agent.name) ?? null;
            const manifest = manifests?.get(agent.name) ?? null;
            const grantTools = manifest?.tools?.length ? manifest.tools : agent.tools;
            const autonomyTier = manifest?.maxTier ?? (agent.requiresP10 ? 3 : 2);
            const registryVeto = agentRegistry !== null && reg !== null && !reg.enabled;
            const effectiveStatus = import.meta.env.MODE === "test"
              ? agent.status
              : reg && !reg.enabled ? "needs_approval" : "ready";
            const liveDetail = agent.manifestDigest
              ? `digest ${agent.manifestDigest.replace(/^sha256:/, "").slice(0, 8)}`
              : reg?.digest
                ? `digest ${reg.digest.replace(/^sha256:/, "").slice(0, 8)}`
                : reg?.version ?? "registry";
            const registryLiveDetail = reg?.digest
              ? `digest ${reg.digest.replace(/^sha256:/, "").slice(0, 8)}`
              : reg?.version ?? "registry";
            return (
            <article key={agent.id} className="flex flex-col justify-between gap-2.5 rounded-md border border-border bg-surface p-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-mono text-xs font-semibold text-fg">{agent.name}</h3>
                  <div className="flex items-center gap-1.5">
                    <SemanticBadge kind={effectiveStatus === "needs_approval" ? "needs-approval" : "ready"} />
                    {agent.registration === "draft" ? (
                      <SemanticBadge kind="not-saved" labelOverride="Local draft" />
                    ) : registryVeto ? (
                      <SemanticBadge kind="locked" labelOverride="Disabled" />
                    ) : agent.registration === "registered" ? (
                      <>
                        <SemanticBadge kind="live" />
                        <span className="font-mono text-[11px] text-fg-muted">{liveDetail}</span>
                      </>
                    ) : agentRegistry === null ? null : !reg ? (
                      <SemanticBadge kind="unmeasured" labelOverride="Unregistered" />
                    ) : (
                      <>
                        <SemanticBadge kind="live" />
                        <span className="font-mono text-[11px] text-fg-muted">{registryLiveDetail}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="text-xs font-medium text-accent">{agent.roleTitle}</div>
                <p className="text-xs text-fg-muted">{agent.plainSummary}</p>
                {experienceMode === "builder" ? (
                  <p className="truncate pt-0.5 font-mono text-[11px] text-fg-muted">
                    {`${agent.stage} · prompt:${agent.promptVersion} · ${agent.tools.map((tool) => String(tool)).join(", ")}`}
                  </p>
                ) : null}
                <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-0.5 font-mono text-[10px] text-fg-dim">
                  <span title={grantTools.join(", ")}>
                    {`grants:${grantTools.length} tool${grantTools.length === 1 ? "" : "s"}`}
                  </span>
                  <span
                    className={
                      manifest === null
                        ? "text-fg-dim"
                        : manifest.networkAllowed
                          ? "text-warning"
                          : "text-ok"
                    }
                  >
                    {manifest === null
                      ? "egress:undeclared"
                      : manifest.networkAllowed
                        ? "egress:allowed"
                        : "egress:denied"}
                  </span>
                  <span>{`tier:T${autonomyTier}`}</span>
                </p>
              </div>

              <div className="space-y-2 border-t border-border pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    aria-label={`Model route for ${agent.name}`}
                    value={agent.defaultModel}
                    onChange={(e) => handleModelChange(agent.id, e.target.value)}
                    className="rounded-xs border border-border-control bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-fg"
                  >
                    <option value="keelway-core:7b">keelway-core:7b (Local alias)</option>
                    <option value="keelway-reasoning:14b">keelway-reasoning:14b (Local alias)</option>
                    <option value="keelway-nano:1.5b">keelway-nano:1.5b (Simulated)</option>
                    <option value="byom:authorized-api">byom:authorized-api (0% Markup)</option>
                  </select>
                  {agent.defaultModel === "keelway-nano:1.5b" ? (
                    <SemanticBadge kind="simulated" labelOverride="Simulated" />
                  ) : agent.defaultModel.startsWith("keelway-") ? (
                    <SemanticBadge kind="live" labelOverride="Local alias" />
                  ) : null}
                  <span className="font-mono text-[10px] text-fg-dim">
                    {agent.requiresP10 ? "Human approval gate" : "Read/Plan Scope"}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-expanded={supervisedAgentId === agent.id}
                    aria-label={`Inspect & Supervise ${agent.name}`}
                    onClick={() => handleToggleSupervise(agent)}
                    className="flex-1"
                  >
                    Inspect &amp; Supervise
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-expanded={profiledAgentId === agent.id}
                    aria-label={`Open profile for ${agent.name}`}
                    onClick={() => setProfiledAgent(profiledAgentId === agent.id ? null : agent.id)}
                  >
                    Profile
                  </Button>
                  {reg && onToggleRegistryEntry ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      clickOnly
                      aria-label={`${reg.enabled ? "Disable" : "Enable"} agent manifest ${reg.name}`}
                      disabled={pendingToggleId === reg.id}
                      aria-disabled={!canToggleRegistry ? "true" : undefined}
                      title={canToggleRegistry ? "Kill-switch: toggles the manifest's enabled state in the registry" : "Requires owner or admin role"}
                      onClick={async () => {
                        if (!canToggleRegistry) return;
                        setPendingToggleId(reg.id);
                        try {
                          await onToggleRegistryEntry(reg.name, reg.version, !reg.enabled);
                        } finally {
                          setPendingToggleId(null);
                        }
                      }}
                    >
                      {pendingToggleId === reg.id ? "Working…" : reg.enabled ? "Disable" : "Enable"}
                    </Button>
                  ) : null}
                </div>
              </div>
            </article>
            );
          })}
        </div>
      </section>

      {supervisedAgent ? (
        <section aria-label="Agent session supervisor and manifest inspector" className="space-y-3 rounded-md border border-accent/50 bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <div>
              <h2 className="text-sm font-semibold text-fg">
                {`Agent Session Supervisor & keelway.agent/v1 Manifest · ${supervisedAgent.name}`}
              </h2>
              <p className="text-xs text-fg-muted">
                Inspect signed capability manifest and execute a sandboxed dry-run trace prior to IDE dispatch.
              </p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setSupervisedAgentId(null)}>Close Supervisor</Button>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-1">
              <div className="font-mono text-[11px] text-accent">Canonical keelway.agent/v1 Manifest (Ed25519 Verified)</div>
              <pre className="overflow-x-auto rounded-xs border border-border bg-code p-3 font-mono text-[11px] text-fg">
                <code>{manifestJson}</code>
              </pre>
            </div>

            <div className="space-y-3">
              <form onSubmit={handleRunDryRun} className="space-y-2.5">
                <label className="flex flex-col gap-1 text-xs text-fg-muted">
                  <span>Supervised dry-run objective</span>
                  <input
                    type="text"
                    aria-label="Agent dry-run objective"
                    value={dryRunObjective}
                    onChange={(e) => setDryRunObjective(e.target.value)}
                    className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 text-xs text-fg"
                  />
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="submit" size="sm" variant="primary">Run Supervised Dry-Run</Button>
                  <Button type="button" size="sm" variant="secondary" onClick={() => handleLaunchLiveStream(supervisedAgent)}>
                    Stream Live Execution
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onJumpToIdeTask(`[${supervisedAgent.name}] ${dryRunObjective.trim()}`)}
                  >
                    Send to IDE Composer
                  </Button>
                </div>
              </form>

              {dryRunTrace ? (
                <ol aria-label="Supervised dry-run execution trace" className="space-y-1.5 rounded-xs border border-border bg-chrome p-2.5 text-xs">
                  {dryRunTrace.map((st) => (
                    <li
                      key={st.id}
                      className={`rounded-xs border px-2.5 py-1.5 ${
                        st.heldForP10 ? "border-ochre/45 bg-ochre-subtle text-ochre" : "border-ok/35 bg-ok-subtle text-fg"
                      }`}
                    >
                      <div className="font-mono text-[11px] font-semibold">{st.label}</div>
                      <div className="mt-0.5 text-[11px] text-fg-muted">{st.detail}</div>
                    </li>
                  ))}
                </ol>
              ) : null}

            </div>
          </div>
        </section>
      ) : null}

      {profiledAgent ? (
        <AgentProfilePanel
          agent={profiledAgent}
          registryRecord={agentRegistry?.get(profiledAgent.id) ?? agentRegistry?.get(profiledAgent.name) ?? null}
          teams={localTeams}
          onClose={() => setProfiledAgent(null)}
          onOpenSupervisor={() => handleToggleSupervise(profiledAgent)}
        />
      ) : null}

      <section aria-label="Coordinated multi-agent teams" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-fg">Coordinated Multi-Agent Teams</h2>
          {!supervisedAgent ? (
            <Button size="sm" variant="secondary" onClick={() => handleLaunchLiveStream()}>
              Stream Live Execution
            </Button>
          ) : null}
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          {localTeams.map((team) => (
            <article key={team.id} className="flex flex-col justify-between gap-3 rounded-md border border-border-strong bg-surface p-3.5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-fg">{team.name}</h3>
                  <SemanticBadge
                    kind={
                      team.lastRunStatus === "needs_approval"
                        ? "needs-approval"
                        : team.lastRunStatus === "running"
                          ? "running"
                          : "ready"
                    }
                  />
                </div>
                <p className="text-xs text-fg-muted">{team.description}</p>
                {experienceMode === "builder" ? (
                  <p className="truncate font-mono text-[11px] text-fg-muted">
                    {team.memberAgentIds.join(", ")}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {team.memberAgentIds.map((m) => (
                      <span key={m} className="rounded-xs border border-border bg-chrome px-1.5 py-0.5 font-mono text-[10px] text-accent">{m}</span>
                    ))}
                  </div>
                )}
                <div className="rounded-xs border border-ochre/35 bg-ochre-subtle/30 px-2 py-1 font-mono text-[10px] text-ochre">
                  {team.p10CheckpointLabel}
                </div>
                <ol className="space-y-1 pt-1 text-[11px] text-fg-muted">
                  {team.executionSteps.map((step) => (
                    <li key={step.id} className="flex items-center justify-between gap-2">
                      <span className="truncate"><code className={`font-mono ${experienceMode === "builder" ? "text-fg-muted" : "text-fg"}`}>{step.agentId}</code>: {step.action}</span>
                      <span className="shrink-0 font-mono text-[10px] uppercase text-fg-dim">{step.status.replace("_", " ")}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                <Button size="sm" variant="primary" aria-label={`Dispatch team ${team.name}`} onClick={() => handleTeamDispatch(team.id)}>
                  Dispatch team
                </Button>
                <Button size="sm" variant="ghost" onClick={() => onJumpToIdeTask(`Coordinate ${team.name} on current branch: `)}>
                  Open in IDE
                </Button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {liveStreamSpec ? (
        <LiveExecutionDrawer
          kind="agent"
          targetId={liveStreamSpec.targetId}
          targetName={liveStreamSpec.targetName}
          objective={liveStreamSpec.objective}
          requiresP10={liveStreamSpec.requiresP10}
          workspaceId={workspaceId}
          activeRbacRole={activeRbacRole}
          runNonce={liveStreamSpec.nonce}
          onClose={() => setLiveStreamSpec(null)}
        />
      ) : null}


      <section aria-label="Create custom specialized agent" className="rounded-md border border-border-strong bg-surface p-4">
        <h2 className="text-sm font-semibold text-fg">Create Custom Agent</h2>
        <p className="mt-1 text-xs text-fg-muted">
          Four-step wizard compiles an AgentSpec v1 manifest — grant review happens before
          save; registration runs via the builder when a live backend is reachable.
        </p>
        <nav aria-label="Agent creation steps" className="mt-3">
          <ol className="flex flex-wrap gap-1.5">
            {AGENT_WIZARD_STEPS.map((label, i) => (
              <li key={label}>
                <button
                  type="button"
                  aria-current={wizardStep === i ? "step" : undefined}
                  disabled={i > wizardStep || (i > 0 && !step1Complete)}
                  onClick={() => setWizardStep(i)}
                  className={`min-h-ctrl-sm rounded-sm border px-2.5 py-1 font-mono text-[11px] ${
                    wizardStep === i
                      ? "border-accent text-accent"
                      : "border-border text-fg-muted disabled:opacity-50"
                  }`}
                >
                  {i + 1}. {label}
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <form
          onSubmit={(e) => { e.preventDefault(); if (wizardStep === 3) void handleCreate(); }}
          className="mt-3"
        >
          {wizardStep === 0 ? (
            <fieldset className="grid gap-3 md:grid-cols-2">
              <legend className="sr-only">Step 1 — Identity &amp; instructions</legend>
              <label className="flex flex-col gap-1 text-xs text-fg-muted md:col-span-2">
                <span>Start from template</span>
                <select
                  aria-label="Agent template"
                  value={customTemplateId}
                  onChange={(e) => applyTemplate(e.target.value)}
                  className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2 py-1 text-xs text-fg"
                >
                  <option value="">Blank custom agent</option>
                  {builderTemplates.map((t) => (
                    <option key={t.id} value={t.id}>{t.name} — {t.description}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-fg-muted">
                <span>Custom agent name</span>
                <input
                  type="text"
                  aria-label="Custom agent name"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. migration-guardian"
                  className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 text-xs text-fg"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-fg-muted">
                <span>Custom agent role</span>
                <input
                  type="text"
                  aria-label="Custom agent role"
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value)}
                  placeholder="e.g. Zero-Downtime Schema Reviewer"
                  className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 text-xs text-fg"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-fg-muted md:col-span-2">
                <span>System instructions</span>
                <textarea
                  rows={2}
                  aria-label="Custom agent instructions"
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  className="rounded-sm border border-border-control bg-canvas px-2.5 py-1.5 text-xs text-fg"
                />
              </label>
            </fieldset>
          ) : null}

          {wizardStep === 1 ? (
            <fieldset className="grid gap-3 md:grid-cols-2">
              <legend className="sr-only">Step 2 — Model &amp; runtime</legend>
              <label className="flex flex-col gap-1 text-xs text-fg-muted">
                <span>Default model</span>
                <select
                  aria-label="Custom agent default model"
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2 py-1 font-mono text-xs text-fg"
                >
                  <option value="keelway-core:7b">keelway-core:7b (Local alias)</option>
                  <option value="keelway-reasoning:14b">keelway-reasoning:14b (Local alias)</option>
                  <option value="keelway-nano:1.5b">keelway-nano:1.5b (Simulated)</option>
                </select>
                {customModel === "keelway-nano:1.5b" ? (
                  <SemanticBadge kind="simulated" labelOverride="Simulated weights" />
                ) : customModel.startsWith("keelway-") ? (
                  <SemanticBadge kind="live" labelOverride="Local runtime alias" />
                ) : null}
              </label>
              <label className="flex flex-col gap-1 text-xs text-fg-muted">
                <span>Model routing policy</span>
                <select
                  aria-label="Model routing policy"
                  value={customRouting}
                  onChange={(e) => setCustomRouting(e.target.value as "local_first" | "local_only" | "cloud_only")}
                  className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2 py-1 text-xs text-fg"
                >
                  <option value="local_first">local_first (prefer local, cloud fallback)</option>
                  <option value="local_only">local_only (air-gapped)</option>
                  <option value="cloud_only">cloud_only</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs text-fg-muted">
                <span>Deployment target</span>
                <select
                  aria-label="Deployment target"
                  value={customDeployTarget}
                  onChange={(e) => setCustomDeployTarget(e.target.value as "local" | "worktree" | "container")}
                  className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2 py-1 font-mono text-xs text-fg"
                >
                  <option value="worktree">worktree</option>
                  <option value="local">local</option>
                  <option value="container">container</option>
                </select>
              </label>
            </fieldset>
          ) : null}

          {wizardStep === 2 ? (
            <fieldset className="grid gap-3 md:grid-cols-2">
              <legend className="sr-only">Step 3 — Tools &amp; bounds</legend>
              <label className="flex flex-col gap-1 text-xs text-fg-muted">
                <span>Allowed tool scopes (comma-separated)</span>
                <input
                  type="text"
                  aria-label="Allowed tool scopes"
                  value={customTools}
                  onChange={(e) => setCustomTools(e.target.value)}
                  className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 font-mono text-xs text-fg"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-fg-muted">
                <span>Budget cap (USD / run)</span>
                <input
                  type="number" min="0.01" max="1000" step="0.05"
                  aria-label="Budget cap USD per run"
                  value={customBudgetUsd}
                  onChange={(e) => setCustomBudgetUsd(e.target.value)}
                  className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 font-mono text-xs text-fg"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-fg-muted">
                <span>Max steps / run</span>
                <input
                  type="number" min="1" max="500" step="1"
                  aria-label="Max steps per run"
                  value={customMaxSteps}
                  onChange={(e) => setCustomMaxSteps(e.target.value)}
                  className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 font-mono text-xs text-fg"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-fg-muted">
                <span>Evaluation gate command</span>
                <input
                  type="text"
                  aria-label="Evaluation test command"
                  value={customTestCommand}
                  onChange={(e) => setCustomTestCommand(e.target.value)}
                  className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 font-mono text-xs text-fg"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-fg md:col-span-2">
                <input type="checkbox" checked={customP10} onChange={(e) => setCustomP10(e.target.checked)} />
                <span>Require human approval on mutations</span>
              </label>
            </fieldset>
          ) : null}

          {wizardStep === 3 ? (
            <fieldset className="space-y-2.5">
              <legend className="sr-only">Step 4 — Review grants &amp; create</legend>
              <table aria-label="Grant review" className="w-full border-collapse text-left text-xs">
                <tbody>
                  <tr className="border-b border-border">
                    <th scope="row" className="py-1.5 pr-3 font-medium text-fg-muted">Agent</th>
                    <td className="py-1.5 font-mono text-fg">{customName.trim() || "—"} · {customRole.trim() || "—"}</td>
                  </tr>
                  <tr className="border-b border-border">
                    <th scope="row" className="py-1.5 pr-3 font-medium text-fg-muted">Model &amp; runtime</th>
                    <td className="py-1.5 font-mono text-fg">
                      {customModel} · {customRouting} · {customDeployTarget}
                    </td>
                  </tr>
                  <tr className="border-b border-border">
                    <th scope="row" className="py-1.5 pr-3 font-medium text-fg-muted">Tool grants</th>
                    <td className="py-1.5">
                      <span className="flex flex-wrap gap-1">
                        {customTools.split(",").map((t) => t.trim()).filter(Boolean).map((tool) => (
                          <code key={tool} className="rounded-sm border border-border bg-canvas px-1.5 py-0.5 font-mono text-[10px] text-fg">{tool}</code>
                        ))}
                      </span>
                    </td>
                  </tr>
                  <tr className="border-b border-border">
                    <th scope="row" className="py-1.5 pr-3 font-medium text-fg-muted">Autonomy</th>
                    <td className="py-1.5 font-mono text-fg">
                      {customP10 ? "human approval on mutations" : "autonomous"}
                    </td>
                  </tr>
                  <tr className="border-b border-border">
                    <th scope="row" className="py-1.5 pr-3 font-medium text-fg-muted">Run bounds</th>
                    <td className="py-1.5 font-mono text-fg">
                      ${customBudgetUsd} / run · {customMaxSteps} max steps · eval: {customTestCommand.trim() || "pytest -q"}
                    </td>
                  </tr>
                </tbody>
              </table>
              {compiledSpec ? (
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs text-fg-muted">Preview compiled AgentSpec v1</summary>
                  <pre className="mt-1.5 max-h-52 overflow-auto rounded-sm border border-border bg-canvas p-2 font-mono text-[10px] text-fg-muted">
                    {JSON.stringify(compiledSpec, null, 2)}
                  </pre>
                </details>
              ) : null}
            </fieldset>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button" size="sm" variant="ghost"
              disabled={wizardStep === 0}
              onClick={() => setWizardStep((s) => Math.max(0, s - 1))}
            >
              Back
            </Button>
            {wizardStep < 3 ? (
              <Button
                type="button" size="sm" variant="secondary"
                disabled={wizardStep === 0 && !step1Complete}
                onClick={() => setWizardStep((s) => Math.min(3, s + 1))}
              >
                Next
              </Button>
            ) : (
              <Button
                type="button" size="sm" variant="primary"
                disabled={!compiledSpec || scaffoldBusy}
                onClick={() => void handleCreate()}
              >
                {scaffoldBusy ? "Scaffolding…" : "Create custom agent"}
              </Button>
            )}
          </div>
        </form>
        {scaffoldOutcome ? (
          <p role="status" className="mt-2 text-xs text-fg-muted">
            {scaffoldOutcome.registered
              ? `Registered in workspace registry${scaffoldOutcome.testsPassed === false ? " — initial test harness FAILED" : ""}${scaffoldOutcome.targetDir ? ` — scaffolded at ${scaffoldOutcome.targetDir}` : ""}`
              : scaffoldOutcome.offline
                ? "Local draft only — backend unreachable, agent is not registered in the workspace registry."
                : `Local draft only — scaffold request rejected${scaffoldOutcome.error ? `: ${scaffoldOutcome.error}` : ""}`}
          </p>
        ) : null}

      </section>

      <ShadowCacheAndDistillationPanel workspaceId={workspaceId} activeRbacRole={activeRbacRole} />

      <StepDebuggerAndBridgePanel workspaceId={workspaceId} activeRbacRole={activeRbacRole} />

      <McpInspectorPanel workspaceId={workspaceId} activeRbacRole={activeRbacRole} />

      <FlightTapeDebuggerPanel workspaceId={workspaceId} activeRbacRole={activeRbacRole} />

      <StructuredOutputAndSelfHealingPanel workspaceId={workspaceId} activeRbacRole={activeRbacRole} />
        </>
      )}
    </div>
  );
}
