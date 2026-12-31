import React from "react";
import { Button } from "@/components/ui/Button";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import { StatCard } from "@/components/ui/StatCard";
import type { LifecycleAgentItem, MultiAgentTeamItem } from "@/lib/platformData";
import type { AgentRegistryRecord } from "@/lib/types";

export interface AgentProfilePanelProps {
  agent: LifecycleAgentItem;
  registryRecord?: AgentRegistryRecord | null;
  teams: MultiAgentTeamItem[];
  onClose: () => void;
  onOpenSupervisor: () => void;
}

const TEAM_RUN_LABEL: Record<MultiAgentTeamItem["lastRunStatus"], string> = {
  ready: "Ready",
  running: "Running",
  needs_approval: "P-10 held",
  done: "Done",
  aborted: "Aborted",
  unreported: "Unreported",
};

const STEP_STATUS_LABEL: Record<MultiAgentTeamItem["executionSteps"][number]["status"], string> = {
  done: "Done",
  running: "Running",
  needs_approval: "P-10 held",
  ready: "Queued",
  unreported: "Unreported",
};

export function AgentProfilePanel({
  agent,
  registryRecord,
  teams,
  onClose,
  onOpenSupervisor,
}: AgentProfilePanelProps): React.JSX.Element {
  const memberships = teams.filter((team) => team.memberAgentIds.includes(agent.id));
  const digest = registryRecord?.digest
    ? registryRecord.digest.replace(/^sha256:/, "").slice(0, 12)
    : null;

  return (
    <section
      aria-label={`Agent profile · ${agent.name}`}
      className="space-y-4 rounded-md border border-accent/50 bg-surface p-4"
      data-agent-profile={agent.id}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
        <div>
          <h2 className="text-sm font-semibold text-fg">
            Agent Profile · <span className="font-mono">{agent.name}</span>
          </h2>
          <p className="text-xs text-fg-muted">
            {agent.roleTitle} — {agent.plainSummary}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={onOpenSupervisor}>
            Inspect &amp; Supervise
          </Button>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close profile
          </Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <dl className="contents">
          <StatCard
            label="Lifecycle stage"
            value={agent.stage}
            delta={agent.isCustom ? "Custom agent" : "Built-in keelway.agent/v1"}
          />
          <StatCard
            label="Model route"
            value={agent.defaultModel}
            delta={agent.defaultModel === "keelway-nano:1.5b" ? "Simulated route" : agent.defaultModel.startsWith("byom:") ? "BYOM 0% markup" : "Local alias"}
          />
          <StatCard
            label="Prompt version"
            value={agent.promptVersion}
            delta={agent.requiresP10 ? "P-10 human gate required" : "Read/plan scope only"}
          />
          <StatCard
            label="Registry"
            value={registryRecord ? (registryRecord.enabled ? "Enabled" : "Disabled") : "Unverified"}
            delta={digest ? `manifest sha256:${digest}` : "No signed manifest record"}
            emphasis={registryRecord?.enabled === true}
          />
        </dl>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-label={`Permission envelope for ${agent.name}`} className="rounded-sm border border-border bg-canvas p-3">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            Permission envelope
          </h3>
          <div className="mt-2 flex flex-wrap gap-1">
            {agent.tools.map((tool) => (
              <code key={tool} className="rounded-xs border border-border px-1 py-0.5 font-mono text-[11px] text-fg-muted">
                {tool}
              </code>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-fg-muted">
            {agent.requiresP10
              ? "Mutation steps hold at the P-10 human gate — no workspace writes without explicit approval."
              : "Read/plan envelope — cannot mutate the workspace."}
          </p>
          {agent.instructions ? (
            <p className="mt-2 border-t border-border pt-2 text-[11px] text-fg-muted">
              {agent.instructions}
            </p>
          ) : null}
        </section>

        <section aria-label={`Squad memberships for ${agent.name}`} className="rounded-sm border border-border bg-canvas p-3">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            Squad memberships
          </h3>
          {memberships.length === 0 ? (
            <p className="mt-2 text-[11px] text-fg-muted" role="status">
              No squad memberships recorded — this agent only runs standalone sessions.
            </p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {memberships.map((team) => {
                const step = team.executionSteps.find((s) => s.agentId === agent.id);
                return (
                  <li key={team.id} className="flex items-center justify-between gap-3 rounded-xs border border-border px-2.5 py-1.5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-fg">{team.name}</p>
                      <p className="truncate font-mono text-[11px] text-fg-muted">
                        {step ? `step: ${step.action}` : "member (no step receipt)"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {team.seeded ? <SemanticBadge kind="seeded" /> : null}
                      {step ? (
                        <span className="rounded-xs border border-border-strong px-1 py-px font-mono text-[11px] uppercase tracking-wide text-fg-muted">
                          {STEP_STATUS_LABEL[step.status]}
                        </span>
                      ) : null}
                      <SemanticBadge
                        kind={team.lastRunStatus === "needs_approval" ? "needs-approval" : team.lastRunStatus === "done" ? "live" : team.lastRunStatus === "aborted" ? "failed" : team.lastRunStatus === "unreported" ? "unmeasured" : "ready"}
                        labelOverride={TEAM_RUN_LABEL[team.lastRunStatus]}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <p className="border-t border-border pt-2 text-[11px] text-fg-muted">
        Cost: per-agent spend attribution is not metered yet — scoped-key spend caps live under Settings → Scoped API keys.
      </p>
    </section>
  );
}
