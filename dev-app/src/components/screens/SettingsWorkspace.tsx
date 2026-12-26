import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SettingsGovernancePanel } from "@/components/screens/settings/SettingsGovernancePanel";
import { SettingsModelsPanel } from "@/components/screens/settings/SettingsModelsPanel";
import {
  CURRENT_PROMPT_VERSION,
  isRuleDrifted,
  SettingsPermissionsPanel,
} from "@/components/screens/settings/SettingsPermissionsPanel";
import {
  ORLA_UNMEASURED_NETWORK_COPY,
  SettingsAppearancePanel,
  SettingsGeneralPanel,
  SettingsKeyboardPanel,
  SettingsLabsPanel,
  SettingsNetworkPanel,
} from "@/components/screens/settings/SettingsSystemPanels";
import { SettingsBillingPanel } from "@/components/screens/settings/SettingsBillingPanel";
import { SettingsDangerPanel } from "@/components/screens/settings/SettingsDangerPanel";
import { SettingsHealthPanel } from "@/components/screens/settings/SettingsHealthPanel";
import { SettingsUpdatesPanel } from "@/components/screens/settings/SettingsUpdatesPanel";
import {
  explainRouting,
  fetchAgentManifests,
  fetchAirGapAudit,
  fetchRuntimeHealth,
  fetchSystemDoctor,
  fetchGovernancePersistence,
  fetchGovernancePolicy,
  fetchOpenCoreWeights,
  fetchSbom,
  fetchScopedKeys,
  inspectAgentManifest,
  mintScopedKey,
  runLabsBenchmark,
  toggleAgentManifest,
  toggleAirGap,
  updateGovernancePolicy,
  verifyAuditChain,
  verifyScopedKey,
} from "@/lib/api";
import type {
  ApprovalRuleItem,
  ContrastMode,
  DensityMode,
  LocaleCode,
  SettingsSubSection,
  ThemeMode,
  SubscriptionTierId,
} from "@/lib/types";

import {
  applyContrastToDocument,
  applyDensityToDocument,
  applyLocaleToDocument,
  applyReduceMotionToDocument,
  applyThemeToDocument,
  isEditableKeyboardTarget,
  SETTINGS_SUB_PROVENANCE,
  SettingsSubNav,
} from "@/components/screens/settings/navigation";
import { SurfaceState } from "@/components/ui/StateKit";

export { ORLA_UNMEASURED_NETWORK_COPY };
export {
  SETTINGS_SUB_SECTIONS,
  isEditableKeyboardTarget,
  applyThemeToDocument,
  applyContrastToDocument,
  applyDensityToDocument,
  applyLocaleToDocument,
  applyReduceMotionToDocument,
  SettingsSubNav,
  type SettingsSubNavProps,
} from "@/components/screens/settings/navigation";

export interface SettingsWorkspaceProps {
  activeSubSection?: SettingsSubSection;
  defaultSubSection?: SettingsSubSection;
  onSelectSubSection?: (sub: SettingsSubSection) => void;
  renderSidebarInShell?: boolean;
  onSidebarStateChange?: (sidebarNode: React.ReactNode) => void;
  themeMode?: ThemeMode;
  onThemeModeChange?: (mode: ThemeMode) => void;
  contrastMode?: ContrastMode;
  onContrastModeChange?: (mode: ContrastMode) => void;
  densityMode?: DensityMode;
  onDensityModeChange?: (density: DensityMode) => void;
  locale?: LocaleCode;
  onLocaleChange?: (locale: LocaleCode) => void;
  reduceMotion?: boolean;
  onReduceMotionChange?: (reduce: boolean) => void;
  airGapEnabled?: boolean;
  onToggleAirGap?: (enabled: boolean) => void;
  disableGlobalAirGapShortcut?: boolean;
  scopedRules?: ApprovalRuleItem[];
  onUpdateScopedRules?: (rules: ApprovalRuleItem[]) => void;
  activeModelId?: string;
  onSelectActiveModel?: (modelId: string, modelLabel: string) => void;
  workspacePath?: string;
  workspaceBranch?: string;
  onOpenOnboarding?: () => void;
  fetchManifestsFn?: typeof fetchAgentManifests;
  toggleManifestFn?: typeof toggleAgentManifest;
  inspectManifestFn?: typeof inspectAgentManifest;
  fetchWeightsFn?: typeof fetchOpenCoreWeights;
  explainRoutingFn?: typeof explainRouting;
  fetchPersistenceFn?: typeof fetchGovernancePersistence;
  fetchPolicyFn?: typeof fetchGovernancePolicy;
  updatePolicyFn?: typeof updateGovernancePolicy;
  fetchKeysFn?: typeof fetchScopedKeys;
  mintKeyFn?: typeof mintScopedKey;
  verifyKeyFn?: typeof verifyScopedKey;
  fetchSbomFn?: typeof fetchSbom;
  toggleAirGapFn?: typeof toggleAirGap;
  fetchAirGapAuditFn?: typeof fetchAirGapAudit;
  onOpenRecordAudit?: () => void;
  fetchRuntimeHealthFn?: typeof fetchRuntimeHealth;
  fetchDoctorFn?: typeof fetchSystemDoctor;
  verifyChainFn?: typeof verifyAuditChain;
  subscriptionTier?: SubscriptionTierId;
  onChangeSubscriptionTier?: (tier: SubscriptionTierId) => void;
  runBenchmarkFn?: typeof runLabsBenchmark;
  /** Folded destinations (T7 Environment): the console host injects the
   *  platform canvas node for each folded view. When absent the sub-tab shows
   *  an honest empty state rather than fabricating the view. */
  agentsPanel?: React.ReactNode;
  infrastructurePanel?: React.ReactNode;
  compliancePanel?: React.ReactNode;
}

export function SettingsWorkspace({
  activeSubSection: controlledSubSection,
  defaultSubSection = "permissions",
  onSelectSubSection,
  renderSidebarInShell = false,
  onSidebarStateChange,
  themeMode: controlledTheme,
  onThemeModeChange,
  contrastMode: controlledContrast,
  onContrastModeChange,
  densityMode: controlledDensity,
  onDensityModeChange,
  locale: controlledLocale,
  onLocaleChange,
  reduceMotion: controlledReduceMotion,
  onReduceMotionChange,
  airGapEnabled: controlledAirGap,
  onToggleAirGap,
  disableGlobalAirGapShortcut = false,
  scopedRules: controlledScopedRules,
  onUpdateScopedRules,
  activeModelId: controlledActiveModelId,
  onSelectActiveModel,
  workspacePath = "/workspace/keelway",
  workspaceBranch = "feat/unified-dev-app",
  onOpenOnboarding,
  fetchManifestsFn,
  toggleManifestFn,
  inspectManifestFn,
  fetchWeightsFn,
  explainRoutingFn,
  fetchPersistenceFn,
  fetchPolicyFn,
  updatePolicyFn,
  fetchKeysFn,
  mintKeyFn,
  verifyKeyFn,
  fetchSbomFn,
  toggleAirGapFn,
  fetchAirGapAuditFn,
  onOpenRecordAudit,
  fetchRuntimeHealthFn,
  fetchDoctorFn,
  verifyChainFn,
    subscriptionTier = "pro",
    onChangeSubscriptionTier,
  runBenchmarkFn,
  agentsPanel,
  infrastructurePanel,
  compliancePanel,
}: SettingsWorkspaceProps): React.JSX.Element {
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const [uncontrolledSubSection, setUncontrolledSubSection] =
    useState<SettingsSubSection>(defaultSubSection);
  const currentSubSection = controlledSubSection ?? uncontrolledSubSection;

  const [uncontrolledTheme, setUncontrolledTheme] = useState<ThemeMode>(() =>
    typeof document !== "undefined" && document.documentElement.dataset.theme === "light"
      ? "light"
      : "dark",
  );
  const currentTheme = controlledTheme ?? uncontrolledTheme;

  const [uncontrolledContrast, setUncontrolledContrast] = useState<ContrastMode>(() =>
    typeof document !== "undefined" && document.documentElement.dataset.contrast === "high"
      ? "high"
      : "standard",
  );
  const currentContrast = controlledContrast ?? uncontrolledContrast;

  const [uncontrolledDensity, setUncontrolledDensity] = useState<DensityMode>(() => {
    if (typeof document !== "undefined") {
      const d = document.documentElement.dataset.density;
      if (d === "compact" || d === "comfortable" || d === "default") return d;
    }
    return "default";
  });
  const currentDensity = controlledDensity ?? uncontrolledDensity;

  const [uncontrolledLocale, setUncontrolledLocale] = useState<LocaleCode>("en-US");
  const currentLocale = controlledLocale ?? uncontrolledLocale;

  const [uncontrolledReduceMotion, setUncontrolledReduceMotion] = useState(false);
  const currentReduceMotion = controlledReduceMotion ?? uncontrolledReduceMotion;

  const [uncontrolledAirGap, setUncontrolledAirGap] = useState(false);
  const currentAirGap = controlledAirGap ?? uncontrolledAirGap;
  const currentAirGapRef = useRef(currentAirGap);
  currentAirGapRef.current = currentAirGap;
  const airGapReqSeqRef = useRef(0);

  useEffect(() => {
    if (currentTheme !== "system" || typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => applyThemeToDocument("system");
    applyThemeToDocument("system");
    if (typeof mql.addEventListener === "function") {
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    }
    return undefined;
  }, [currentTheme]);

  /** Last rule list reported by the panel (load or mutation) — drives the drift badge. */
  const [knownRules, setKnownRules] = useState<ApprovalRuleItem[]>([]);
  const currentRules = controlledScopedRules ?? knownRules;

  const [uncontrolledModelId, setUncontrolledModelId] = useState("keelway-core:7b");
  const currentModelId = controlledActiveModelId ?? uncontrolledModelId;

  const onSidebarStateChangeRef = useRef(onSidebarStateChange);
  onSidebarStateChangeRef.current = onSidebarStateChange;

  const selectSubSection = useCallback(
    (next: SettingsSubSection) => {
      if (controlledSubSection === undefined) {
        setUncontrolledSubSection(next);
      }
      onSelectSubSection?.(next);
    },
    [controlledSubSection, onSelectSubSection],
  );

  const handleUpdateRules = useCallback(
    (nextRules: ApprovalRuleItem[]) => {
      setKnownRules(nextRules);
      onUpdateScopedRules?.(nextRules);
    },
    [onUpdateScopedRules],
  );

  const handleSelectModel = useCallback(
    (nextModelId: string, nextModelLabel: string) => {
      if (controlledActiveModelId === undefined) {
        setUncontrolledModelId(nextModelId);
      }
      onSelectActiveModel?.(nextModelId, nextModelLabel);
    },
    [controlledActiveModelId, onSelectActiveModel],
  );

  const handleThemeChange = useCallback(
    (next: ThemeMode) => {
      if (controlledTheme === undefined) setUncontrolledTheme(next);
      applyThemeToDocument(next);
      onThemeModeChange?.(next);
    },
    [controlledTheme, onThemeModeChange],
  );

  const handleContrastChange = useCallback(
    (next: ContrastMode) => {
      if (controlledContrast === undefined) setUncontrolledContrast(next);
      applyContrastToDocument(next);
      onContrastModeChange?.(next);
    },
    [controlledContrast, onContrastModeChange],
  );

  const handleDensityChange = useCallback(
    (next: DensityMode) => {
      if (controlledDensity === undefined) setUncontrolledDensity(next);
      applyDensityToDocument(next);
      onDensityModeChange?.(next);
    },
    [controlledDensity, onDensityModeChange],
  );

  const handleLocaleChange = useCallback(
    (next: LocaleCode) => {
      if (controlledLocale === undefined) setUncontrolledLocale(next);
      applyLocaleToDocument(next);
      onLocaleChange?.(next);
    },
    [controlledLocale, onLocaleChange],
  );

  const handleReduceMotionChange = useCallback(
    (next: boolean) => {
      if (controlledReduceMotion === undefined) setUncontrolledReduceMotion(next);
      applyReduceMotionToDocument(next);
      onReduceMotionChange?.(next);
    },
    [controlledReduceMotion, onReduceMotionChange],
  );

  const handleResetPreferences = useCallback(() => {
    handleThemeChange("dark");
    handleContrastChange("standard");
    handleDensityChange("default");
    handleLocaleChange("en-US");
    handleReduceMotionChange(false);
  }, [handleThemeChange, handleContrastChange, handleDensityChange, handleLocaleChange, handleReduceMotionChange]);

  const triggerToggleAirGap = useCallback(async () => {
    const previous = currentAirGapRef.current;
    const desired = !previous;
    if (controlledAirGap !== undefined && onToggleAirGap !== undefined && toggleAirGapFn === undefined) {
      onToggleAirGap(desired);
      return;
    }
    currentAirGapRef.current = desired;
    const reqSeq = ++airGapReqSeqRef.current;
    if (controlledAirGap === undefined) {
      setUncontrolledAirGap(desired);
    }
    onToggleAirGap?.(desired);
    try {
      const res = await (toggleAirGapFn ?? toggleAirGap)(desired);
      if (!mountedRef.current || reqSeq !== airGapReqSeqRef.current) return;
      currentAirGapRef.current = res.airGapEnabled;
      if (controlledAirGap === undefined) {
        setUncontrolledAirGap(res.airGapEnabled);
      }
      if (res.airGapEnabled !== desired) {
        onToggleAirGap?.(res.airGapEnabled);
      }
    } catch {
      if (!mountedRef.current || reqSeq !== airGapReqSeqRef.current) return;
      currentAirGapRef.current = previous;
      if (controlledAirGap === undefined) {
        setUncontrolledAirGap(previous);
      }
    }
  }, [controlledAirGap, onToggleAirGap, toggleAirGapFn]);

  useEffect(() => {
    if (disableGlobalAirGapShortcut || typeof window === "undefined") {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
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
        void triggerToggleAirGap();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [disableGlobalAirGapShortcut, triggerToggleAirGap]);

  const driftedCount = useMemo(
    () =>
      currentRules.filter((r) => isRuleDrifted(r, currentModelId, CURRENT_PROMPT_VERSION)).length,
    [currentRules, currentModelId],
  );

  const sidebarNode = useMemo(
    () => (
      <SettingsSubNav
        activeSubSection={currentSubSection}
        onSelectSubSection={selectSubSection}
        driftedRulesCount={driftedCount}
      />
    ),
    [currentSubSection, driftedCount, selectSubSection],
  );

  useEffect(() => {
    onSidebarStateChangeRef.current?.(sidebarNode);
  }, [sidebarNode]);

  return (
    <div className="flex h-full min-h-[480px] w-full flex-col overflow-hidden bg-canvas text-ui text-fg md:flex-row">
      {!renderSidebarInShell ? (
        <aside
          aria-label="Settings navigation"
          className="flex w-full shrink-0 flex-col overflow-x-auto border-b border-border bg-surface md:w-sidebar md:overflow-hidden md:border-b-0 md:border-e"
        >
          {sidebarNode}
        </aside>
      ) : null}

      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto px-8 py-7">
        <aside
          aria-label="Data provenance"
          className="mb-4 font-mono text-[11px] text-fg-dim"
        >
          {SETTINGS_SUB_PROVENANCE[currentSubSection].source === "server"
            ? "server"
            : SETTINGS_SUB_PROVENANCE[currentSubSection].source === "mixed"
              ? "server + local"
              : "local"}{" "}
          · {SETTINGS_SUB_PROVENANCE[currentSubSection].detail}
        </aside>
        <div>
          {currentSubSection === "permissions" ? (
            <SettingsPermissionsPanel
              scopedRules={controlledScopedRules}
              onUpdateScopedRules={handleUpdateRules}
              activeModelId={currentModelId}
              workspaceName={workspacePath}
              fetchManifestsFn={fetchManifestsFn}
              toggleManifestFn={toggleManifestFn}
              inspectManifestFn={inspectManifestFn}
            />
          ) : currentSubSection === "models" ? (
            <SettingsModelsPanel
              activeModelId={currentModelId}
              onSelectActiveModel={handleSelectModel}
              fetchWeightsFn={fetchWeightsFn}
              explainRoutingFn={explainRoutingFn}
            />
          ) : currentSubSection === "governance" ? (
            <SettingsGovernancePanel
              fetchPersistenceFn={fetchPersistenceFn}
              fetchPolicyFn={fetchPolicyFn}
              updatePolicyFn={updatePolicyFn}
              fetchKeysFn={fetchKeysFn}
              mintKeyFn={mintKeyFn}
              verifyKeyFn={verifyKeyFn}
              fetchSbomFn={fetchSbomFn}
            />
          ) : currentSubSection === "network" ? (
            <SettingsNetworkPanel
              airGapEnabled={currentAirGap}
              onToggleAirGap={() => void triggerToggleAirGap()}
              fetchAirGapAuditFn={fetchAirGapAuditFn}
              onOpenRecordAudit={onOpenRecordAudit}
            />
          ) : currentSubSection === "agents" ? (
            agentsPanel ?? (
              <SurfaceState
                kind="empty"
                title="Agents panel unavailable"
                body="The agent registry view is provided by the console host; it was not injected into this Settings mount."
              />
            )
          ) : currentSubSection === "compliance" ? (
            compliancePanel ?? (
              <SurfaceState
                kind="empty"
                title="Compliance panel unavailable"
                body="The RBAC & compliance view is provided by the console host; it was not injected into this Settings mount."
              />
            )
          ) : currentSubSection === "infrastructure" ? (
            infrastructurePanel ?? (
              <SurfaceState
                kind="empty"
                title="Infrastructure panel unavailable"
                body="The fleet & deployments view is provided by the console host; it was not injected into this Settings mount."
              />
            )
          ) : currentSubSection === "appearance" ? (
            <SettingsAppearancePanel
              themeMode={currentTheme}
              onThemeModeChange={handleThemeChange}
              contrastMode={currentContrast}
              onContrastModeChange={handleContrastChange}
              densityMode={currentDensity}
              onDensityModeChange={handleDensityChange}
              locale={currentLocale}
              onLocaleChange={handleLocaleChange}
              reduceMotion={currentReduceMotion}
              onReduceMotionChange={handleReduceMotionChange}
            />
          ) : currentSubSection === "labs" ? (
            <SettingsLabsPanel runBenchmarkFn={runBenchmarkFn} />
          ) : currentSubSection === "billing" ? (
            <SettingsBillingPanel
              subscriptionTier={subscriptionTier}
              onChangeSubscriptionTier={onChangeSubscriptionTier}
            />
          ) : currentSubSection === "general" ? (
            <SettingsGeneralPanel
              workspacePath={workspacePath}
              workspaceBranch={workspaceBranch}
              onOpenOnboarding={onOpenOnboarding}
            />
          ) : currentSubSection === "keyboard" ? (
            <SettingsKeyboardPanel />
          ) : currentSubSection === "health" ? (
            <SettingsHealthPanel
              fetchRuntimeHealthFn={fetchRuntimeHealthFn}
              fetchDoctorFn={fetchDoctorFn}
              verifyChainFn={verifyChainFn}
            />
          ) : currentSubSection === "updates" ? (
            <SettingsUpdatesPanel />
          ) : currentSubSection === "danger" ? (
            <SettingsDangerPanel
              scopedRules={controlledScopedRules}
              onUpdateScopedRules={handleUpdateRules}
              onResetPreferences={handleResetPreferences}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
