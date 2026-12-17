import React from "react";
import type { PlatformViewId } from "@/lib/types";

export interface DestinationTab {
  id: PlatformViewId;
  label: string;
}

export interface DestinationTabsProps {
  ariaLabel: string;
  tabs: DestinationTab[];
  activeView: PlatformViewId;
  onSelectView: (view: PlatformViewId) => void;
}

export function DestinationTabs({
  ariaLabel,
  tabs,
  activeView,
  onSelectView,
}: DestinationTabsProps): React.JSX.Element {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex shrink-0 items-end gap-1 border-b border-border bg-chrome px-3"
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={activeView === t.id}
          onClick={() => onSelectView(t.id)}
          className={`-mb-px border-b-2 px-3 pb-2 pt-2 text-xs font-medium transition-colors duration-fast ease-state focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent ${
            activeView === t.id
              ? "border-accent text-fg"
              : "border-transparent text-fg-muted hover:text-fg"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
