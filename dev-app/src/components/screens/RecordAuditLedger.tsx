import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type ExportBundleReceipt,
  RecordChainCallouts,
  RecordEntryInspector,
  RecordOutcomeBadge,
  type RecordEntryInspectorProps,
} from "@/components/screens/RecordEntryInspector";
import { BrandMark } from "@/components/ui/BrandMark";
import { RecordTracesTable } from "@/components/screens/RecordTracesTable";
import { Button } from "@/components/ui/Button";
import { HashCode } from "@/components/ui/HashCode";
import { SemanticBadge } from "@/components/ui/SemanticBadge";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar, FilterSelect, SearchField } from "@/components/ui/FilterBar";
import {
  createAuditHeadAnchor,
  exportAuditBundle,
  fetchAuditEntries,
  fetchAuditMerkleProof,
  verifyAuditChain,
} from "@/lib/api";
import type {
  ChainVerificationState,
  RecordActorKind,
  RecordLedgerEntry,
  RecordOutcomeKind,
} from "@/lib/types";

export { RecordEntryInspector, type RecordEntryInspectorProps };

export interface RecordAuditLedgerProps {
  initialEntries?: RecordLedgerEntry[];
  initialChainState?: ChainVerificationState;
  selectedSeq?: number | null;
  initialSelectedSeq?: number | null;
  defaultInspectorOpen?: boolean;
  verifyRequestNonce?: number;
  loading?: boolean;
  error?: string | null;
  onSelectSeq?: (seq: number | null) => void;
  onChainStateChange?: (state: ChainVerificationState) => void;
  onOpenDiffInReview?: (diffPath: string, seq: number) => void;
  fetchEntriesFn?: typeof fetchAuditEntries;
  verifyChainFn?: typeof verifyAuditChain;
  fetchMerkleProofFn?: typeof fetchAuditMerkleProof;
  exportBundleFn?: typeof exportAuditBundle;
  anchorFn?: typeof createAuditHeadAnchor;
}

const ACTOR_OPTIONS: ReadonlyArray<{ value: "all" | RecordActorKind; label: string }> = [
  { value: "all", label: "All actors" },
  { value: "human", label: "Human" },
  { value: "agent", label: "Agent" },
  { value: "policy", label: "Policy" },
  { value: "system", label: "System" },
  { value: "unreported", label: "Unreported" },
];

const OUTCOME_OPTIONS: ReadonlyArray<{ value: "all" | RecordOutcomeKind; label: string }> = [
  { value: "all", label: "All outcomes" },
  { value: "passed", label: "Passed" },
  { value: "ready", label: "Ready" },
  { value: "allowed", label: "Allowed" },
  { value: "denied", label: "Denied" },
  { value: "blocked", label: "Blocked" },
  { value: "failed", label: "Failed" },
];

function buildDistinctOptions(
  allLabel: string,
  values: string[],
): Array<{ value: string; label: string }> {
  return [
    { value: "all", label: allLabel },
    ...Array.from(new Set(values)).filter(Boolean).map((v) => ({ value: v, label: v })),
  ];
}

function triggerSafeBrowserDownload(filename: string, content: string): void {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof navigator === "undefined" ||
    /jsdom/i.test(navigator.userAgent ?? "") ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return;
  }
  try {
    const objectUrl = URL.createObjectURL(new Blob([content], { type: "application/json;charset=utf-8" }));
    const anchor = Object.assign(document.createElement("a"), {
      href: objectUrl,
      download: filename,
      rel: "noopener",
    });
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  } catch {
    // Non-fatal in sandboxed webviews
  }
}

export function RecordAuditLedger({
  initialEntries,
  initialChainState,
  selectedSeq,
  initialSelectedSeq,
  defaultInspectorOpen = true,
  verifyRequestNonce,
  loading: loadingProp,
  error: errorProp,
  onSelectSeq,
  onChainStateChange,
  onOpenDiffInReview,
  fetchEntriesFn = fetchAuditEntries,
  verifyChainFn = verifyAuditChain,
  fetchMerkleProofFn = fetchAuditMerkleProof,
  exportBundleFn = exportAuditBundle,
  anchorFn = createAuditHeadAnchor,
}: RecordAuditLedgerProps): React.JSX.Element {
  const [entries, setEntries] = useState<RecordLedgerEntry[]>(() => initialEntries ?? []);
  const [isLoading, setIsLoading] = useState<boolean>(
    () => loadingProp ?? initialEntries === undefined,
  );
  const [loadError, setLoadError] = useState<string | null>(() => errorProp ?? null);
  const [chainState, setChainState] = useState<ChainVerificationState>(
    () =>
      initialChainState ?? {
        status: initialEntries ? "verified" : "checking",
        totalEntries: initialEntries?.length ?? 0,
      },
  );
  const [isVerifying, setIsVerifying] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportReceipt, setExportReceipt] = useState<ExportBundleReceipt | null>(null);

  const initialResolvedSeq =
    selectedSeq !== undefined
      ? selectedSeq
      : initialSelectedSeq !== undefined
        ? initialSelectedSeq
        : defaultInspectorOpen && initialEntries && initialEntries.length > 0
          ? initialEntries[0].seq
          : null;

  const [internalSelectedSeq, setInternalSelectedSeq] = useState<number | null>(initialResolvedSeq);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(initialResolvedSeq !== null);
  const [missingPrevSeq, setMissingPrevSeq] = useState<number | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [targetFilter, setTargetFilter] = useState("all");
  const [actorFilter, setActorFilter] = useState<"all" | RecordActorKind>("all");
  const [actionFilter, setActionFilter] = useState("all");
  const [modelFilter, setModelFilter] = useState("all");
  const [outcomeFilter, setOutcomeFilter] = useState<"all" | RecordOutcomeKind>("all");
  const [dateFilter, setDateFilter] = useState("all");

  const inspectorRef = useRef<HTMLElement | null>(null);
  const rowButtonRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const pendingFocusSeqRef = useRef<number | null>(null);

  const selectedSeqRef = useRef(selectedSeq);
  selectedSeqRef.current = selectedSeq;
  const initialSelectedSeqRef = useRef(initialSelectedSeq);
  initialSelectedSeqRef.current = initialSelectedSeq;
  const defaultInspectorOpenRef = useRef(defaultInspectorOpen);
  defaultInspectorOpenRef.current = defaultInspectorOpen;
  const internalSelectedSeqRef = useRef(internalSelectedSeq);
  internalSelectedSeqRef.current = internalSelectedSeq;

  const fetchEntriesRef = useRef(fetchEntriesFn);
  fetchEntriesRef.current = fetchEntriesFn;
  const verifyChainRef = useRef(verifyChainFn);
  verifyChainRef.current = verifyChainFn;
  const exportBundleRef = useRef(exportBundleFn);
  exportBundleRef.current = exportBundleFn;
  const anchorRef = useRef(anchorFn);
  anchorRef.current = anchorFn;
  const onSelectSeqRef = useRef(onSelectSeq);
  onSelectSeqRef.current = onSelectSeq;
  const onChainStateChangeRef = useRef(onChainStateChange);
  onChainStateChangeRef.current = onChainStateChange;

  useEffect(() => {
    onChainStateChangeRef.current?.(chainState);
  }, [chainState]);

  useEffect(() => {
    if (initialEntries !== undefined) {
      setEntries(initialEntries);
      setIsLoading(false);
    }
  }, [initialEntries]);

  useEffect(() => {
    if (initialChainState !== undefined) {
      setChainState(initialChainState);
    }
  }, [initialChainState]);

  useEffect(() => {
    if (selectedSeq !== undefined) {
      setInternalSelectedSeq(selectedSeq);
      setInspectorOpen(selectedSeq !== null);
      setMissingPrevSeq(null);
    }
  }, [selectedSeq]);

  const executeLedgerLoad = useCallback(
    async (
      shouldFetchEntries: boolean,
      shouldVerifyChain: boolean,
      isCancelled?: () => boolean,
    ) => {
      if (!shouldFetchEntries && !shouldVerifyChain) return;
      if (shouldFetchEntries) setIsLoading(true);
      setLoadError(null);

      try {
        const [loadedEntries, verifiedState] = await Promise.all([
          shouldFetchEntries ? fetchEntriesRef.current() : Promise.resolve(null),
          shouldVerifyChain ? verifyChainRef.current() : Promise.resolve(null),
        ]);
        if (isCancelled?.()) return;

        if (loadedEntries !== null) {
          setEntries(loadedEntries);
          if (
            selectedSeqRef.current === undefined &&
            initialSelectedSeqRef.current === undefined &&
            defaultInspectorOpenRef.current &&
            loadedEntries.length > 0
          ) {
            setInternalSelectedSeq((prev) => prev ?? loadedEntries[0].seq);
            setInspectorOpen(true);
          }
        }
        if (verifiedState !== null) {
          setChainState(verifiedState);
        }
      } catch (err: unknown) {
        if (isCancelled?.()) return;
        setLoadError(
          err instanceof Error ? err.message : "Local audit ledger endpoint did not respond.",
        );
      } finally {
        if (!isCancelled?.() && shouldFetchEntries) {
          setIsLoading(false);
        }
      }
    },
    [],
  );

  const needsInitialEntries = initialEntries === undefined;
  const needsInitialChain = initialChainState === undefined;

  useEffect(() => {
    let cancelled = false;
    void executeLedgerLoad(needsInitialEntries, needsInitialChain, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [executeLedgerLoad, needsInitialChain, needsInitialEntries]);

  const handleVerifyChain = useCallback(async () => {
    setIsVerifying(true);
    try {
      const verified = await verifyChainRef.current();
      setChainState(verified);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Chain verification request failed.");
    } finally {
      setIsVerifying(false);
    }
  }, []);

  const lastVerifyNonceRef = useRef<number | undefined>(verifyRequestNonce);
  useEffect(() => {
    if (verifyRequestNonce === undefined || lastVerifyNonceRef.current === verifyRequestNonce) {
      return;
    }
    lastVerifyNonceRef.current = verifyRequestNonce;
    void handleVerifyChain();
  }, [handleVerifyChain, verifyRequestNonce]);

  const closeInspector = useCallback(() => {
    const activeEl = typeof document !== "undefined" ? document.activeElement : null;
    const focusWasInInspector = Boolean(
      activeEl && inspectorRef.current && inspectorRef.current.contains(activeEl),
    );
    const seqToRestore = internalSelectedSeqRef.current;
    setInspectorOpen(false);
    setMissingPrevSeq(null);
    onSelectSeqRef.current?.(null);
    if (focusWasInInspector && seqToRestore !== null) {
      rowButtonRefs.current[seqToRestore]?.focus();
    }
  }, []);

  useEffect(() => {
    if (!inspectorOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        document.querySelector('[role="dialog"]:not([aria-modal="false"]), [role="alertdialog"]')
      ) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        closeInspector();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeInspector, inspectorOpen]);

  const clearFilters = useCallback(() => {
    setSearchQuery("");
    setTargetFilter("all");
    setActorFilter("all");
    setActionFilter("all");
    setModelFilter("all");
    setOutcomeFilter("all");
    setDateFilter("all");
  }, []);

  const handleSelectSeq = useCallback((seq: number) => {
    setInternalSelectedSeq(seq);
    setInspectorOpen(true);
    setMissingPrevSeq(null);
    onSelectSeqRef.current?.(seq);
  }, []);

  const targetOptions = useMemo(() => buildDistinctOptions("All targets", entries.map((e) => e.target)), [entries]);
  const actionOptions = useMemo(() => buildDistinctOptions("All actions", entries.map((e) => e.action)), [entries]);
  const modelOptions = useMemo(() => buildDistinctOptions("All models", entries.map((e) => e.modelId ?? "")), [entries]);
  const dateOptions = useMemo(
    () =>
      buildDistinctOptions(
        "All dates",
        entries.map((e) => e.timestampEt.slice(0, 10)).filter((d) => d.length >= 8),
      ),
    [entries],
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    [targetFilter, actorFilter, actionFilter, modelFilter, outcomeFilter, dateFilter].some(
      (f) => f !== "all",
    );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qBareSeq = q.startsWith("#") ? q.slice(1) : q;

    return entries.filter((entry) => {
      if (targetFilter !== "all" && entry.target !== targetFilter) return false;
      if (actorFilter !== "all" && entry.actorKind !== actorFilter) return false;
      if (actionFilter !== "all" && entry.action !== actionFilter) return false;
      if (modelFilter !== "all" && entry.modelId !== modelFilter) return false;
      if (outcomeFilter !== "all" && entry.outcome !== outcomeFilter) return false;
      if (dateFilter !== "all" && entry.timestampEt.slice(0, 10) !== dateFilter) return false;
      if (!q) return true;

      const haystack = [
        `#${entry.seq ?? "unreported"}`,
        String(entry.seq ?? ""),
        entry.action,
        entry.target,
        entry.hash,
        entry.prevHash,
        entry.actorLabel,
        entry.modelId,
        entry.approvalLabel,
      ]
        .join(" ")
        .toLowerCase();
      return String(entry.seq ?? "").includes(qBareSeq) || haystack.includes(q);
    });
  }, [actionFilter, actorFilter, dateFilter, entries, modelFilter, outcomeFilter, searchQuery, targetFilter]);

  useEffect(() => {
    const pendingSeq = pendingFocusSeqRef.current;
    if (pendingSeq === null) return;
    const btn = rowButtonRefs.current[pendingSeq];
    if (btn) {
      pendingFocusSeqRef.current = null;
      btn.focus();
    }
  }, [filteredEntries]);

  const selectedEntry = useMemo(
    () =>
      internalSelectedSeq !== null
        ? entries.find((entry) => entry.seq !== null && entry.seq === internalSelectedSeq) ?? null
        : null,
    [entries, internalSelectedSeq],
  );

  const handleExportBundle = async () => {
    setIsExporting(true);
    try {
      const bundle = await exportBundleRef.current();
      const anchor = await anchorRef.current().catch(() => null);
      setLoadError(null);
      const jsonlLines = bundle.jsonl.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
      const csvRows = Math.max(
        0,
        bundle.csv.split(/\r?\n/).filter((l) => l.trim().length > 0).length - 1,
      );
      setExportReceipt({
        format: bundle.format,
        generatedAt: bundle.generatedAt,
        jsonlLines,
        csvRows,
        hasPythonVerifier: bundle.verifierScript.trim().length > 0,
        chainStatus: bundle.chainStatus,
        anchor: anchor
          ? {
              headHash: anchor.headHash,
              signature: anchor.signature,
              anchoredAt: anchor.anchoredAt,
              entriesCount: anchor.entriesCount,
            }
          : null,
      });
      triggerSafeBrowserDownload(
        `keelway-record-bundle-${bundle.chainStatus}.json`,
        JSON.stringify({ ...bundle, anchor }, null, 2),
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Unable to export forensic audit bundle.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleOpenBrokenEntry = (brokenSeq: number) => {
    const isVisible = filteredEntries.some((entry) => entry.seq === brokenSeq);
    if (!isVisible && hasActiveFilters) {
      pendingFocusSeqRef.current = brokenSeq;
      clearFilters();
    } else {
      rowButtonRefs.current[brokenSeq]?.focus();
    }
    handleSelectSeq(brokenSeq);
  };

  const handleJumpToPrevSeq = (prevSeq: number) => {
    if (!entries.some((entry) => entry.seq === prevSeq)) {
      setMissingPrevSeq(prevSeq);
      return;
    }
    if (!filteredEntries.some((entry) => entry.seq === prevSeq) && hasActiveFilters) {
      pendingFocusSeqRef.current = prevSeq;
      clearFilters();
    }
    handleSelectSeq(prevSeq);
  };

  const handleRowButtonKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    rowIndex: number,
  ) => {
    const delta = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (delta === 0) return;
    event.preventDefault();
    const neighbor = filteredEntries[rowIndex + delta];
    if (neighbor && neighbor.seq !== null) {
      rowButtonRefs.current[neighbor.seq]?.focus();
      if (inspectorOpen) handleSelectSeq(neighbor.seq);
    }
  };

  const effectiveLoading = loadingProp ?? isLoading;
  const effectiveError = errorProp ?? loadError;
  const [subview, setSubview] = useState<"ledger" | "traces">("ledger");

  const openReceiptFromTrace = useCallback(
    (seq: number) => {
      setSubview("ledger");
      setInternalSelectedSeq(seq);
      setInspectorOpen(true);
      onSelectSeq?.(seq);
    },
    [onSelectSeq],
  );

  return (
    <div className="flex h-full min-h-[480px] w-full overflow-hidden bg-canvas text-ui text-fg">
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-chrome px-4 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <h1 className="text-sm font-semibold text-fg">Evidence</h1>
              <div role="group" aria-label="Evidence view" className="flex rounded-xs border border-border">
                {(["ledger", "traces"] as const).map((view) => (
                  <button
                    key={view}
                    type="button"
                    aria-pressed={subview === view}
                    onClick={() => setSubview(view)}
                    className={`px-2.5 py-0.5 font-mono text-[11px] capitalize transition-colors duration-fast ${
                      subview === view
                        ? "bg-accent/15 text-accent"
                        : "text-fg-muted hover:bg-surface-elevated hover:text-fg"
                    }`}
                  >
                    {view}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-xs text-fg-muted">
              Append-only SHA-256 hash-chained audit ledger · local P-10 & 4D routing provenance
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button size="sm" variant="secondary" loading={isVerifying} onClick={() => void handleVerifyChain()}>
              Verify chain
            </Button>
            <Button size="sm" variant="secondary" loading={isExporting} onClick={() => void handleExportBundle()}>
              Export…
            </Button>
          </div>
        </header>

        {subview === "traces" ? (
          <RecordTracesTable entries={entries} onOpenReceipt={openReceiptFromTrace} />
        ) : (
          <>
        <RecordChainCallouts
          chainState={chainState}
          totalLoadedEntries={entries.length}
          effectiveError={effectiveError}
          isExporting={isExporting}
          exportReceipt={exportReceipt}
          onRetry={() => void executeLedgerLoad(true, true)}
          onOpenBrokenEntry={handleOpenBrokenEntry}
          onExportBundle={() => void handleExportBundle()}
          onDismissExportReceipt={() => setExportReceipt(null)}
        />

        <FilterBar
          aria-label="Filter Record entries"
          className="border-b border-border bg-chrome px-4 py-2"
        >
          <SearchField
            className="min-w-[180px] flex-1"
            label={<>Search <span className="sr-only">Record entries</span></>}
            labelClassName="mb-1 block text-[11px] font-medium text-fg-muted"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search #seq, action, target, hash, actor, model…"
          />

          <FilterSelect label="Target" value={targetFilter} options={targetOptions} onChange={setTargetFilter} />
          <FilterSelect label="Who" value={actorFilter} options={ACTOR_OPTIONS} onChange={setActorFilter} />
          <FilterSelect label="Action" value={actionFilter} options={actionOptions} onChange={setActionFilter} />
          <FilterSelect label="Model" value={modelFilter} options={modelOptions} onChange={setModelFilter} />
          <FilterSelect label="Outcome" value={outcomeFilter} options={OUTCOME_OPTIONS} onChange={setOutcomeFilter} />
          <FilterSelect label="Date" value={dateFilter} options={dateOptions} onChange={setDateFilter} />

          <div className="ms-auto flex items-center gap-2 self-end pb-0.5">
            {hasActiveFilters ? (
              <Button size="sm" variant="ghost" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null}
            <span className="font-mono text-xs tabular-nums text-fg-muted">
              {`Showing ${filteredEntries.length} of ${entries.length} entries`}
            </span>
          </div>
        </FilterBar>

        <div className="min-h-0 flex-1 overflow-auto bg-canvas">
          {effectiveLoading ? (
            <div aria-busy="true" className="space-y-2 p-4">
              <p className="flex items-center gap-2 font-mono text-xs text-fg-muted">
                <BrandMark size={16} showWordmark={false} motion="idle" aria-label="Loading" />
                Loading SHA-256 Record entries…
              </p>
              {[0, 1, 2, 3].map((rowIdx) => (
                <div key={rowIdx} className="h-table-row w-full rounded-xs border border-border bg-surface-elevated" />
              ))}
            </div>
          ) : entries.length === 0 ? (
            <EmptyState
              kicker="Ledger · 0"
              title="No entries recorded yet"
              body="Approved P-10 actions, sandbox test runs, and 4D routing decisions are appended here with SHA-256 chain links."
            />
          ) : filteredEntries.length === 0 ? (
            <EmptyState
              className="gap-2.5"
              kicker="Filtered · 0"
              title="No Record entries match the current filters"
              action={
                <Button size="sm" variant="secondary" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <table
              aria-label="Record SHA-256 audit ledger"
              className="w-full border-collapse text-start text-xs tabular-nums"
            >
              <thead className="sticky top-0 z-sticky border-b border-border-strong bg-chrome text-fg-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 text-start font-semibold whitespace-nowrap">When (ET)</th>
                  <th scope="col" className="px-3 py-2 text-start font-semibold whitespace-nowrap">Who</th>
                  <th scope="col" className="px-3 py-2 text-start font-semibold">What</th>
                  <th scope="col" className="px-3 py-2 text-start font-semibold whitespace-nowrap">Model</th>
                  <th scope="col" className="px-3 py-2 text-start font-semibold whitespace-nowrap">Approval</th>
                  <th scope="col" className="px-3 py-2 text-start font-semibold whitespace-nowrap">Outcome</th>
                  <th scope="col" className="px-3 py-2 text-start font-semibold whitespace-nowrap">Integrity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredEntries.map((entry, rowIndex) => {
                  const isSelected = inspectorOpen && selectedEntry?.seq === entry.seq;
                  const isTamperedHere = chainState.status === "broken" && chainState.brokenAtSeq === entry.seq;
                  const isUntrustedAfterBreak =
                    chainState.status === "broken" &&
                    typeof chainState.brokenAtSeq === "number" &&
                    entry.seq !== null &&
                    entry.seq > chainState.brokenAtSeq;

                  return (
                    <tr
                      key={entry.seq ?? `noseq-${rowIndex}`}
                      data-selected={isSelected ? "true" : undefined}
                      onClick={() => {
                        if (entry.seq !== null) handleSelectSeq(entry.seq);
                      }}
                      className={`h-table-row min-h-table-row cursor-pointer transition-colors duration-fast ease-state ${
                        isSelected
                          ? "border-s-2 border-s-accent bg-accent-subtle"
                          : isTamperedHere
                            ? "bg-danger-subtle"
                            : "hover:bg-surface-elevated"
                      }`}
                    >
                      <td className="px-3 py-2 font-mono whitespace-nowrap text-fg-muted">
                        {entry.timestampEt}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-medium text-fg">{entry.actorLabel}</span>
                          <span className="font-mono text-[11px] text-fg-muted">
                            {`· ${entry.actorKind}`}
                          </span>
                          {entry.seeded ? <SemanticBadge kind="seeded" bare /> : null}
                        </div>
                      </td>
                      <td className="max-w-[280px] px-3 py-2">
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <span className="font-medium text-fg">{entry.action}</span>
                          <code
                            dir="ltr"
                            className="unicode-bidi-isolate truncate font-mono text-[11px] text-fg-muted"
                          >
                            {entry.target}
                          </code>
                        </div>
                      </td>
                      <td className="px-3 py-2 font-mono whitespace-nowrap text-fg">
                        {entry.modelId ? (
                          `${entry.modelId}${entry.modelVersion ? ` ${entry.modelVersion}` : ""}${entry.promptVersion ? ` · ${entry.promptVersion}` : ""}`
                        ) : (
                          <span className="text-fg-dim">not recorded</span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-fg">
                          {entry.approvedByHuman ? (
                            <span aria-hidden="true" className="font-mono text-[11px] font-[640] text-accent">
                              ✓
                            </span>
                          ) : null}
                          <span>{entry.approvalLabel ?? <span className="text-fg-dim">not recorded</span>}</span>
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <RecordOutcomeBadge outcome={entry.outcome} />
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                        <button
                          ref={(el) => {
                            if (entry.seq !== null) rowButtonRefs.current[entry.seq] = el;
                          }}
                          type="button"
                          aria-current={isSelected ? "true" : undefined}
                          aria-expanded={isSelected ? "true" : "false"}
                          disabled={entry.seq === null}
                          title={entry.seq === null ? "Ledger seq unreported — inspector unavailable" : undefined}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (entry.seq !== null) handleSelectSeq(entry.seq);
                          }}
                          onKeyDown={(e) => handleRowButtonKeyDown(e, rowIndex)}
                          className={`inline-flex items-center gap-1.5 rounded-xs border px-2 py-0.5 font-mono text-[11px] transition-colors duration-fast ease-state ${
                            isTamperedHere
                              ? "border-danger bg-danger-subtle font-semibold text-danger"
                              : isUntrustedAfterBreak
                                ? "border-warning bg-warning-subtle text-warning"
                                : isSelected
                                  ? "border-accent bg-accent-subtle font-semibold text-accent"
                                  : "border-border-control bg-surface-elevated text-fg hover:border-fg-muted"
                          }`}
                        >
                          {isTamperedHere ? (
                            <>
                              <span aria-hidden="true">✕</span>
                              <span className="sr-only">Chain broken · </span>
                            </>
                          ) : isUntrustedAfterBreak ? (
                            <>
                              <span aria-hidden="true">!</span>
                              <span className="sr-only">Untrusted · </span>
                            </>
                          ) : null}
                          <span>{entry.seq !== null ? `#${entry.seq}` : "unreported"}</span>
                        </button>
                        <HashCode
                          value={entry.hash}
                          className="min-w-0 max-w-[160px] text-[11px] text-fg-muted"
                          aria-label={`Record hash ${entry.hash}`}
                        />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
          </>
        )}
      </div>

      {inspectorOpen && selectedEntry ? (
        <RecordEntryInspector
          inspectorRef={inspectorRef}
          entry={selectedEntry}
          chainState={chainState}
          missingPrevSeq={missingPrevSeq}
          onSelectPrevSeq={handleJumpToPrevSeq}
          onClose={closeInspector}
          onOpenDiffInReview={onOpenDiffInReview}
          fetchMerkleProofFn={fetchMerkleProofFn}
        />
      ) : null}
    </div>
  );
}
