import React, { useMemo, useState } from "react";
import { Bosun } from "@/components/screens/Bosun";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import type { CompanionState } from "@/lib/companion";
import type {
  LifecycleAgentItem,
  MultiAgentTeamItem,
  MultiAgentTeamStep,
} from "@/lib/platformData";

/* ==========================================================================
   Orchestration map — Paper artboard 25.8 / IMPLEMENTATION_TRACEABILITY §3 #6
   Delegation graph derived from real catalog data: nodes are lifecycle agents
   grouped by SDLC stage column; edges are team execution-step handoffs. Edge
   envelope = the receiving agent's declared tool scopes + P-10 gate flag —
   never fabricated. The edge list is the semantic equivalent of the graph;
   the SVG is decorative (aria-hidden) and every node is a real button.
   ========================================================================== */

export interface OrchestrationEdge {
  id: string;
  teamId: string;
  teamName: string;
  fromAgentId: string;
  toAgentId: string;
  action: string;
  status: MultiAgentTeamStep["status"];
  /** Receiving agent declares a P-10 human gate — edge passes through it. */
  heldForP10: boolean;
  /** Delegation envelope: tool scopes the receiving agent may exercise. */
  envelopeTools: string[];
}

interface MapNode {
  agent: LifecycleAgentItem;
  x: number;
  y: number;
}

const NODE_W = 176;
const NODE_H = 46;
const COL_GAP = 56;
const ROW_GAP = 12;
const PAD_X = 24;
const PAD_Y = 56;

function stageColumn(stage: string): number {
  const m = /^(\d+)/.exec(stage.trim());
  if (!m) return 8; // "1–8. End-to-End" / "Custom Lifecycle" → orchestrator lane
  const n = Number.parseInt(m[1], 10);
  if (n <= 3) return n - 1;
  if (n === 4) return 3;
  if (n === 5) return 4;
  if (n === 7) return 5;
  if (n === 8) return 6;
  return 7; // 9. Evaluation
}

const COLUMN_LABELS = [
  "Requirements",
  "Architecture",
  "Tracking",
  "Build & Review",
  "Assurance",
  "Docs",
  "Deploy",
  "Evaluate",
  "Orchestrator",
];

function stepToCompanionState(status: MultiAgentTeamStep["status"]): CompanionState {
  switch (status) {
    case "done": return "completed";
    case "running": return "running";
    case "needs_approval": return "awaiting_approval";
    case "ready": return "planned";
    case "unreported": return "planned";
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

function agentToCompanionState(agent: LifecycleAgentItem): CompanionState {
  switch (agent.status) {
    case "needs_approval": return "awaiting_approval";
    case "running": return "running";
    case "ready":
    case "unreported": return "idle";
    default: {
      const _exhaustive: never = agent.status;
      return _exhaustive;
    }
  }
}

function edgeStroke(status: MultiAgentTeamStep["status"]): string {
  switch (status) {
    case "done": return "var(--status-ok)";
    case "running": return "var(--status-running)";
    case "needs_approval": return "var(--status-warning)";
    case "ready": return "var(--border-strong)";
    case "unreported": return "var(--border-strong)";
    default: {
      const _exhaustive: never = status;
      return _exhaustive;
    }
  }
}

/** Node card tint by live status (artboard 25.8): executing cards carry a
 * blue border, approval-held cards gold — matching the edge palette. */
function agentCardTone(agent: LifecycleAgentItem): { border: string; bg: string } | null {
  switch (agent.status) {
    case "running": return { border: "var(--status-running)", bg: "var(--status-running-subtle)" };
    case "needs_approval": return { border: "var(--status-warning)", bg: "var(--status-warning-subtle)" };
    case "ready":
    case "unreported": return null;
    default: {
      const _exhaustive: never = agent.status;
      return _exhaustive;
    }
  }
}

export interface OrchestrationMapProps {
  agents: LifecycleAgentItem[];
  teams: MultiAgentTeamItem[];
  onOpenProfile?: (agentId: string) => void;
}

export function OrchestrationMap({
  agents,
  teams,
  onOpenProfile,
}: OrchestrationMapProps): React.JSX.Element {
  const [viewMode, setViewMode] = useState<"graph" | "list">("graph");
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);

  const agentById = useMemo(() => {
    const map = new Map<string, LifecycleAgentItem>();
    for (const a of agents) map.set(a.id, a);
    return map;
  }, [agents]);

  const edges = useMemo<OrchestrationEdge[]>(() => {
    const out: OrchestrationEdge[] = [];
    for (const team of teams) {
      const steps = team.executionSteps;
      for (let i = 0; i < steps.length - 1; i += 1) {
        const from = steps[i];
        const to = steps[i + 1];
        if (from.agentId === to.agentId) continue; // intra-agent step, not a delegation
        const target = agentById.get(to.agentId);
        out.push({
          id: `${team.id}:${from.id}->${to.id}`,
          teamId: team.id,
          teamName: team.name,
          fromAgentId: from.agentId,
          toAgentId: to.agentId,
          action: to.action,
          status: to.status,
          heldForP10: target?.requiresP10 ?? false,
          envelopeTools: target?.tools ?? [],
        });
      }
    }
    return out;
  }, [teams, agentById]);

  const { nodes, width, height, nodeById } = useMemo(() => {
    const cols: LifecycleAgentItem[][] = COLUMN_LABELS.map(() => []);
    for (const agent of agents) cols[stageColumn(agent.stage)].push(agent);
    const maxRows = Math.max(...cols.map((c) => c.length), 1);
    const map = new Map<string, MapNode>();
    cols.forEach((colAgents, colIdx) => {
      colAgents.forEach((agent, rowIdx) => {
        map.set(agent.id, {
          agent,
          x: PAD_X + colIdx * (NODE_W + COL_GAP),
          y: PAD_Y + rowIdx * (NODE_H + ROW_GAP) + (maxRows - colAgents.length) * (NODE_H + ROW_GAP) / 2,
        });
      });
    });
    return {
      nodes: [...map.values()],
      nodeById: map,
      width: PAD_X * 2 + COLUMN_LABELS.length * NODE_W + (COLUMN_LABELS.length - 1) * COL_GAP,
      height: PAD_Y * 2 + maxRows * NODE_H + (maxRows - 1) * ROW_GAP,
    };
  }, [agents]);

  const attention = useMemo(() => {
    const gatedAgents = agents.filter((a) => a.status === "needs_approval").length;
    const runningAgents = agents.filter((a) => a.status === "running").length;
    const heldTeams = teams.filter((t) => t.lastRunStatus === "needs_approval").length;
    const pendingDelegations = edges.filter((e) => e.status === "needs_approval").length;
    return { gatedAgents, runningAgents, heldTeams, pendingDelegations };
  }, [agents, teams, edges]);

  const selectedAgent = selectedAgentId ? agentById.get(selectedAgentId) ?? null : null;
  const selectedIncoming = selectedAgent
    ? edges.filter((e) => e.toAgentId === selectedAgent.id)
    : [];
  const selectedOutgoing = selectedAgent
    ? edges.filter((e) => e.fromAgentId === selectedAgent.id)
    : [];
  const selectedTeams = selectedAgent
    ? teams.filter((t) => t.memberAgentIds.includes(selectedAgent.id))
    : [];

  const selectAgent = (agentId: string) => {
    setSelectedAgentId((prev) => (prev === agentId ? null : agentId));
  };

  return (
    <section aria-label="Multi-agent orchestration map" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-sm font-semibold text-fg">Orchestration Map</h2>
          {attention.gatedAgents > 0 ? (
            <SemanticBadge kind="needs-approval" detail={`${attention.gatedAgents} agent${attention.gatedAgents === 1 ? "" : "s"} gated`} />
          ) : null}
          {attention.heldTeams > 0 ? (
            <SemanticBadge kind="needs-approval" detail={`${attention.heldTeams} team${attention.heldTeams === 1 ? "" : "s"} held`} />
          ) : null}
          {attention.pendingDelegations > 0 ? (
            <SemanticBadge kind="running" detail={`${attention.pendingDelegations} delegation${attention.pendingDelegations === 1 ? "" : "s"} pending`} />
          ) : null}
          {attention.gatedAgents === 0 && attention.heldTeams === 0 && attention.pendingDelegations === 0 ? (
            <SemanticBadge kind="ready" detail="no gates held" />
          ) : null}
        </div>
        <div role="group" aria-label="Orchestration view mode" className="flex gap-1">
          {(["graph", "list"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={viewMode === mode}
              onClick={() => setViewMode(mode)}
              className={`min-h-ctrl-sm rounded-sm border px-2.5 py-1 font-mono text-[11px] transition-colors duration-fast ease-state ${
                viewMode === mode
                  ? "border-accent bg-accent-subtle text-accent"
                  : "border-border-control bg-canvas text-fg-muted hover:bg-surface-elevated"
              }`}
            >
              {mode === "graph" ? "Graph" : "List"}
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-fg-muted">
        Agents grouped by SDLC stage. Edges are team handoffs — the receiving agent&apos;s tool
        envelope and P-10 gate apply. {edges.length} delegation{edges.length === 1 ? "" : "s"} across{" "}
        {teams.length} team{teams.length === 1 ? "" : "s"}.
      </p>

      {viewMode === "graph" ? (
        <div className="overflow-x-auto rounded-md border border-border bg-canvas">
          <div className="relative" style={{ width, height, minWidth: "100%" }}>
            <svg
              aria-hidden="true"
              className="absolute inset-0"
              width={width}
              height={height}
              viewBox={`0 0 ${width} ${height}`}
            >
              {edges.map((edge, idx) => {
                const from = nodeById.get(edge.fromAgentId);
                const to = nodeById.get(edge.toAgentId);
                if (!from || !to) return null;
                const x1 = from.x + NODE_W;
                const y1 = from.y + NODE_H / 2;
                const x2 = to.x;
                const y2 = to.y + NODE_H / 2;
                const dx = Math.max(40, (x2 - x1) / 2);
                const parallel = idx % 3; // fan duplicate edges between same pair
                const oy = (parallel - 1) * 10;
                const d = `M ${x1} ${y1 + oy} C ${x1 + dx} ${y1 + oy}, ${x2 - dx} ${y2 + oy}, ${x2} ${y2 + oy}`;
                return (
                  <g key={edge.id}>
                    <path
                      d={d}
                      fill="none"
                      stroke={edgeStroke(edge.status)}
                      strokeWidth={edge.status === "needs_approval" ? 2 : 1.25}
                      strokeDasharray={edge.status === "needs_approval" ? "5 4" : edge.heldForP10 ? "2 3" : undefined}
                      opacity={edge.status === "ready" ? 0.55 : 0.9}
                    />
                    <circle cx={x2 - 4} cy={y2 + oy} r={2.5} fill={edgeStroke(edge.status)} />
                  </g>
                );
              })}
            </svg>
            {COLUMN_LABELS.map((label, colIdx) => (
              <div
                key={label}
                className="absolute font-mono text-[11px] uppercase tracking-[0.14em] text-fg-dim"
                style={{ left: PAD_X + colIdx * (NODE_W + COL_GAP), top: 16, width: NODE_W }}
              >
                {label}
              </div>
            ))}
            {nodes.map(({ agent, x, y }) => {
              const state = agentToCompanionState(agent);
              const isSelected = selectedAgentId === agent.id;
              const cardTone = agentCardTone(agent);
              return (
                <button
                  key={agent.id}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${agent.name} — ${agent.roleTitle}. ${agent.status.replace("_", " ")}${agent.requiresP10 ? ", P-10 human gate" : ""}`}
                  onClick={() => selectAgent(agent.id)}
                  className={`absolute flex items-center gap-2 rounded-sm border px-2 py-1.5 text-start transition-colors duration-fast ease-state ${
                    isSelected
                      ? "border-accent bg-accent-subtle"
                      : cardTone
                        ? "hover:border-border-strong"
                        : "border-border-control bg-surface hover:border-border-strong"
                  }`}
                  style={{
                    left: x,
                    top: y,
                    width: NODE_W,
                    height: NODE_H,
                    borderColor: isSelected ? undefined : cardTone?.border,
                    background: isSelected ? undefined : cardTone?.bg,
                  }}
                >
                  <Bosun state={state} variant="pip" animated={false} className="h-2 w-2 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-[11px] font-semibold text-fg">{agent.name}</span>
                    <span className="block truncate text-[11px] text-fg-muted">{agent.stage}</span>
                  </span>
                  {agent.requiresP10 ? (
                    <span className="shrink-0 font-mono text-[11px] uppercase text-ochre">P10</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <ol aria-label="Delegation edge list" className="space-y-1.5">
          {edges.map((edge) => {
            const from = agentById.get(edge.fromAgentId);
            const to = agentById.get(edge.toAgentId);
            return (
              <li
                key={edge.id}
                className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-sm border border-border bg-surface px-2.5 py-1.5 text-xs"
              >
                <Bosun state={stepToCompanionState(edge.status)} variant="pip" animated={false} className="h-2 w-2 shrink-0" />
                <span className="font-mono text-[11px] text-fg">{from?.name ?? edge.fromAgentId}</span>
                <span className="text-fg-dim" aria-hidden="true">→</span>
                <button
                  type="button"
                  className="font-mono text-[11px] text-accent underline-offset-2 hover:underline"
                  onClick={() => selectAgent(edge.toAgentId)}
                >
                  {to?.name ?? edge.toAgentId}
                </button>
                <span className="text-fg-muted">{edge.action}</span>
                <span className="ml-auto flex items-center gap-2 font-mono text-[11px] text-fg-dim">
                  <span>{edge.teamName}</span>
                  <span className="uppercase">{edge.status.replace("_", " ")}</span>
                  {edge.envelopeTools.length > 0 ? <span>{edge.envelopeTools.length} tools</span> : null}
                  {edge.heldForP10 ? <span className="text-ochre">P-10 gate</span> : null}
                </span>
              </li>
            );
          })}
          {edges.length === 0 ? (
            <li className="rounded-sm border border-border bg-surface px-3 py-2 text-xs text-fg-muted">
              No delegation edges — teams have no multi-agent handoffs yet.
            </li>
          ) : null}
        </ol>
      )}

      {selectedAgent ? (
        <div className="rounded-md border border-accent/50 bg-surface p-3.5" role="region" aria-label={`${selectedAgent.name} delegation detail`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-mono text-xs font-semibold text-fg">{selectedAgent.name}</h3>
              <p className="text-xs text-fg-muted">{selectedAgent.roleTitle} · {selectedAgent.stage}</p>
            </div>
            <div className="flex items-center gap-2">
              <SemanticBadge kind={selectedAgent.status === "needs_approval" ? "needs-approval" : selectedAgent.status === "unreported" ? "unmeasured" : "ready"} />
              {onOpenProfile ? (
                <button
                  type="button"
                  className="rounded-sm border border-border-control px-2 py-1 font-mono text-[11px] text-fg-muted hover:bg-surface-elevated"
                  onClick={() => onOpenProfile(selectedAgent.id)}
                >
                  Open profile
                </button>
              ) : null}
            </div>
          </div>
          <dl className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
            <div className="flex gap-2">
              <dt className="text-fg-dim">Model</dt>
              <dd className="font-mono text-fg">{selectedAgent.defaultModel}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-fg-dim">Delegation envelope</dt>
              <dd className="font-mono text-fg">
                {selectedAgent.tools.length} tool{selectedAgent.tools.length === 1 ? "" : "s"}
                {selectedAgent.requiresP10 ? " · P-10 gated" : ""}
              </dd>
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <dt className="shrink-0 text-fg-dim">Receives from</dt>
              <dd className="font-mono text-fg">
                {selectedIncoming.length > 0
                  ? selectedIncoming.map((e) => `${agentById.get(e.fromAgentId)?.name ?? e.fromAgentId} (${e.teamName})`).join(", ")
                  : "— root / no inbound delegations"}
              </dd>
            </div>
            <div className="flex gap-2 sm:col-span-2">
              <dt className="shrink-0 text-fg-dim">Delegates to</dt>
              <dd className="font-mono text-fg">
                {selectedOutgoing.length > 0
                  ? selectedOutgoing.map((e) => `${agentById.get(e.toAgentId)?.name ?? e.toAgentId} (${e.teamName})`).join(", ")
                  : "— terminal / no outbound delegations"}
              </dd>
            </div>
            {selectedTeams.length > 0 ? (
              <div className="flex gap-2 sm:col-span-2">
                <dt className="shrink-0 text-fg-dim">Teams</dt>
                <dd className="text-fg">{selectedTeams.map((t) => t.name).join(", ")}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}
    </section>
  );
}
