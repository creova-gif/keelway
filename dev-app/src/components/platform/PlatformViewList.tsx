import React from "react";
import type { PlatformViewId } from "@/lib/types";

interface NavViewItem {
  id: PlatformViewId;
  label: string;
  capability: string;
}

interface NavDestination {
  id: string;
  label: string;
  primaryView: PlatformViewId | null;
  views: NavViewItem[];
}

export const NAV_DESTINATIONS: NavDestination[] = [
  {
    id: "home",
    label: "Home",
    primaryView: "home",
    views: [],
  },
  {
    id: "sessions",
    label: "Sessions",
    primaryView: "ide",
    views: [
      { id: "ide", label: "IDE", capability: "Tasks, Diff Review & Sandbox" },
      { id: "chat", label: "Chat", capability: "Agent Thread, Sessions & Approvals" },
      { id: "agents", label: "Agents", capability: "Lifecycle Agents & Squads" },
    ],
  },
  {
    id: "projects",
    label: "Projects",
    primaryView: "pm",
    views: [
      { id: "pm", label: "Project Manager", capability: "Kanban, Sprints & Delegation" },
      { id: "product", label: "Product", capability: "PRDs, RICE & Feedback" },
    ],
  },
  {
    id: "workflows",
    label: "Workflows",
    primaryView: "automation",
    views: [
      { id: "automation", label: "Automation", capability: "KFlow DAGs & Triggers" },
      { id: "nocode", label: "No-Code Builder", capability: "Plain-English App Blueprint" },
    ],
  },
  {
    id: "extensions",
    label: "Extensions",
    primaryView: "marketplace",
    views: [
      { id: "marketplace", label: "Marketplace", capability: "Verified Packages & Scanner" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    primaryView: null,
    views: [
      { id: "security", label: "Security", capability: "Compliance, RBAC & Ledger" },
      { id: "docs", label: "Documentation", capability: "Diataxis Editor & 9-Stage SDLC" },
      { id: "operations", label: "Operations", capability: "GPU Fleet, Canary & BYOM" },
    ],
  },
];

export interface PlatformViewListProps {
  activeView: PlatformViewId;
  onSelectView: (view: PlatformViewId) => void;
  onOpenSettings?: () => void;
  settingsActive?: boolean;
}

export function PlatformViewList({
  activeView,
  onSelectView,
  onOpenSettings,
  settingsActive = false,
}: PlatformViewListProps): React.JSX.Element {
  return (
    <nav aria-label="Unified platform views" className="shrink-0 border-b border-border px-2 py-2">
      <p className="px-1 pb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-fg-dim">Views</p>
      <ul className="space-y-2">
        {NAV_DESTINATIONS.map((destination) => {
          const childActive = destination.views.some((v) => v.id === activeView);
          const isActive =
            destination.id === "settings" ? settingsActive || childActive : childActive || activeView === destination.primaryView;
          const handleHeaderClick = () => {
            if (destination.id === "settings" && onOpenSettings) {
              onOpenSettings();
            } else if (destination.primaryView) {
              onSelectView(destination.primaryView);
            } else if (destination.views[0]) {
              onSelectView(destination.views[0].id);
            }
          };
          return (
            <li key={destination.id}>
              <button
                type="button"
                aria-current={isActive && !childActive ? "page" : undefined}
                aria-expanded={destination.views.length > 0 ? childActive || isActive : undefined}
                onClick={handleHeaderClick}
                className={`flex w-full items-center rounded-xs border-s-2 px-2 py-1 text-xs transition-colors duration-fast ease-state focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
                  isActive
                    ? "border-s-accent font-semibold text-accent"
                    : "border-s-transparent font-semibold text-fg hover:bg-surface"
                }`}
              >
                {destination.label}
              </button>
              {destination.views.length > 0 ? (
                <ul className="mt-0.5 space-y-0.5 border-s border-border ms-2.5 ps-1.5">
                  {destination.views.map((view) => {
                    const isViewActive = activeView === view.id;
                    return (
                      <li key={view.id}>
                        <button
                          type="button"
                          title={`${view.label} — ${view.capability}`}
                          aria-current={isViewActive ? "page" : undefined}
                          onClick={() => onSelectView(view.id)}
                          className={`flex w-full items-center rounded-xs px-2 py-1 text-xs transition-colors duration-fast ease-state focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
                            isViewActive
                              ? "font-semibold text-accent"
                              : "font-medium text-fg-muted hover:bg-surface hover:text-fg"
                          }`}
                        >
                          {view.label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
