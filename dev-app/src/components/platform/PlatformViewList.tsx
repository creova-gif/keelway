import React from "react";
import {
  CONSOLE_DESTINATION_IDS,
  DESTINATION_META,
  frozenViewsEnabled,
  type ConsoleDestinationId,
} from "@/lib/console";
import type { PlatformViewId } from "@/lib/types";

export const PLATFORM_VIEWS: Array<{ id: PlatformViewId; label: string; capability: string }> = [
  { id: "home", label: "Home", capability: "Attention Items, Gates & Fleet Overview" },
  { id: "ide", label: "Workspace", capability: "Runs, Diff Review & Sandbox" },
  { id: "agents", label: "Agents", capability: "Agent Lifecycle & Squads" },
  { id: "chat", label: "Chat", capability: "Agent Thread, Sessions & Approvals" },
  { id: "pm", label: "Project Manager", capability: "Kanban, Sprints & Delegation" },
  { id: "product", label: "Product", capability: "PRDs, Scoring & Feedback" },
  { id: "automation", label: "Automation", capability: "Workflow DAGs & Triggers" },
  { id: "marketplace", label: "Marketplace", capability: "Verified Packages & Scanner" },
  { id: "security", label: "Security", capability: "Compliance, RBAC & Ledger" },
  { id: "docs", label: "Documentation", capability: "Docs Editor & SDLC Stages" },
  { id: "operations", label: "Operations", capability: "GPU Fleet, Canary & Model Registry" },
  { id: "nocode", label: "No-Code Builder", capability: "Plain-English App Blueprint" },
];

// Artboard 12.12 — twelve flat views collapse into six destinations:
// Home stands alone at the top; the remaining views group under bold headers.
const PLATFORM_VIEW_GROUPS: Array<{ label: string | null; ids: PlatformViewId[] }> = [
  { label: null, ids: ["home"] },
  { label: "Sessions", ids: ["ide", "chat", "agents"] },
  { label: "Projects", ids: ["pm", "product"] },
  { label: "Workflows", ids: ["automation", "nocode"] },
  { label: "Extensions", ids: ["marketplace"] },
  { label: "Settings", ids: ["security", "docs", "operations"] },
];

const VIEW_BY_ID = new Map(PLATFORM_VIEWS.map((v) => [v.id, v]));

export interface PlatformViewListProps {
  activeView: PlatformViewId;
  onSelectView: (view: PlatformViewId) => void;
  /** P4 console IA — the composite's owning destination (null = no truthful
   *  highlight, e.g. on a frozen surface) and its selector. */
  activeDestination: ConsoleDestinationId | null;
  onSelectDestination: (destination: ConsoleDestinationId) => void;
}

const itemClasses = (isActive: boolean): string =>
  `flex w-full items-center rounded-xs border-s-2 px-2 py-1 text-xs transition-colors duration-fast ease-state focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
    isActive
      ? "border-s-accent font-semibold text-accent"
      : "border-s-transparent font-medium text-fg-muted hover:bg-surface hover:text-fg"
  }`;

export function PlatformViewList({
  activeView,
  onSelectView,
  activeDestination,
  onSelectDestination,
}: PlatformViewListProps): React.JSX.Element {
  if (frozenViewsEnabled()) {
    return (
      <nav aria-label="Unified platform views" className="shrink-0 border-b border-border px-2 py-2">
        <p className="px-1 pb-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
          Console
        </p>
        <ul className="space-y-0.5">
          {CONSOLE_DESTINATION_IDS.map((id) => {
            const meta = DESTINATION_META[id];
            const isActive = activeDestination === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  title={`${meta.label} — ${meta.capability}`}
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => onSelectDestination(id)}
                  className={itemClasses(isActive)}
                >
                  {meta.label}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  return (
    <nav aria-label="Unified platform views" className="shrink-0 border-b border-border px-2 py-2">
      <p className="px-1 pb-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
        Destinations
      </p>
      <ul className="space-y-0.5">
        {PLATFORM_VIEW_GROUPS.map((group) => (
          <li key={group.label ?? "home"}>
            {group.label === null ? (
              <ul className="space-y-0.5">
                {group.ids.map((id) => renderViewItem(id))}
              </ul>
            ) : (
              <div className="pt-1.5">
                <p className="px-2 pb-0.5 text-xs font-semibold text-fg">{group.label}</p>
                <ul className="space-y-0.5 ps-2">
                  {group.ids.map((id) => renderViewItem(id))}
                </ul>
              </div>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );

  function renderViewItem(id: PlatformViewId): React.JSX.Element | null {
    const view = VIEW_BY_ID.get(id);
    if (!view) return null;
    const isActive = activeView === view.id;
    return (
      <li key={view.id}>
        <button
          type="button"
          title={`${view.label} — ${view.capability}`}
          aria-current={isActive ? "page" : undefined}
          onClick={() => onSelectView(view.id)}
          className={itemClasses(isActive)}
        >
          {view.label}
        </button>
      </li>
    );
  }
}
