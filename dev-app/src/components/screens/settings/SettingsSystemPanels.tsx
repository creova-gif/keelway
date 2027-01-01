import React, { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import { SettingsPanelHeader } from "@/components/screens/settings/SettingsPanelHeader";
import { fetchAirGapAudit, fetchSbom, getStudioToken, runLabsBenchmark, verifyAuditChain } from "@/lib/api";
import appPackage from "../../../../package.json";
import type {
  ChainVerificationState,
  ContrastMode,
  DensityMode,
  EgressTelemetryState,
  LabsExperimentItem,
  LocaleCode,
  ThemeMode,
} from "@/lib/types";

export const ORLA_UNMEASURED_NETWORK_COPY =
  "Set to keep your use on this machine. Network use isn't measured yet.";

const LOCALE_OPTIONS: ReadonlyArray<{ code: LocaleCode; label: string }> = [
  { code: "en-US", label: "English (US) · en-US" },
  { code: "es", label: "Español · es" },
  { code: "fr", label: "Français · fr" },
  { code: "de", label: "Deutsch · de" },
  { code: "ja", label: "日本語 · ja" },
  { code: "zh-CN", label: "简体中文 · zh-CN" },
  { code: "pt-BR", label: "Português (Brasil) · pt-BR" },
  { code: "ar", label: "العربية (RTL) · ar" },
];

const DENSITY_CARDS: ReadonlyArray<{
  mode: DensityMode;
  title: string;
  rowPx: number;
  note: string;
}> = [
  { mode: "compact", title: "Compact · 24px", rowPx: 24, note: "High-density diff & ledger scan" },
  { mode: "default", title: "Default · 28px", rowPx: 28, note: "Balanced IDE & P-10 review" },
  { mode: "comfortable", title: "Comfortable · 32px", rowPx: 32, note: "Relaxed reading & coarse pointer" },
];

interface LabsCardRecord extends LabsExperimentItem {
  actionLabel?: string;
  runKind?: "benchmark" | "swarm" | "speculative";
}

const INITIAL_LABS_CARDS: LabsCardRecord[] = [
  {
    id: "benchmark",
    kind: "benchmark",
    title: "Model benchmark",
    summary: "Local OpenCore throughput & latency harness across representative coding tasks.",
    epistemicStatus: "simulated",
    metricLabel: "Baseline reference",
    metricValue: "42.0 tok/s (fixture)",
    methodologyNote: "Upgrades to Live once executed against loopback /v1/eval/benchmark.",
    actionLabel: "Run local benchmark",
    runKind: "benchmark",
  },
  {
    id: "swarm",
    kind: "swarm",
    title: "Agent swarm (MiroFish)",
    summary: "Concept only. Approval rules stay per action, per person.",
    epistemicStatus: "simulated",
    metricLabel: "Quorum dry-run",
    metricValue: "3-agent local sandbox",
    methodologyNote: "Multi-agent deliberation never bypasses individual human P-10 approval.",
    actionLabel: "Run swarm eval",
    runKind: "swarm",
  },
  {
    id: "estimator",
    kind: "drift",
    title: "Cost & token estimator",
    summary: "Pre-flight token and USD ceiling heuristics prior to frontier routing.",
    epistemicStatus: "estimated",
    metricLabel: "Tokenizer heuristic",
    metricValue: "±6% BPE variance",
    methodologyNote: "Computed locally from character/AST byte ratios without calling vendor APIs.",
  },
  {
    id: "egress-counter",
    kind: "drift",
    title: "Egress byte counter",
    summary: "Loopback proxy socket byte accounting for status-bar verification.",
    epistemicStatus: "prototype",
    metricLabel: "Socket hook stage",
    metricValue: "sent: unmeasured",
    methodologyNote: "Until kernel/proxy byte hooks complete, status bar reports sent: unmeasured.",
  },
  {
    id: "cli-verifier",
    kind: "benchmark",
    title: "Chain verifier (CLI)",
    summary: "Independent offline SHA-256 & Merkle root audit verification tool.",
    epistemicStatus: "prototype",
    metricLabel: "CLI command",
    metricValue: "python3 cli.py audit verify",
    methodologyNote: "Verifies SQLite WAL and exported NDJSON bundles with zero network access.",
  },
  {
    id: "speculative",
    kind: "speculative",
    title: "Speculative decoding",
    summary: "Draft-model assisted local token generation on unified memory.",
    epistemicStatus: "simulated",
    metricLabel: "Draft speedup target",
    metricValue: "1.6x draft acceptance",
    methodologyNote: "Evaluates draft/target token acceptance on 127.0.0.1.",
    actionLabel: "Run speculative eval",
    runKind: "speculative",
  },
];

const INITIAL_UNVERIFIED_AUDIT: EgressTelemetryState = {
  mode: "unmeasured",
  cloudCallsCount: null,
  bytesSent: null,
  airGapLocked: false,
  endpoints: [],
  sc7Compliant: undefined,
};

export interface SettingsNetworkPanelProps {
  airGapEnabled: boolean;
  onToggleAirGap: () => void;
  fetchAirGapAuditFn?: typeof fetchAirGapAudit;
  onOpenRecordAudit?: () => void;
}

export function SettingsNetworkPanel({
  airGapEnabled,
  onToggleAirGap,
  fetchAirGapAuditFn = fetchAirGapAudit,
  onOpenRecordAudit,
}: SettingsNetworkPanelProps): React.JSX.Element {
  const [audit, setAudit] = useState<EgressTelemetryState>(INITIAL_UNVERIFIED_AUDIT);
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditError, setAuditError] = useState<string | null>(null);
  const fetchAuditRef = useRef(fetchAirGapAuditFn);
  fetchAuditRef.current = fetchAirGapAuditFn;

  useEffect(() => {
    let cancelled = false;
    setAuditLoading(true);
    fetchAuditRef
      .current()
      .then((res) => {
        if (!cancelled) setAudit(res);
      })
      .catch((err) => {
        if (!cancelled) setAuditError(err instanceof Error ? err.message : "Failed to load air-gap telemetry.");
      })
      .finally(() => {
        if (!cancelled) setAuditLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [airGapEnabled]);

  const lockConfirmed = airGapEnabled && audit.airGapLocked === true;
  const lockUnverified = airGapEnabled && audit.airGapLocked !== true;

  return (
    <div className="space-y-5 text-ui text-fg">
      <SettingsPanelHeader
        title="Network & Egress"
        status={lockConfirmed ? "Air-Gap locked" : lockUnverified ? "Air-Gap lock unverified" : "Egress measured"}
        purpose="Honest egress telemetry, Tier-3 Air-Gap socket lock, and NIST SP 800-53 SC-7 boundary checks."
      />

      <section
        aria-label="Network posture and Air-Gap lock"
        className="space-y-3.5 rounded-md border border-border-strong bg-surface p-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-fg">
                {lockConfirmed ? "Air-gapped · verified" : lockUnverified ? "Air-gapped · unverified" : "Offline (setting)"}
              </span>
              {lockConfirmed ? (
                <SemanticBadge kind="locked" />
              ) : (
                <SemanticBadge kind="unmeasured" />
              )}
            </div>
            <p className="text-xs text-fg-muted">{ORLA_UNMEASURED_NETWORK_COPY}</p>
          </div>

          <Button
            size="md"
            variant={airGapEnabled ? "secondary" : "primary"}
            aria-pressed={airGapEnabled}
            shortcutHint="Alt+A"
            onClick={onToggleAirGap}
          >
            {airGapEnabled ? "Air-Gap Lock: Enabled" : "Enable Air-Gap Lock"}
          </Button>
        </div>

        <details className="rounded-sm border border-border bg-canvas px-3 py-2.5 text-xs">
          <summary className="cursor-pointer select-none font-semibold text-fg">
            {lockConfirmed
              ? "Active — what locking is enforcing right now"
              : lockUnverified
                ? "Requested — enforcement unverified by the wire audit"
                : "Preview — what locking changes right now"}
          </summary>
          <ul className="mt-2 space-y-1.5 font-mono text-[11px] text-fg-muted">
            <li>cloud connectors → refused</li>
            <li>telemetry → buffered local</li>
            <li>models → OpenCore only</li>
          </ul>
        </details>
      </section>

      <section
        aria-label="NIST SP 800-53 SC-7 boundary checklist"
        className="space-y-3 rounded-md border border-border-strong bg-surface p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold text-fg">
            NIST SP 800-53 SC-7 Boundary Protection Audit (<code dir="ltr" className="unicode-bidi-isolate font-mono">/v1/airgap/audit</code>)
          </h3>
          {audit.sc7Compliant === true ? (
            <SemanticBadge kind="passed" labelOverride="SC-7 Verified" />
          ) : audit.sc7Compliant === false ? (
            <SemanticBadge kind="reconfirm" labelOverride="SC-7 Drift · cloud active" />
          ) : (
            <SemanticBadge kind="unmeasured" labelOverride="SC-7 Unverified" />
          )}
        </div>

        <ul className="divide-y divide-border rounded-sm border border-border bg-canvas text-xs">
          {auditError ? (
            <li role="alert" className="px-3 py-2 font-mono text-danger">
              {`Air-gap telemetry unavailable: ${auditError}. Egress claims are unverified — check the local API and reload.`}
            </li>
          ) : auditLoading && !audit.sc7Checks ? (
            <li className="px-3 py-2 font-mono text-fg-muted">
              Auditing loopback socket &amp; environment boundary…
            </li>
          ) : audit.sc7Checks && audit.sc7Checks.length > 0 ? (
            audit.sc7Checks.map((chk) => (
              <li key={chk.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="text-fg">{chk.label}</span>
                <div className="flex flex-wrap items-center gap-2">
                  {chk.detail ? (
                    <code dir="ltr" className="unicode-bidi-isolate font-mono text-fg-muted">
                      {chk.detail}
                    </code>
                  ) : null}
                  {chk.passed === null ? (
                    <SemanticBadge kind="unmeasured" labelOverride="Unverified" bare />
                  ) : chk.passed ? (
                    <SemanticBadge kind="passed" labelOverride="Pass" bare />
                  ) : (
                    <SemanticBadge kind="reconfirm" labelOverride="Drift" bare />
                  )}
                </div>
              </li>
            ))
          ) : (
            <li className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="text-fg">Loopback HTTP/WS origin binding</span>
              <code dir="ltr" className="unicode-bidi-isolate font-mono text-accent">
                127.0.0.1:7420
              </code>
            </li>
          )}
          <li className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <span className="text-fg">Recorded session cloud endpoints</span>
            <span className="font-mono tabular-nums text-fg-muted">
              {`${audit.endpoints.length} endpoints`}
            </span>
          </li>
        </ul>
      </section>

      <section
        aria-label="Recent egress decisions"
        className="space-y-3 rounded-md border border-border-strong bg-surface p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold text-fg">
            Recent egress decisions
          </h3>
          {onOpenRecordAudit ? (
            <Button size="sm" variant="ghost" onClick={onOpenRecordAudit}>
              Open full audit in Record
            </Button>
          ) : null}
        </div>

        <ul className="divide-y divide-border rounded-sm border border-border bg-canvas text-xs">
          {auditError ? (
            <li className="px-3 py-2 font-mono text-fg-muted">
              Egress log unavailable — telemetry error above.
            </li>
          ) : audit.endpoints.length === 0 ? (
            <li className="px-3 py-2 font-mono text-fg-muted">
              No cloud endpoints recorded — egress ledger is empty.
            </li>
          ) : (
            audit.endpoints.map((ep) => (
              <li key={ep.host} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="font-mono text-fg">
                  <code dir="ltr" className="unicode-bidi-isolate">{ep.host}</code>
                  <span className="text-fg-muted">{` · ${ep.purpose}`}</span>
                </span>
                <span className="font-mono tabular-nums text-fg-muted">
                  {ep.calls === null ? "calls unreported" : `${ep.calls} ${ep.calls === 1 ? "call" : "calls"}`}
                  {ep.bytesSent !== null ? ` · ${ep.bytesSent} B` : " · bytes unmeasured"}
                </span>
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}

export interface SettingsAppearancePanelProps {
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => void;
  contrastMode?: ContrastMode;
  onContrastModeChange?: (mode: ContrastMode) => void;
  densityMode: DensityMode;
  onDensityModeChange: (density: DensityMode) => void;
  locale: LocaleCode;
  onLocaleChange: (locale: LocaleCode) => void;
  reduceMotion: boolean;
  onReduceMotionChange: (reduce: boolean) => void;
}

export function SettingsAppearancePanel({
  themeMode,
  onThemeModeChange,
  contrastMode = "standard",
  onContrastModeChange,
  densityMode,
  onDensityModeChange,
  locale,
  onLocaleChange,
  reduceMotion,
  onReduceMotionChange,
}: SettingsAppearancePanelProps): React.JSX.Element {
  const localeSelectId = useId();
  const reduceMotionId = useId();

  return (
    <div className="space-y-5 text-ui text-fg">
      <SettingsPanelHeader
        title="Appearance, Density & Locale"
        purpose="WCAG 2.2 AA calibrated surface tokens, live 3-mode row density, and bidirectional locale switching."
      />

      {/* Theme Selector */}
      <section aria-label="Color theme" className="space-y-3 rounded-md border border-border-strong bg-surface p-4">
        <h3 className="text-[15px] font-semibold text-fg">Color Theme</h3>
        <div role="group" aria-label="Theme mode" className="flex flex-wrap gap-2">
          {(
            [
              { mode: "dark", label: "Dark (Default)" },
              { mode: "light", label: "Light" },
              { mode: "system", label: "Match system" },
            ] as const
          ).map((opt) => {
            const active = themeMode === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                aria-pressed={active}
                onClick={() => onThemeModeChange(opt.mode)}
                className={`min-h-ctrl-md rounded-sm border px-3 py-1.5 text-xs font-medium transition-colors duration-fast ease-state ${
                  active
                    ? "border-accent bg-accent-subtle text-accent"
                    : "border-border-control bg-canvas text-fg hover:bg-surface-elevated"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {onContrastModeChange ? (
          <div className="pt-1">
            <div className="mb-2 text-xs font-medium text-fg-muted">Contrast</div>
            <div role="group" aria-label="Contrast mode" className="flex flex-wrap gap-2">
              {(
                [
                  { mode: "standard", label: "Standard" },
                  { mode: "high", label: "High contrast" },
                ] as const
              ).map((opt) => {
                const active = contrastMode === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onContrastModeChange(opt.mode)}
                    className={`min-h-ctrl-md rounded-sm border px-3 py-1.5 text-xs font-medium transition-colors duration-fast ease-state ${
                      active
                        ? "border-accent bg-accent-subtle text-accent"
                        : "border-border-control bg-canvas text-fg hover:bg-surface-elevated"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-fg-muted">
              High contrast remaps all surfaces to solid colors with stronger borders (WCAG 2.2 AAA-adjacent).
            </p>
          </div>
        ) : null}
      </section>

      {/* 3-Up Live Density Preview */}
      <section aria-label="Interface density" className="space-y-3 rounded-md border border-border-strong bg-surface p-4">
        <div>
          <h3 className="text-[15px] font-semibold text-fg">
            Row &amp; Control Density
          </h3>
          <p className="mt-0.5 text-xs text-fg-muted">
            Select a density profile; coarse touch pointers automatically enforce 44×44px minimum hit targets.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {DENSITY_CARDS.map((card) => {
            const selected = densityMode === card.mode;
            return (
              <button
                key={card.mode}
                type="button"
                aria-pressed={selected}
                onClick={() => onDensityModeChange(card.mode)}
                className={`flex flex-col gap-2.5 rounded-md border p-3 text-start transition-colors duration-fast ease-state ${
                  selected
                    ? "border-accent bg-accent-subtle text-fg"
                    : "border-border-control bg-canvas text-fg hover:bg-surface-elevated"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-fg">{card.title}</span>
                  {selected ? <SemanticBadge kind="opencore" labelOverride="Active" /> : null}
                </div>
                <div className="w-full space-y-1 font-mono text-[11px]">
                  <div
                    style={{ height: `${card.rowPx}px` }}
                    className="flex items-center justify-between rounded-xs bg-chrome px-2 text-fg"
                  >
                    <span>#1283 Edited</span>
                    <span>{`${card.rowPx}px`}</span>
                  </div>
                  <div
                    style={{ height: `${card.rowPx}px` }}
                    className="flex items-center justify-between rounded-xs bg-canvas px-2 text-fg-muted"
                  >
                    <span>#1282 Allowed</span>
                    <span>✓</span>
                  </div>
                </div>
                <span className="text-[11px] text-fg-muted">{card.note}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 8-Locale Switcher & Reduce Motion */}
      <section aria-label="Locale and motion" className="space-y-3.5 rounded-md border border-border-strong bg-surface p-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor={localeSelectId} className="block text-xs font-semibold text-fg">
              Interface locale
            </label>
            <select
              id={localeSelectId}
              value={locale}
              onChange={(e) => {
                const found = LOCALE_OPTIONS.find((l) => l.code === e.target.value);
                if (found) onLocaleChange(found.code);
              }}
              className="min-h-ctrl-md w-full rounded-xs border border-border-control bg-canvas px-2.5 py-1.5 text-xs text-fg"
            >
              {LOCALE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2.5 self-end py-1">
            <input
              id={reduceMotionId}
              type="checkbox"
              checked={reduceMotion}
              onChange={(e) => onReduceMotionChange(e.target.checked)}
              className="h-4 w-4 accent-accent"
            />
            <label htmlFor={reduceMotionId} className="text-xs font-medium text-fg">
              Reduce motion (disable non-essential transitions)
            </label>
          </div>
        </div>
      </section>
    </div>
  );
}

export interface SettingsLabsPanelProps {
  runBenchmarkFn?: typeof runLabsBenchmark;
}

export function SettingsLabsPanel({
  runBenchmarkFn = runLabsBenchmark,
}: SettingsLabsPanelProps): React.JSX.Element {
  const [cards, setCards] = useState<LabsCardRecord[]>(INITIAL_LABS_CARDS);
  const [runningIds, setRunningIds] = useState<Record<string, boolean>>({});
  const runningSetRef = useRef<Set<string>>(new Set());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleRunCard = async (card: LabsCardRecord) => {
    if (!card.runKind || runningSetRef.current.has(card.id)) return;
    runningSetRef.current.add(card.id);
    setRunningIds((prev) => ({ ...prev, [card.id]: true }));
    try {
      const res = await runBenchmarkFn(card.runKind);
      if (!mountedRef.current) return;
      setCards((prev) =>
        prev.map((item) =>
          item.id === card.id
            ? {
                ...item,
                epistemicStatus: res.epistemicStatus,
                metricLabel: res.metricLabel,
                metricValue: res.metricValue,
                lastRunAt: res.completedAt,
              }
            : item,
        ),
      );
    } catch {
      // Retain existing epistemic status if benchmark run fails
    } finally {
      runningSetRef.current.delete(card.id);
      if (mountedRef.current) {
        setRunningIds((prev) => {
          const next = { ...prev };
          delete next[card.id];
          return next;
        });
      }
    }
  };

  return (
    <div className="space-y-5 text-ui text-fg">
      <SettingsPanelHeader
        title="Labs — Epistemic Workbench"
        purpose="Every experimental capability carries an explicit epistemic badge (Simulated, Estimated, Prototype, or Live) so synthetic fixtures never masquerade as measured telemetry."
      />

      <div className="grid gap-3.5 md:grid-cols-2">
        {cards.map((card) => {
          const isSimulated = card.epistemicStatus === "simulated";
          return (
            <section
              key={card.id}
              data-testid={`labs-card-${card.id}`}
              aria-label={card.title}
              className={`flex flex-col justify-between gap-3 rounded-md border p-4 ${
                isSimulated
                  ? "border-dashed border-border-control bg-surface"
                  : "border-solid border-border-strong bg-surface"
              }`}
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-fg">{card.title}</h3>
                  <SemanticBadge kind={card.epistemicStatus} />
                </div>
                <p className="text-xs text-fg-muted">{card.summary}</p>
                <div className="rounded-xs border border-border bg-canvas px-2.5 py-2 text-xs">
                  <div className="text-[11px] text-fg-muted">{card.metricLabel}</div>
                  <div className="mt-0.5 font-mono font-semibold text-fg">
                    <code dir="ltr" className="unicode-bidi-isolate">
                      {card.metricValue}
                    </code>
                  </div>
                </div>
                <p className="text-[11px] text-fg-muted">{card.methodologyNote}</p>
              </div>

              {card.actionLabel && card.runKind ? (
                <div className="flex justify-end pt-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={Boolean(runningIds[card.id])}
                    onClick={() => void handleRunCard(card)}
                  >
                    {card.actionLabel}
                  </Button>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function SettingsGeneralPanel({
  workspacePath = "/workspace/keelway",
  workspaceBranch = "feat/unified-dev-app",
  onOpenOnboarding,
  verifyChainFn = verifyAuditChain,
  fetchSbomFn = fetchSbom,
}: {
  workspacePath?: string;
  workspaceBranch?: string;
  onOpenOnboarding?: () => void;
  verifyChainFn?: typeof verifyAuditChain;
  fetchSbomFn?: typeof fetchSbom;
}): React.JSX.Element {
  const [chain, setChain] = useState<ChainVerificationState | null>(null);
  const [chainFailed, setChainFailed] = useState(false);
  const [sbom, setSbom] = useState<{ spdxVersion: string; packagesCount?: number; generatedAt?: string; zeroCdnVerified: boolean } | null>(null);
  const [sbomFailed, setSbomFailed] = useState(false);
  const verifyChainRef = useRef(verifyChainFn);
  verifyChainRef.current = verifyChainFn;
  const fetchSbomRef = useRef(fetchSbomFn);
  fetchSbomRef.current = fetchSbomFn;

  useEffect(() => {
    let cancelled = false;
    verifyChainRef.current()
      .then((state) => { if (!cancelled) setChain(state); })
      .catch(() => { if (!cancelled) setChainFailed(true); });
    fetchSbomRef.current()
      .then((state) => { if (!cancelled) setSbom(state); })
      .catch(() => { if (!cancelled) setSbomFailed(true); });
    return () => { cancelled = true; };
  }, []);

  const chainLabel = chainFailed
    ? "unavailable"
    : chain === null
      ? "checking…"
      : chain.status === "verified"
        ? `tape chain verified · ${chain.totalEntries ?? "unreported"} entries`
        : chain.status === "broken"
          ? `tape chain broken at seq ${chain.brokenAtSeq ?? "?"}`
          : `tape chain ${chain.status}`;
  const sbomLabel = sbomFailed
    ? "unavailable"
    : sbom === null
      ? "checking…"
      : `${sbom.spdxVersion} · ${sbom.packagesCount != null ? `${sbom.packagesCount} components` : "component count unreported"}`;

  return (
    <div className="space-y-5 text-ui text-fg">
      <SettingsPanelHeader
        title="General & Workspace"
        purpose="Bound local repository root, loopback runtime address, and first-run readiness wizard."
      />

      <section aria-label="Workspace binding" className="space-y-3 rounded-md border border-border-strong bg-surface p-4 text-xs">
        <dl className="divide-y divide-border rounded-sm border border-border bg-canvas">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-fg-muted">Workspace root</dt>
            <dd className="font-mono text-fg">
              <code dir="ltr" className="unicode-bidi-isolate">{workspacePath}</code>
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-fg-muted">Active Git branch</dt>
            <dd className="font-mono text-fg">
              <code dir="ltr" className="unicode-bidi-isolate">{workspaceBranch}</code>
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-fg-muted">Loopback daemon origin</dt>
            <dd className="font-mono text-accent">
              <code dir="ltr" className="unicode-bidi-isolate">http://127.0.0.1:7420</code>
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-fg-muted">Session token</dt>
            <dd className="font-mono text-fg">
              {(() => {
                const token = getStudioToken();
                return token ? (
                  <>
                    <code dir="ltr" className="unicode-bidi-isolate">{`${token.slice(0, 8)}…`}</code>
                    <span className="text-fg-muted"> · rotate via CLI</span>
                  </>
                ) : (
                  <span className="text-fg-muted">not configured — unauthenticated loopback</span>
                );
              })()}
            </dd>
          </div>
        </dl>

        <div className="flex justify-end pt-1">
          <Button size="sm" variant="secondary" onClick={() => onOpenOnboarding?.()}>
            Re-open first-run setup
          </Button>
        </div>
      </section>

      <section aria-label="About and updates" className="space-y-3 rounded-md border border-border-strong bg-surface p-4 text-xs">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-[15px] font-semibold text-fg">About &amp; updates</h3>
          <span className="font-mono text-[11px] text-fg-muted">live reads</span>
        </div>
        <dl className="divide-y divide-border rounded-sm border border-border bg-canvas">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-fg-muted">Keelway</dt>
            <dd className="font-mono text-fg">
              <code dir="ltr" className="unicode-bidi-isolate">{`v${appPackage.version}`}</code>
              <span className="text-fg-muted"> · dev channel</span>
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-fg-muted">Update channel</dt>
            <dd className="text-fg-muted">none configured — dev app</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-fg-muted">Runtime</dt>
            <dd className="text-fg">
              <code dir="ltr" className="unicode-bidi-isolate font-mono">FastAPI + SQLite WAL</code>
              <span className={chainFailed || chain?.status === "broken" ? "text-danger" : "text-fg-muted"}>
                {` · ${chainLabel}`}
              </span>
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <dt className="text-fg-muted">SBOM</dt>
            <dd className={sbomFailed ? "text-fg-muted" : "font-mono text-fg"}>{sbomLabel}</dd>
          </div>
        </dl>
        <p className="text-fg-muted">
          Unverified updates are refused — there is no &quot;trust anyway&quot; path.
        </p>
      </section>
    </div>
  );
}

const SHORTCUT_ROWS: ReadonlyArray<{ keys: string; scope: string; behavior: string }> = [
  { keys: "⌘K / Ctrl+K", scope: "Global shell", behavior: "Open Command Palette (navigation only; never runs approvals)" },
  { keys: "F6 / Shift+F6", scope: "Global shell", behavior: "Cycle landmark panes (Sidebar → Workspace → Review → Logs → Status bar)" },
  { keys: "⌘1 / ⌘2 / ⌘3", scope: "Global shell", behavior: "Focus Sidebar (⌘1), Main workspace (⌘2), or focus open Review drawer (⌘3)" },
  { keys: "⌘J / Ctrl+J", scope: "Global shell", behavior: "Toggle Logs, Sandbox Terminal & Network drawer" },
  { keys: "⌘⇧A / Ctrl+Shift+A", scope: "Pending P-10 gate", behavior: "Jump focus directly to active P-10 approval heading" },
  { keys: "⌘↵ / Ctrl+Enter", scope: "Composer only", behavior: "Send prompt from AgentComposer (strictly isolated from P-10 gates)" },
  { keys: "⌘⇧Y / ⌘⇧N", scope: "Local P-10 Variants A/B", behavior: "Allow once / Deny local edit or command (disabled on Variant C network gates)" },
  { keys: "Alt+A", scope: "Non-input shell", behavior: "Toggle Tier-3 Air-Gap socket lock (ignored while typing in inputs)" },
  { keys: "⌘⇧R", scope: "Desktop shell only", behavior: "Open Record SHA-256 ledger (yielded to browser reload in web tabs)" },
  { keys: "⌘⇧O / Ctrl+Shift+O", scope: "Global shell", behavior: "Open the Fleet overlay (agents and workspaces map)" },
];

export function SettingsKeyboardPanel(): React.JSX.Element {
  return (
    <div className="space-y-5 text-ui text-fg">
      <SettingsPanelHeader
        title="Keyboard Shortcuts"
        purpose="Collision-free landmark navigation and P-10 human-only approval gesture boundaries."
      />

      <div className="overflow-x-auto rounded-md border border-border-strong bg-surface">
        <table aria-label="Keyboard shortcuts reference" className="w-full border-collapse text-start text-xs">
          <thead className="border-b border-border-strong bg-chrome text-fg-muted">
            <tr>
              <th scope="col" className="px-3 py-2 text-start font-semibold">Shortcut</th>
              <th scope="col" className="px-3 py-2 text-start font-semibold">Scope</th>
              <th scope="col" className="px-3 py-2 text-start font-semibold">Action &amp; Safety Invariant</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {SHORTCUT_ROWS.map((row) => (
              <tr key={row.keys} className="min-h-table-row hover:bg-surface-elevated">
                <td className="px-3 py-2 font-mono font-semibold text-fg">
                  <kbd className="rounded-xs border border-border-control bg-canvas px-1.5 py-0.5 text-[11px]">
                    {row.keys}
                  </kbd>
                </td>
                <td className="px-3 py-2 text-fg-muted">{row.scope}</td>
                <td className="px-3 py-2 text-fg">{row.behavior}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
