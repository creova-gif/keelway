import React from "react";
import type {
  ContrastMode,
  DensityMode,
  LocaleCode,
  SettingsSubSection,
  ThemeMode,
} from "@/lib/types";

export const SETTINGS_SUB_SECTIONS: ReadonlyArray<{
  id: SettingsSubSection;
  label: string;
}> = [
  { id: "permissions", label: "Permissions & Manifests" },
  { id: "models", label: "Models & 4D Routing" },
  { id: "agents", label: "Agents & Squads" },
  { id: "governance", label: "Governance & Keys" },
  { id: "network", label: "Network & Egress" },
  { id: "compliance", label: "RBAC & Compliance" },
  { id: "infrastructure", label: "Fleet & Infrastructure" },
  { id: "general", label: "General & Workspace" },
  { id: "appearance", label: "Appearance & Density" },
  { id: "keyboard", label: "Keyboard Shortcuts" },
  { id: "health", label: "Runtime Health" },
  { id: "updates", label: "Desktop Updates" },
  { id: "billing", label: "Plan & Billing" },
  { id: "labs", label: "Labs" },
  { id: "danger", label: "Danger zone" },
];

/** Where each sub-section's data actually comes from — server endpoint,
 *  local preference, or a mix. Rendered as the provenance kicker above each
 *  panel so "configured" never masquerades as "verified live" (contract §7). */
export const SETTINGS_SUB_PROVENANCE: Readonly<Record<SettingsSubSection, { source: "server" | "local" | "mixed"; detail: string }>> = {
  permissions: { source: "server", detail: "/v1/approval-rules · /v1/agents/manifests" },
  models: { source: "server", detail: "/v1/models · open-core weights" },
  agents: { source: "mixed", detail: "registry /v1/agents/registry · squads on this device" },
  governance: { source: "server", detail: "/v1/governance · /v1/rbac/matrix" },
  network: { source: "server", detail: "/v1/airgap/audit · /v1/studio/airgap" },
  compliance: { source: "server", detail: "/v1/rbac/matrix · /v1/governance/persistence" },
  infrastructure: { source: "mixed", detail: "/v1/runner/* · deployments" },
  general: { source: "local", detail: "workspace metadata on this device" },
  appearance: { source: "local", detail: "this device only" },
  keyboard: { source: "local", detail: "this device only" },
  health: { source: "server", detail: "/v1/doctor · runtime health" },
  updates: { source: "local", detail: "update channel on this device" },
  billing: { source: "local", detail: "plan state on this device" },
  labs: { source: "local", detail: "benchmarks run on demand" },
  danger: { source: "local", detail: "resets preferences on this device" },
};

/** Grouped navigation per artboard 25.19 — sections clustered by concern with
 *  the destructive Danger zone visually and semantically separated last. */
export const SETTINGS_NAV_GROUPS: ReadonlyArray<{
  label: string;
  tone: "default" | "danger";
  items: ReadonlyArray<{ id: SettingsSubSection; label: string }>;
}> = [
  {
    label: "Agents & Models",
    tone: "default",
    items: [
      { id: "permissions", label: "Permissions & Manifests" },
      { id: "models", label: "Models & 4D Routing" },
      { id: "agents", label: "Agents & Squads" },
    ],
  },
  {
    label: "Governance & Security",
    tone: "default",
    items: [
      { id: "governance", label: "Governance & Keys" },
      { id: "network", label: "Network & Egress" },
      { id: "compliance", label: "RBAC & Compliance" },
      { id: "infrastructure", label: "Fleet & Infrastructure" },
      { id: "health", label: "Runtime Health" },
      { id: "updates", label: "Desktop Updates" },
    ],
  },
  {
    label: "Workspace",
    tone: "default",
    items: [
      { id: "general", label: "General & Workspace" },
      { id: "appearance", label: "Appearance & Density" },
      { id: "keyboard", label: "Keyboard Shortcuts" },
    ],
  },
  {
    label: "Plan & Labs",
    tone: "default",
    items: [
      { id: "billing", label: "Plan & Billing" },
      { id: "labs", label: "Labs" },
    ],
  },
  {
    label: "Danger zone",
    tone: "danger",
    items: [{ id: "danger", label: "Danger zone" }],
  },
];

export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  const candidates: Array<Element | null> = [
    target instanceof Element ? target : null,
    typeof document !== "undefined" ? document.activeElement : null,
  ];
  for (const el of candidates) {
    if (!el) continue;
    const tag = el.tagName.toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      return true;
    }
    if ((el instanceof HTMLElement && el.isContentEditable) || el.closest('[contenteditable="true"]')) {
      return true;
    }
  }
  return false;
}

export function applyThemeToDocument(mode: ThemeMode): void {
  if (typeof document === "undefined") return;
  let resolved: "dark" | "light" = "dark";
  if (mode === "light") {
    resolved = "light";
  } else if (
    mode === "system" &&
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: light)").matches
  ) {
    resolved = "light";
  }
  document.documentElement.dataset.theme = resolved;
}

export function applyContrastToDocument(mode: ContrastMode): void {
  if (typeof document === "undefined") return;
  if (mode === "high") {
    document.documentElement.dataset.contrast = "high";
  } else {
    delete document.documentElement.dataset.contrast;
  }
}

export function applyDensityToDocument(density: DensityMode): void {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.density = density;
}

export function applyLocaleToDocument(locale: LocaleCode): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
}

export function applyReduceMotionToDocument(reduce: boolean): void {
  if (typeof document === "undefined") return;
  if (reduce) {
    document.documentElement.setAttribute("data-reduce-motion", "true");
  } else {
    document.documentElement.removeAttribute("data-reduce-motion");
  }
}

export interface SettingsSubNavProps {
  activeSubSection: SettingsSubSection;
  onSelectSubSection: (sub: SettingsSubSection) => void;
  driftedRulesCount?: number;
}

export function SettingsSubNav({
  activeSubSection,
  onSelectSubSection,
  driftedRulesCount = 0,
}: SettingsSubNavProps): React.JSX.Element {
  return (
    <nav aria-label="Settings sections" className="flex h-full flex-col overflow-y-auto py-5">
      <div className="px-5 pb-3.5 font-mono text-[11px] uppercase tracking-[0.14em] text-fg-muted">
        Settings
      </div>
      <div>
        {SETTINGS_NAV_GROUPS.map((group) => (
          <div key={group.label} role="group" aria-label={group.label} className="pb-2">
            <div
              className={`px-5 pb-1 pt-3 font-mono text-[10px] uppercase tracking-[0.14em] ${
                group.tone === "danger" ? "text-danger" : "text-fg-dim"
              }`}
            >
              {group.label}
            </div>
            {group.items.map((item) => {
              const isActive = item.id === activeSubSection;
              const isDanger = group.tone === "danger";
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => onSelectSubSection(item.id)}
                  className={`flex w-full items-center justify-between gap-2 border-s-2 pe-5 ps-[18px] py-[7px] text-start text-[13px] transition-colors duration-fast ease-state ${
                    isActive
                      ? isDanger
                        ? "border-s-danger text-danger"
                        : "border-s-accent text-fg"
                      : isDanger
                        ? "border-s-transparent text-danger/80 hover:bg-danger-subtle hover:text-danger"
                        : "border-s-transparent text-fg-muted hover:bg-surface-elevated hover:text-fg"
                  }`}
                >
                  <span className="truncate">{item.label}</span>
                  {item.id === "permissions" && driftedRulesCount > 0 ? (
                    <span className="font-mono text-[11px] text-ochre">{driftedRulesCount}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </nav>
  );
}
