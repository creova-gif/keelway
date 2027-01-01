import React, { useEffect, useMemo, useState } from "react";
import { AccountPairingPanel } from "@/components/platform/AccountPairingPanel";
import { KHubAirgapMirrorPanel } from "@/components/platform/KHubAirgapMirrorPanel";
import { McpLockfileAndBenchPanel } from "@/components/platform/McpLockfileAndBenchPanel";
import { Button } from "@/components/ui/Button";
import { FilterBar, FilterChips, SearchField } from "@/components/ui/FilterBar";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import { persistPackageConfig, readPersistedPackageConfigs } from "@/lib/packageConfigs";
import type { MarketplacePublishPayload } from "@/lib/platformApi";
import {
  MARKETPLACE_CATEGORIES,
  scanMarketplacePackageClient,
  type MarketplaceCategoryId,
  type MarketplacePackageItem,
  type MarketplaceScanReport,
} from "@/lib/platformData";
import type { WorkspaceRbacRole } from "@/lib/platformKbrainApi";

export {
  DocumentationWorkspaceView,
  type DocumentationWorkspaceViewProps,
} from "./DocumentationWorkspaceView";
export {
  SecurityPostureBanner,
  SecurityWorkspaceView,
  type SecurityPostureBannerProps,
  type SecurityWorkspaceViewProps,
} from "./SecurityWorkspaceView";

export interface MarketplaceWorkspaceViewProps {
  packages: MarketplacePackageItem[];
  installedPackageIds: string[];
  onToggleInstallPackage: (packageId: string) => void;
  onPublishVerifiedPackage: (
    pkg: MarketplacePackageItem,
    publishPayload: MarketplacePublishPayload,
  ) => Promise<{ ok: boolean; manifestSha256?: string; securityVerified?: boolean }>;
  workspaceId?: string;
  activeRbacRole?: WorkspaceRbacRole;
}

type PublisherTierFilter = "all" | "first_party" | "verified_third_party" | "enterprise_partner";

interface PackageRuntimeConfig {
  writeScope: string;
  envSecretRef: string;
  saved: boolean;
}

const PUBLISHER_TIER_FILTERS: ReadonlyArray<{ id: PublisherTierFilter; label: string }> = [
  { id: "all", label: "All Publishers" },
  { id: "first_party", label: "1st-Party" },
  { id: "verified_third_party", label: "Verified 3rd-Party (85/15)" },
  { id: "enterprise_partner", label: "Enterprise Partner (80/20)" },
];

export function MarketplaceWorkspaceView({
  packages,
  installedPackageIds,
  onToggleInstallPackage,
  onPublishVerifiedPackage,
  workspaceId = "default",
  activeRbacRole = "owner",
}: MarketplaceWorkspaceViewProps): React.JSX.Element {
  const [selectedCategory, setSelectedCategory] = useState<MarketplaceCategoryId | "all">("all");
  const [publisherFilter, setPublisherFilter] = useState<PublisherTierFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [localInstalledIds, setLocalInstalledIds] = useState<string[]>(installedPackageIds);
  const [localPublished, setLocalPublished] = useState<MarketplacePackageItem[]>([]);
  const [openConfigPkgId, setOpenConfigPkgId] = useState<string | null>(null);
  const [configsByPkgId, setConfigsByPkgId] = useState<Record<string, PackageRuntimeConfig>>(() => {
    const persisted = readPersistedPackageConfigs();
    const out: Record<string, PackageRuntimeConfig> = {};
    for (const [pkgId, cfg] of Object.entries(persisted)) {
      out[pkgId] = { ...cfg, saved: true };
    }
    return out;
  });

  const [pkgName, setPkgName] = useState("");
  const [pkgCategory, setPkgCategory] = useState<MarketplaceCategoryId>("agent_skill");
  const [pkgInstructions, setPkgInstructions] = useState(
    "Audit workspace schemas in read-only mode and summarize migration steps.",
  );
  const [pkgWritePaths, setPkgWritePaths] = useState("reports/*");
  const [pkgPriceUsd, setPkgPriceUsd] = useState("14");
  const [scanReport, setScanReport] = useState<MarketplaceScanReport | null>(null);
  const [publishedCurrentScan, setPublishedCurrentScan] = useState(false);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    setLocalInstalledIds(installedPackageIds);
  }, [installedPackageIds]);

  const allPackages = useMemo(() => {
    const seen = new Set(packages.map((p) => p.id));
    return [...localPublished.filter((p) => !seen.has(p.id)), ...packages];
  }, [localPublished, packages]);

  const visiblePackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPackages.filter((p) => {
      if (selectedCategory !== "all" && p.category !== selectedCategory) return false;
      if (publisherFilter !== "all" && p.publisherTier !== publisherFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.publisher.toLowerCase().includes(q)
      );
    });
  }, [allPackages, publisherFilter, searchQuery, selectedCategory]);

  const handleToggleInstall = (pkg: MarketplacePackageItem) => {
    const wasInstalled = localInstalledIds.includes(pkg.id);
    setLocalInstalledIds((prev) =>
      wasInstalled ? prev.filter((id) => id !== pkg.id) : [...prev, pkg.id],
    );
    if (wasInstalled && openConfigPkgId === pkg.id) setOpenConfigPkgId(null);
    onToggleInstallPackage(pkg.id);
  };

  const getPkgConfig = (pkgId: string): PackageRuntimeConfig =>
    configsByPkgId[pkgId] ?? { writeScope: "./reports/*", envSecretRef: "KEELWAY_SCOPED_TOKEN", saved: false };

  const updatePkgConfig = (pkgId: string, patch: Partial<PackageRuntimeConfig>) => {
    setConfigsByPkgId((prev) => ({ ...prev, [pkgId]: { ...getPkgConfig(pkgId), ...patch } }));
  };

  const savePkgConfig = (pkgId: string) => {
    const cfg = getPkgConfig(pkgId);
    const persisted = persistPackageConfig(pkgId, { writeScope: cfg.writeScope, envSecretRef: cfg.envSecretRef });
    updatePkgConfig(pkgId, { saved: persisted });
  };

  const evaluateCandidate = () => {
    const cleanName = pkgName.trim() || "Untitled Extension";
    const report = scanMarketplacePackageClient({
      name: cleanName,
      category: pkgCategory,
      publisherTier: "verified_third_party",
      instructions: pkgInstructions,
      writePaths: pkgWritePaths,
      networkFull: false,
      requiresP10Approval: true,
    });
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "extension";
    const id = `pkg-custom-${slug}-${Date.now()}`;
    const writePathsList = pkgWritePaths.split(",").map((s) => s.trim()).filter(Boolean);
    const priceUsd = Math.max(0, Number.parseFloat(pkgPriceUsd) || 0);
    const pkg: MarketplacePackageItem = {
      id,
      name: cleanName,
      category: pkgCategory,
      publisher: "Workspace Creator",
      publisherTier: "verified_third_party",
      revenueSplitLabel: report.revenueSplitLabel,
      priceLabel: priceUsd <= 0 ? "Free" : `$${priceUsd} / mo`,
      summary: pkgInstructions.trim().slice(0, 140),
      manifestSha256: report.manifestSha256,
      securityVerified: false,
    };
    const publishPayload: MarketplacePublishPayload = {
      id,
      name: cleanName,
      kind: pkgCategory,
      publisher: "Workspace Creator",
      publisher_tier: "verified_third_party",
      pricing_model: "monthly",
      price_usd: priceUsd,
      description: pkgInstructions.trim(),
      permissions: {
        read_paths: ["./"],
        write_paths: writePathsList,
        network: "none",
        requires_p10_approval: true,
      },
    };
    return { report, pkg, publishPayload };
  };

  const handleScanOnly = () => {
    setScanReport(evaluateCandidate().report);
    setPublishedCurrentScan(false);
  };

  const handlePublishScanned = () => {
    if (publishing) return;
    const { report, pkg, publishPayload } = evaluateCandidate();
    setScanReport(report);
    if (!report.passed) {
      setPublishedCurrentScan(false);
      return;
    }
    setPublishing(true);
    setLocalPublished((prev) => [pkg, ...prev]);
    setLocalInstalledIds((prev) => (prev.includes(pkg.id) ? prev : [...prev, pkg.id]));
    void onPublishVerifiedPackage(pkg, publishPayload)
      .then((res) => {
        if (!res.ok) {
          setLocalPublished((prev) => prev.filter((p) => p.id !== pkg.id));
          setLocalInstalledIds((prev) => prev.filter((id) => id !== pkg.id));
          setPublishedCurrentScan(false);
          return;
        }
        setLocalPublished((prev) =>
          prev.map((p) =>
            p.id === pkg.id
              ? {
                  ...p,
                  ...(res.manifestSha256 ? { manifestSha256: res.manifestSha256 } : {}),
                  securityVerified: res.securityVerified === true,
                }
              : p,
          ),
        );
        setPublishedCurrentScan(true);
      })
      .finally(() => setPublishing(false));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1">
          <h1 className="text-base font-semibold text-fg">Marketplace</h1>
          <p className="text-xs text-fg-muted">
            First-party and verified third-party packages — every listing passes a pre-publish security scan.
          </p>
        </div>
        <SemanticBadge kind="passed" labelOverride={`${localInstalledIds.length} Installed`} />
      </div>

      <KHubAirgapMirrorPanel workspaceId={workspaceId} activeRbacRole={activeRbacRole} />

      <FilterBar aria-label="Marketplace filters" className="justify-between">
        <SearchField
          className="min-w-[240px] flex-1"
          label="Search marketplace packages"
          aria-label="Search marketplace packages"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search agents, skills, publishers, or capabilities…"
        />
        <FilterChips
          label="Filter by publisher tier"
          options={PUBLISHER_TIER_FILTERS.map((t) => ({ value: t.id, label: t.label }))}
          value={publisherFilter}
          onChange={setPublisherFilter}
        />
      </FilterBar>

      <FilterChips
        label="Marketplace categories"
        options={[
          { value: "all" as const, label: "All Categories" },
          ...MARKETPLACE_CATEGORIES.map((cat) => ({ value: cat.id, label: cat.label })),
        ]}
        value={selectedCategory}
        onChange={setSelectedCategory}
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <section aria-label="Marketplace catalog listings" className="grid content-start gap-3 md:grid-cols-2">
        <h2 className="sr-only">Verified Packages</h2>
        {visiblePackages.map((pkg) => {
          const isInstalled = localInstalledIds.includes(pkg.id);
          const isConfigOpen = isInstalled && openConfigPkgId === pkg.id;
          const cfg = getPkgConfig(pkg.id);

          return (
            <article key={pkg.id} className="flex flex-col justify-between gap-3 rounded-md border border-border-strong bg-surface p-3.5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-fg">{pkg.name}</h3>
                  <span className="font-mono text-xs font-semibold text-accent">{pkg.priceLabel}</span>
                </div>
                <p className="text-xs text-fg-muted">{pkg.summary}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-1 font-mono text-[11px]">
                  {pkg.seeded ? <SemanticBadge kind="seeded" /> : null}
                  {pkg.securityVerified ? (
                    <span className="rounded-xs border border-ok/40 bg-ok-subtle px-1.5 py-0.5 text-ok">
                      {pkg.manifestSha256.startsWith("sha256:")
                        ? "SHA-256 + Prompt-Injection Verified"
                        : "Prompt-Injection Verified"}
                    </span>
                  ) : (
                    <span className="rounded-xs border border-danger/40 bg-danger-subtle px-1.5 py-0.5 text-danger">
                      Unsigned — scan finding open
                    </span>
                  )}
                  <span className="rounded-xs border border-border bg-chrome px-1.5 py-0.5 text-fg-muted">
                    {pkg.revenueSplitLabel}
                  </span>
                  {pkg.manifestSha256 ? (
                    <code className="text-fg-muted">{pkg.manifestSha256}</code>
                  ) : (
                    <span className="text-fg-muted">manifest hash not published</span>
                  )}
                </div>
                {isInstalled ? (
                  <div className="mt-1.5 rounded-xs border border-accent/35 bg-accent-subtle px-2 py-1 font-mono text-[11px] text-accent">
                    {`Installed · ${pkg.manifestSha256 ? `manifest ${pkg.manifestSha256}` : "manifest unsigned"} · scoped writes editable via Configure`}
                  </div>
                ) : null}
              </div>

              {isConfigOpen ? (
                <div className="space-y-2 rounded-xs border border-border bg-chrome p-2.5 text-xs">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-[11px] text-fg-muted">
                      <span>Scoped write path</span>
                      <input
                        type="text"
                        aria-label={`Scoped write path for ${pkg.name}`}
                        value={cfg.writeScope}
                        onChange={(e) => updatePkgConfig(pkg.id, { writeScope: e.target.value, saved: false })}
                        className="min-h-ctrl-sm rounded-xs border border-border-control bg-canvas px-2 py-0.5 font-mono text-xs text-fg"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-[11px] text-fg-muted">
                      <span>Env variable ref</span>
                      <input
                        type="text"
                        aria-label={`Environment variable ref for ${pkg.name}`}
                        value={cfg.envSecretRef}
                        onChange={(e) => updatePkgConfig(pkg.id, { envSecretRef: e.target.value, saved: false })}
                        className="min-h-ctrl-sm rounded-xs border border-border-control bg-canvas px-2 py-0.5 font-mono text-xs text-fg"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Button size="sm" variant="primary" onClick={() => savePkgConfig(pkg.id)}>
                      Save Config
                    </Button>
                    {cfg.saved ? <span role="status" className="font-mono text-[11px] text-ok">Config saved locally</span> : null}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                <span className="text-[11px] text-fg-muted">{`By ${pkg.publisher}`}</span>
                <div className="flex items-center gap-1.5">
                  {isInstalled ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-expanded={isConfigOpen}
                      onClick={() => setOpenConfigPkgId((prev) => (prev === pkg.id ? null : pkg.id))}
                    >
                      Configure
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant={isInstalled ? "secondary" : "primary"}
                    aria-label={`${isInstalled ? "Uninstall" : "Install"} package ${pkg.name}`}
                    disabled={!pkg.securityVerified && !isInstalled}
                    title={!pkg.securityVerified && !isInstalled ? "Install inert — unsigned package" : undefined}
                    onClick={() => handleToggleInstall(pkg)}
                  >
                    {isInstalled ? "Installed · Uninstall" : pkg.securityVerified ? "Install" : "Install (inert)"}
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      <aside aria-label="Account and pairing" className="xl:sticky xl:top-4">
        <AccountPairingPanel />
      </aside>
      </div>

      <section aria-label="Validate and publish package" className="space-y-3 rounded-md border border-border-strong bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-fg">Validate &amp; Publish Package (MarketplaceSecurityScanner)</h2>
            <p className="text-xs text-fg-muted">
              Scans manifests and prompts for prompt-injection, dangerous shell/eval hooks, wildcard permissions, and leaked secrets before listing.
            </p>
          </div>
          <span className="rounded-xs border border-accent/40 bg-accent-subtle px-2 py-0.5 font-mono text-[11px] text-accent">
            Declared Split: 85% Creator / 15% Platform
          </span>
        </div>

        <form onSubmit={(e) => { e.preventDefault(); handlePublishScanned(); }} className="grid gap-3 md:grid-cols-3">
          <label className="flex flex-col gap-1 text-xs text-fg-muted">
            <span>Package name</span>
            <input
              type="text"
              aria-label="Package name"
              value={pkgName}
              onChange={(e) => setPkgName(e.target.value)}
              placeholder="e.g. OpenAPI Contract Verifier"
              className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 text-xs text-fg"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-fg-muted">
            <span>Package category</span>
            <select
              aria-label="Package category"
              value={pkgCategory}
              onChange={(e) => setPkgCategory(e.target.value as MarketplaceCategoryId)}
              className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2 py-1 text-xs text-fg"
            >
              {MARKETPLACE_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.label}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-fg-muted">
            <span>Declared write paths</span>
            <input
              type="text"
              aria-label="Declared write paths"
              value={pkgWritePaths}
              onChange={(e) => setPkgWritePaths(e.target.value)}
              className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 font-mono text-xs text-fg"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-fg-muted">
            <span>Price (USD / month, 0 = free)</span>
            <input
              type="number"
              min={0}
              step="0.01"
              aria-label="Price USD per month"
              value={pkgPriceUsd}
              onChange={(e) => setPkgPriceUsd(e.target.value)}
              className="min-h-ctrl-sm rounded-sm border border-border-control bg-canvas px-2.5 py-1 font-mono text-xs text-fg"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-fg-muted md:col-span-2">
            <span>Manifest instructions &amp; execution hooks</span>
            <textarea
              rows={2}
              aria-label="Manifest instructions & execution hooks"
              value={pkgInstructions}
              onChange={(e) => setPkgInstructions(e.target.value)}
              className="rounded-sm border border-border-control bg-canvas px-2.5 py-1.5 font-mono text-xs text-fg"
            />
          </label>
          <div className="flex flex-wrap items-center gap-2 md:col-span-3">
            <Button type="button" size="sm" variant="secondary" onClick={handleScanOnly}>Run Security Scan</Button>
            <Button type="submit" size="sm" variant="primary" loading={publishing}>Scan &amp; Publish Package</Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={publishing || !scanReport || !scanReport.passed || publishedCurrentScan}
              onClick={handlePublishScanned}
            >
              {publishing ? "Publishing…" : "Publish Verified Package to Workspace"}
            </Button>
          </div>
        </form>

        {scanReport ? (
          scanReport.passed ? (
            <div role="status" className="rounded-sm border border-ok/40 bg-ok-subtle px-3 py-2 text-xs text-fg">
              <span className="font-semibold text-ok">Pre-Publish Security Scan Passed · Risk Grade A</span> —{" "}
              {publishedCurrentScan ? "Published" : "Ready to publish"} with{" "}
              <code className="font-mono">{scanReport.manifestSha256}</code> ({scanReport.revenueSplitLabel}).
            </div>
          ) : (
            <div role="alert" className="space-y-1 rounded-sm border border-danger/50 bg-danger-subtle px-3 py-2 text-xs text-fg">
              <div className="font-semibold text-danger">Publication Blocked by MarketplaceSecurityScanner (Risk Grade: BLOCKED)</div>
              <ul className="list-inside list-disc font-mono text-[11px]">
                {scanReport.findings.map((f) => (
                  <li key={f.code}><strong>{f.code}</strong>: {f.message}</li>
                ))}
              </ul>
            </div>
          )
        ) : null}
      </section>

      <McpLockfileAndBenchPanel workspaceId={workspaceId} activeRbacRole={activeRbacRole} />
    </div>
  );
}
