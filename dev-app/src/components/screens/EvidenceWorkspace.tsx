import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { CodeBlock } from "@/components/ui/CodeBlock";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { SurfaceState } from "@/components/ui/StateKit";
import { TimelineView, type TimelineEvent } from "@/components/ui/TimelineView";
import { VerdictBadge } from "@/components/ui/VerdictBadge";
import {
  ApiRequestError,
  describeApiFailure,
  type ApiFailureDescription,
  exportAuditBundle,
  fetchAuditEntries,
  fetchAuditMerkleRoot,
  fetchEvidenceVerifierStatus,
  fetchWhoami,
  verifyAuditChain,
  verifyEvidenceBundle,
} from "@/lib/api";
import { isEvidenceBundleV0 } from "@/lib/apiDecoders";
import type {
  AuditMerkleRoot,
  ChainVerificationState,
  EvidenceBundleV0,
  EvidenceVerifierStatus,
  EvidenceVerifyVerdict,
  RecordLedgerEntry,
  WhoamiPrincipal,
} from "@/lib/types";

/* ==========================================================================
   P4 T3 — Evidence workspace (flagship vertical slice)
   --------------------------------------------------------------------------
   Two record types, always labeled, never visually merged:
     - `evidence bundle` (keelway-evidence/v0) — independently verifiable,
       signed, pinned-signer. Verdicts come ONLY from POST
       /v1/console/evidence/verify (server-side verify_bundle — the console
       never recomputes chains, merkle roots, or signatures).
     - `platform tape` (internal /v1/audit/* chain) — recorded runtime audit
       record. Structural integrity ≠ independently verifiable bundle.
   ========================================================================== */

export interface EvidenceWorkspaceProps {
  /** Deep-linked tape seq (?seq=) — selects the tape row when present. */
  selectedSeq?: number | null;
  onSelectSeq?: (seq: number | null) => void;
  /** Bump to re-verify in place (recovering state). */
  verifyRequestNonce?: number;
  /** Tape entries may carry a real `diff_path` — opens it in the Review surface. */
  onOpenDiffInReview?: (diffPath: string, seq: number) => void;
  /** Recovery link on restricted/error states — routes to the help surface. */
  onOpenHelp?: () => void;
}

interface BundleRecord {
  kind: "bundle";
  id: string;
  bundle: EvidenceBundleV0;
  /** null = verify surface unreachable — render UNVERIFIED, never a guess. */
  verdict: EvidenceVerifyVerdict | null;
  fileName: string;
}

interface TapeRecord {
  kind: "tape";
  id: string;
  entry: RecordLedgerEntry;
}

type EvidenceRecord = BundleRecord | TapeRecord;

/** The six verify_bundle ladder steps, in evaluation order. Fail-fast on the
 *  server means a failure at step N leaves steps N+1..6 "not evaluated". */
const LADDER_STEPS: ReadonlyArray<{ n: number; label: string; prefixes: string[] }> = [
  { n: 1, label: "schema", prefixes: ["schema_invalid", "schema_version_mismatch"] },
  { n: 2, label: "chain", prefixes: ["chain_integrity_fail"] },
  { n: 3, label: "merkle", prefixes: ["merkle_root_mismatch"] },
  { n: 4, label: "inclusion", prefixes: ["inclusion_proof_fail"] },
  { n: 5, label: "signature", prefixes: ["signature_invalid", "signature_error"] },
  { n: 6, label: "signer", prefixes: ["signer_key_mismatch"] },
];

type LadderRowState = "passed" | "failed" | "not-evaluated";

interface LadderRow {
  n: number;
  label: string;
  state: LadderRowState;
  finding?: string;
  /** Verdict vocabulary for the passing chip (signature/signer are distinct claims). */
  passVerdict: "integrity-verified" | "signature-valid" | "signer-trusted" | "policy-evidence";
}

function findingsToLadder(findings: string[]): { rows: LadderRow[]; orgRow: LadderRow | null } {
  const real = findings.filter((f) => f !== "verified");
  // Trust-gate findings happen before the ladder runs — dedicated rows per spec §3.5.
  const orgFinding = real.find((f) => f.startsWith("untrusted_org_id"));
  const infraFinding = real.find(
    (f) => f.startsWith("verifier_unavailable") || f.startsWith("signer_trust_unconfigured"),
  );
  if (orgFinding) {
    return {
      rows: LADDER_STEPS.map((s) => ({
        n: s.n, label: s.label, state: "not-evaluated",
        passVerdict: passVerdictFor(s.n),
      })),
      orgRow: { n: 7, label: "signer trust", state: "failed", finding: orgFinding, passVerdict: "signer-trusted" },
    };
  }
  if (infraFinding) {
    return {
      rows: LADDER_STEPS.map((s) => ({
        n: s.n, label: s.label, state: "not-evaluated",
        passVerdict: passVerdictFor(s.n),
      })),
      orgRow: { n: 7, label: "verify surface", state: "failed", finding: infraFinding, passVerdict: "integrity-verified" },
    };
  }
  const failedIdx = LADDER_STEPS.findIndex((s) =>
    real.some((f) => s.prefixes.some((p) => f.startsWith(p))),
  );
  if (real.length > 0 && failedIdx === -1) {
    // A failure finding we cannot map to a step — never show a green ladder.
    const unmapped = real.find((f) =>
      !LADDER_STEPS.some((s) => s.prefixes.some((p) => f.startsWith(p))),
    );
    return {
      rows: LADDER_STEPS.map((s) => ({
        n: s.n, label: s.label, state: "not-evaluated",
        passVerdict: passVerdictFor(s.n),
      })),
      orgRow: { n: 7, label: "verifier finding", state: "failed", finding: unmapped, passVerdict: "integrity-verified" },
    };
  }
  const rows = LADDER_STEPS.map((s, i) => {
    const finding = real.find((f) => s.prefixes.some((p) => f.startsWith(p)));
    const state: LadderRowState =
      failedIdx === -1 ? "passed" : i < failedIdx ? "passed" : i === failedIdx ? "failed" : "not-evaluated";
    return { n: s.n, label: s.label, state, finding, passVerdict: passVerdictFor(s.n) };
  });
  return { rows, orgRow: null };
}

function passVerdictFor(step: number): LadderRow["passVerdict"] {
  if (step === 5) return "signature-valid";
  if (step === 6) return "signer-trusted";
  return "integrity-verified";
}

function eventTimeLabel(ev: Record<string, unknown>): string | null {
  const raw = ev.ts ?? ev.timestamp ?? ev.time ?? ev.created_at;
  if (typeof raw !== "string") return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(11, 16);
}

function bundleEventToTimeline(ev: Record<string, unknown>, idx: number): TimelineEvent {
  const tag =
    (["type", "event", "kind", "action"] as const)
      .map((k) => ev[k])
      .find((v): v is string => typeof v === "string" && v.length > 0) ?? "event";
  const text =
    (["message", "detail", "text", "summary", "command", "path", "result"] as const)
      .map((k) => ev[k])
      .find((v): v is string => typeof v === "string" && v.length > 0) ??
    JSON.stringify(ev).slice(0, 140);
  return { id: `ev-${idx}`, timeLabel: eventTimeLabel(ev), tag, text };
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

function isForbidden(err: unknown): boolean {
  return err instanceof ApiRequestError && err.status === 403;
}

function describeFailure(err: unknown, fallback: string): ApiFailureDescription {
  if (err instanceof ApiRequestError) return describeApiFailure(err);
  return {
    sentence: err instanceof Error ? err.message : fallback,
    retryable: true,
    detail: "",
  };
}

const POLICY_COLUMNS: ReadonlyArray<DataTableColumn<{ field: string; value: string }>> = [
  { key: "field", header: "field", mono: true, width: "40%" },
  { key: "value", header: "value", mono: true },
];

export function EvidenceWorkspace({
  selectedSeq,
  onSelectSeq,
  verifyRequestNonce,
  onOpenDiffInReview,
  onOpenHelp,
}: EvidenceWorkspaceProps): React.JSX.Element {
  const [bundles, setBundles] = useState<BundleRecord[]>([]);
  const [tapeEntries, setTapeEntries] = useState<RecordLedgerEntry[]>([]);
  const [status, setStatus] = useState<EvidenceVerifierStatus | null>(null);
  const [statusUnreachable, setStatusUnreachable] = useState(false);
  const [tapeLoading, setTapeLoading] = useState(true);
  const [tapeError, setTapeError] = useState<ApiFailureDescription | null>(null);
  const [restricted, setRestricted] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [chainState, setChainState] = useState<ChainVerificationState | null>(null);
  const [tapeMerkle, setTapeMerkle] = useState<AuditMerkleRoot | null>(null);
  const [principal, setPrincipal] = useState<WhoamiPrincipal | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [recordActiveIndex, setRecordActiveIndex] = useState(0);
  const [inspectOpen, setInspectOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [copyNote, setCopyNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bundleSeqRef = useRef(0);

  const load = useCallback(async () => {
    setTapeLoading(true);
    setTapeError(null);
    setRestricted(null);
    setStatusUnreachable(false);
    try {
      const [statusRes, tapeRes, chainRes, merkleRes, whoamiRes] = await Promise.allSettled([
        fetchEvidenceVerifierStatus(),
        fetchAuditEntries(100),
        verifyAuditChain(),
        fetchAuditMerkleRoot(),
        fetchWhoami(),
      ]);
      if (statusRes.status === "fulfilled") {
        setStatus(statusRes.value);
      } else if (isForbidden(statusRes.reason)) {
        setRestricted("view_audit_logs");
      } else {
        setStatus(null);
        setStatusUnreachable(true);
      }
      if (tapeRes.status === "fulfilled") {
        setTapeEntries(tapeRes.value);
      } else if (isForbidden(tapeRes.reason)) {
        setRestricted("view_audit_logs");
      } else {
        setTapeError(describeFailure(tapeRes.reason, "Audit tape endpoint did not respond."));
      }
      if (chainRes.status === "fulfilled") {
        setChainState(chainRes.value);
      } else if (isForbidden(chainRes.reason)) {
        setRestricted("view_audit_logs");
      }
      if (merkleRes.status === "fulfilled") setTapeMerkle(merkleRes.value);
      if (whoamiRes.status === "fulfilled") setPrincipal(whoamiRes.value);
    } finally {
      setTapeLoading(false);
      setRecovering(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const lastNonceRef = useRef<number | undefined>(verifyRequestNonce);
  useEffect(() => {
    if (verifyRequestNonce === undefined || lastNonceRef.current === verifyRequestNonce) return;
    lastNonceRef.current = verifyRequestNonce;
    setRecovering(true);
    void load();
  }, [load, verifyRequestNonce]);

  const records = useMemo<EvidenceRecord[]>(() => {
    const bundleRows = bundles.map<EvidenceRecord>((b) => b);
    const tapeRows = tapeEntries.map<EvidenceRecord>((entry) => ({
      kind: "tape",
      id: entry.seq !== null ? `tape-${entry.seq}` : `tape-noseq-${entry.hash || tapeEntries.indexOf(entry)}`,
      entry,
    }));
    return [...bundleRows, ...tapeRows];
  }, [bundles, tapeEntries]);

  // Deep link: ?seq= selects the matching tape row.
  useEffect(() => {
    if (selectedSeq != null) setSelectedId(`tape-${selectedSeq}`);
  }, [selectedSeq]);

  // Keep the roving index on the selected row — a click or deep link must
  // move aria-activedescendant too, or Enter selects a different record.
  useEffect(() => {
    const idx = records.findIndex((r) => r.id === selectedId);
    if (idx >= 0) setRecordActiveIndex(idx);
  }, [records, selectedId]);

  const selectedRecord = useMemo(
    () => records.find((r) => r.id === selectedId) ?? null,
    [records, selectedId],
  );

  const handleSelectRecord = useCallback(
    (record: EvidenceRecord) => {
      setSelectedId(record.id);
      onSelectSeq?.(record.kind === "tape" ? record.entry.seq : null);
    },
    [onSelectSeq],
  );

  const handleImportFile = useCallback(async (file: File) => {
    setImportError(null);
    setImporting(true);
    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        setImportError(`${file.name}: not valid JSON — no record imported.`);
        return;
      }
      if (!isEvidenceBundleV0(parsed)) {
        setImportError(`${file.name}: not a keelway-evidence/v0 bundle — no record imported.`);
        return;
      }
      let verdict: EvidenceVerifyVerdict | null = null;
      try {
        verdict = await verifyEvidenceBundle(parsed);
      } catch (err) {
        if (isForbidden(err)) {
          setRestricted("view_audit_logs");
          return;
        }
        // Verify surface unreachable — record stays, verdict honestly absent.
        verdict = null;
      }
      bundleSeqRef.current += 1;
      const record: BundleRecord = {
        kind: "bundle",
        id: `bundle-${parsed.policy.bundle_id}-${bundleSeqRef.current}`,
        bundle: parsed,
        verdict,
        fileName: file.name,
      };
      setBundles((prev) => [...prev, record]);
      setSelectedId(record.id);
      if (verdict === null) setStatusUnreachable(true);
    } finally {
      setImporting(false);
    }
  }, []);

  // Fail-closed: a missing principal means whoami never resolved — export
  // stays off until the runtime proves the permission, not the other way.
  const canExport = principal !== null && principal.permissions.includes("export_datasets");

  const handleExport = useCallback(async () => {
    if (!selectedRecord) return;
    if (selectedRecord.kind === "bundle") {
      triggerSafeBrowserDownload(
        `keelway-evidence-${selectedRecord.bundle.policy.bundle_id || "bundle"}.json`,
        JSON.stringify(selectedRecord.bundle, null, 2),
      );
      return;
    }
    try {
      const bundle = await exportAuditBundle();
      triggerSafeBrowserDownload(
        `keelway-audit-bundle-${bundle.chainStatus}.json`,
        JSON.stringify(bundle, null, 2),
      );
    } catch (err) {
      setTapeError(describeFailure(err, "Audit bundle export failed."));
    }
  }, [selectedRecord]);

  const copyTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (copyTimerRef.current != null) window.clearTimeout(copyTimerRef.current);
  }, []);

  const handleCopyHash = useCallback(async (value: string, label: string) => {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        ok = true;
      }
    } catch {
      ok = false;
    }
    setCopyNote(ok ? `${label} copied` : `Copy failed — ${label} shown above`);
    if (copyTimerRef.current != null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopyNote(null), 2000);
  }, []);

  /* ---------------------------- restricted ------------------------------- */
  if (restricted) {
    return (
      <div className="flex h-full items-center justify-center bg-canvas">
        <SurfaceState
          kind="restricted"
          title="Evidence requires elevated audit access"
          body={`Your role lacks the '${restricted}' permission. Ask an admin or owner to grant it, or use an auditor token.`}
          action={
            onOpenHelp ? (
              <Button size="sm" variant="secondary" onClick={onOpenHelp}>
                Open Help center
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  /* ---------------------------- derived UI bits --------------------------- */
  const verifierDown = statusUnreachable || (status !== null && !status.verifierAvailable);
  const ladder =
    selectedRecord?.kind === "bundle" && selectedRecord.verdict !== null
      ? findingsToLadder(selectedRecord.verdict.findings)
      : null;

  const tapeIntegrityLabel =
    chainState === null
      ? "structural integrity — not checked"
      : chainState.status === "verified"
        ? "structural integrity verified — not independently signed"
        : chainState.status === "broken"
          ? `structural integrity broken${chainState.brokenAtSeq != null ? ` at seq ${chainState.brokenAtSeq}` : ""}`
          : "structural integrity — not checked";

  return (
    <div className="flex h-full min-h-[480px] w-full flex-col overflow-hidden bg-canvas text-ui text-fg">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-chrome px-4 py-2.5">
        <div className="min-w-0">
          <h1 className="text-base font-semibold text-fg">
            EVIDENCE · {records.length} {records.length === 1 ? "record" : "records"}
          </h1>
          <p className="text-xs text-fg-muted">
            Signed evidence bundles &amp; the platform audit tape — verdicts computed server-side only
          </p>
        </div>
        {principal ? (
          <span className="font-mono text-badge text-fg-muted">
            {principal.actor} · {principal.role}
          </span>
        ) : null}
      </header>

      {/* Honest capability banners — never a fabricated verdict. */}
      {statusUnreachable ? (
        <div role="alert" data-surface-state="disconnected" className="border-b border-border bg-danger-subtle px-4 py-2 text-xs text-fg">
          {recovering
            ? "Recovering — re-checking the verification surface…"
            : "Verification surface unreachable — bundles show unverified, tape still browsable."}
        </div>
      ) : status !== null && !status.verifierAvailable ? (
        <div role="alert" data-surface-state="disconnected" className="border-b border-border bg-danger-subtle px-4 py-2 text-xs text-fg">
          Verification surface unavailable — bundles show recorded, tape still browsable.
        </div>
      ) : status !== null && !status.trustConfigured ? (
        <div role="status" className="border-b border-border bg-warning-subtle px-4 py-2 text-xs text-fg">
          Signer trust store not configured (KEELWAY_EVIDENCE_KEYS_DIR) — bundles cannot reach a trusted verdict.
        </div>
      ) : null}

      {recovering && !statusUnreachable ? (
        <div role="status" data-surface-state="recovering" className="border-b border-border bg-running-subtle px-4 py-1.5 font-mono text-[11px] text-running">
          recovering — re-verifying in place
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        {/* ----------------------------- left rail ---------------------------- */}
        <aside aria-label="Evidence records" className="flex w-64 shrink-0 flex-col border-e border-border bg-chrome">
          <div className="flex-1 overflow-y-auto p-2">
            {tapeLoading ? (
              <div aria-busy="true" className="space-y-2 p-1" role="status">
                {Array.from({ length: 4 }, (_, i) => (
                  <span key={i} className="kw-skeleton block h-10 w-full" />
                ))}
              </div>
            ) : records.length === 0 ? (
              <EmptyState
                className="px-2 py-8"
                kicker="Records · 0"
                title="No evidence yet"
                body="Bundles appear after a governed run or import."
              />
            ) : (
              <ul
                className="space-y-1"
                role="listbox"
                aria-label="Evidence records"
                aria-activedescendant={
                  records.length > 0
                    ? `evidence-record-${records[Math.min(recordActiveIndex, records.length - 1)]!.id}`
                    : undefined
                }
                tabIndex={0}
                onKeyDown={(event) => {
                  if (records.length === 0) return;
                  const delta = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
                  if (delta !== 0) {
                    event.preventDefault();
                    setRecordActiveIndex((prev) => (prev + delta + records.length) % records.length);
                  } else if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    const record = records[Math.min(recordActiveIndex, records.length - 1)];
                    if (record) handleSelectRecord(record);
                  }
                }}
              >
                {records.map((record, recordIndex) => {
                  const selected = record.id === selectedId;
                  const isActive = recordIndex === Math.min(recordActiveIndex, records.length - 1);
                  return (
                    <li key={record.id}>
                      <button
                        type="button"
                        role="option"
                        id={`evidence-record-${record.id}`}
                        aria-selected={selected}
                        tabIndex={-1}
                        onClick={() => {
                          setRecordActiveIndex(recordIndex);
                          handleSelectRecord(record);
                        }}
                        className={`w-full rounded-xs border px-2.5 py-2 text-start transition-colors duration-fast ${
                          selected
                            ? "border-accent/50 bg-accent-subtle"
                            : "border-transparent hover:bg-surface-elevated"
                        } ${isActive ? "ring-1 ring-accent" : ""} ${statusUnreachable ? "opacity-70" : ""}`}
                      >
                        {record.kind === "bundle" ? (
                          <div className="min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-mono text-xs text-fg">
                                {record.bundle.policy.bundle_id || record.fileName}
                              </span>
                              <VerdictBadge
                                bare
                                verdict={
                                  record.verdict === null
                                    ? "unverified"
                                    : record.verdict.ok
                                      ? "integrity-verified"
                                      : "failed"
                                }
                                labelOverride={
                                  record.verdict === null
                                    ? "unverified"
                                    : record.verdict.ok
                                      ? "verified"
                                      : "failed"
                                }
                              />
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-2">
                              <span className="truncate text-[11px] text-fg-muted">
                                {record.bundle.source.kind}
                              </span>
                              <span className="shrink-0 rounded-xs border border-border-control/60 px-1 py-px font-mono text-badge text-fg-dim">
                                evidence bundle
                              </span>
                            </div>
                          </div>
                        ) : (
                          <div className="min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-mono text-xs text-fg">
                                {record.entry.seq !== null ? `#${record.entry.seq}` : "unreported"} · {record.entry.action}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center justify-between gap-2">
                              <span className="truncate text-[11px] text-fg-muted">
                                {record.entry.actorLabel}
                              </span>
                              <span className="shrink-0 rounded-xs border border-border-control/60 px-1 py-px font-mono text-badge text-fg-dim">
                                platform tape
                              </span>
                            </div>
                          </div>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="border-t border-border p-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              aria-label="Import evidence bundle file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportFile(file);
                e.target.value = "";
              }}
            />
            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              loading={importing}
              onClick={() => fileInputRef.current?.click()}
            >
              Import bundle
            </Button>
            {importError ? (
              <p role="alert" className="mt-2 text-[11px] text-danger">
                {importError}
              </p>
            ) : null}
          </div>
        </aside>

        {/* ------------------------------ center ----------------------------- */}
        <section aria-label="Record detail" className="min-w-0 flex-1 overflow-y-auto">
          {tapeError ? (
            <div className="p-4">
              <div role="alert" className="flex items-center justify-between gap-3 rounded-sm border border-danger/50 bg-danger-subtle px-3 py-2.5 text-xs text-fg">
                <span className="min-w-0 flex-1">
                  <span className="block">{tapeError.sentence}</span>
                  {tapeError.detail ? (
                    <span className="mt-0.5 block font-mono text-[11px] text-fg-dim">{tapeError.detail}</span>
                  ) : null}
                </span>
                {tapeError.retryable ? (
                  <Button size="sm" variant="secondary" onClick={() => void load()}>
                    Retry
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          {selectedRecord === null ? (
            <div className="flex h-full items-center justify-center">
              <SurfaceState
                kind={tapeLoading ? "loading" : "empty"}
                title={
                  tapeLoading
                    ? "Loading evidence…"
                    : records.length === 0
                      ? "No evidence yet"
                      : "Select a record"
                }
                body={
                  tapeLoading
                    ? "Reading the platform tape and verification surface."
                    : records.length === 0
                      ? "Bundles appear after a governed run or import."
                      : `${records.length} ${records.length === 1 ? "record" : "records"} on the ledger — pick one from the list to inspect.`
                }
                action={
                  !tapeLoading && records.length === 0 ? (
                    <Button size="sm" onClick={() => fileInputRef.current?.click()}>
                      Choose a bundle file
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : selectedRecord.kind === "bundle" ? (
            <BundleDetail record={selectedRecord} verifierDown={verifierDown} />
          ) : (
            <TapeDetail entry={selectedRecord.entry} integrityLabel={tapeIntegrityLabel} merkle={tapeMerkle} />
          )}
        </section>

        {/* ----------------------------- right rail --------------------------- */}
        <aside aria-label="Verdict ladder" className="flex w-72 shrink-0 flex-col border-s border-border bg-chrome">
          <div className="border-b border-border px-3 py-2">
            <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-fg-muted">
              Verdict ladder
            </h2>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            {selectedRecord === null ? (
              <p className="py-6 text-center text-[11px] text-fg-muted">Select a record.</p>
            ) : selectedRecord.kind === "bundle" ? (
              <ol className="space-y-1.5">
                {(ladder?.rows ?? LADDER_STEPS.map((s) => ({
                  n: s.n, label: s.label, state: "not-evaluated" as LadderRowState, passVerdict: passVerdictFor(s.n),
                }))).map((row) => (
                  <LadderRowView key={row.n} row={row} />
                ))}
                {ladder?.orgRow ? <LadderRowView row={ladder.orgRow} /> : null}
              </ol>
            ) : (
              <ol className="space-y-1.5">
                <li className="rounded-xs border border-border px-2.5 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-fg">integrity</span>
                    {chainState?.status === "verified" ? (
                      <VerdictBadge verdict="integrity-verified" labelOverride="structural integrity" bare />
                    ) : chainState?.status === "broken" ? (
                      <VerdictBadge verdict="failed" labelOverride="integrity broken" bare />
                    ) : (
                      <VerdictBadge verdict="unverified" labelOverride="not checked" bare />
                    )}
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-fg-dim">
                    internal chain + merkle — not independently signed
                  </p>
                </li>
                <li className="rounded-xs border border-dashed border-border-control px-2.5 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-fg-muted">signature</span>
                    <VerdictBadge verdict="missing" labelOverride="missing" bare />
                  </div>
                </li>
                <li className="rounded-xs border border-dashed border-border-control px-2.5 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-fg-muted">signer</span>
                    <VerdictBadge verdict="missing" labelOverride="missing" bare />
                  </div>
                </li>
              </ol>
            )}
          </div>

          <div className="space-y-2 border-t border-border p-3">
            <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-fg-muted">
              Actions
            </h2>
            {canExport ? (
              <Button
                size="sm"
                variant="primary"
                className="w-full"
                disabled={!selectedRecord}
                onClick={() => void handleExport()}
              >
                Export evidence
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              className="w-full"
              disabled={!selectedRecord}
              onClick={() => setInspectOpen(true)}
            >
              Inspect events
            </Button>
            {selectedRecord?.kind === "tape" &&
            selectedRecord.entry.diffPath &&
            onOpenDiffInReview ? (
              <Button
                size="sm"
                variant="secondary"
                className="w-full"
                onClick={() =>
                  onOpenDiffInReview(
                    selectedRecord.entry.diffPath!,
                    selectedRecord.entry.seq ?? -1,
                  )
                }
                disabled={selectedRecord.entry.seq === null}
              >
                Open diff in Review
              </Button>
            ) : null}
            {selectedRecord?.kind === "bundle" ? (
              <Button
                size="sm"
                variant="secondary"
                className="w-full"
                onClick={() => void handleCopyHash(selectedRecord.bundle.merkle_root, "Merkle root")}
              >
                Copy merkle root
              </Button>
            ) : selectedRecord?.kind === "tape" ? (
              <Button
                size="sm"
                variant="secondary"
                className="w-full"
                disabled={!selectedRecord.entry.hash}
                onClick={() => void handleCopyHash(selectedRecord.entry.hash, "Entry hash")}
              >
                Copy entry hash
              </Button>
            ) : null}
            <p role="status" aria-live="polite" className="min-h-4 font-mono text-[11px] text-ok">
              {copyNote ?? ""}
            </p>
          </div>
        </aside>
      </div>

      <Drawer
        open={inspectOpen}
        onOpenChange={setInspectOpen}
        title={
          selectedRecord?.kind === "bundle"
            ? `Events — ${selectedRecord.bundle.policy.bundle_id || "bundle"}`
            : "Tape entry"
        }
        description="Raw event payload — verbatim, not re-verified client-side."
      >
        {selectedRecord ? (
          <CodeBlock
            language="json"
            code={JSON.stringify(
              selectedRecord.kind === "bundle" ? selectedRecord.bundle.events : selectedRecord.entry,
              null,
              2,
            )}
          />
        ) : null}
      </Drawer>
    </div>
  );
}

function LadderRowView({ row }: { row: LadderRow }): React.JSX.Element {
  return (
    <li
      data-ladder-step={row.n}
      data-ladder-state={row.state}
      className={`rounded-xs border px-2.5 py-2 ${
        row.state === "not-evaluated" ? "border-dashed border-border-control" : "border-border"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-fg">
          <span className="text-fg-dim">{row.n}.</span> {row.label}
        </span>
        {row.state === "passed" ? (
          <VerdictBadge verdict={row.passVerdict} labelOverride="passed" bare />
        ) : row.state === "failed" ? (
          <VerdictBadge verdict="failed" labelOverride="failed" bare />
        ) : (
          <VerdictBadge verdict="missing" labelOverride="not evaluated" bare />
        )}
      </div>
      {row.finding ? (
        <p className="mt-1 break-all font-mono text-[11px] text-danger">{row.finding}</p>
      ) : null}
    </li>
  );
}

function MetaRow({ label, value }: { label: string; value: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5">
      <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-fg-dim">{label}</span>
      <span dir="ltr" className="min-w-0 max-w-[60%] overflow-x-auto whitespace-nowrap text-right font-mono text-[11px] text-fg unicode-bidi-isolate">
        {value}
      </span>
    </div>
  );
}

function SectionHeading({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <h3 className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-fg-muted">
      {children}
    </h3>
  );
}

function BundleDetail({
  record,
  verifierDown,
}: {
  record: BundleRecord;
  verifierDown: boolean;
}): React.JSX.Element {
  const { bundle, verdict } = record;
  const events = bundle.events.map(bundleEventToTimeline);
  const policyRows = [
    { field: "org_id", value: bundle.policy.org_id || "—" },
    { field: "version", value: String(bundle.policy.version ?? "—") },
    { field: "issued_at", value: bundle.policy.issued_at || "—" },
    { field: "allowed_tools", value: (bundle.policy.allowed_tools ?? []).join(", ") || "—" },
    { field: "allowed_repos", value: (bundle.policy.allowed_repos ?? []).join(", ") || "—" },
  ];
  const chainHead = bundle.chain_leaves[bundle.chain_leaves.length - 1] ?? "";

  const strip = verifierDown || verdict === null ? (
    <div data-verdict-strip="unverified" className="rounded-sm border border-warning/45 bg-warning-subtle px-3 py-2">
      <span className="font-mono text-xs font-medium text-warning">UNVERIFIED</span>
      <span className="ml-2 text-xs text-fg-muted">
        bundle present — verification surface unreachable, not a verdict guess
      </span>
    </div>
  ) : verdict.ok ? (
    <div data-verdict-strip="passed" className="rounded-sm border border-accent/45 bg-accent-subtle px-3 py-2">
      <span className="font-mono text-xs font-medium text-accent">PASSED</span>
      <span className="ml-2 text-xs text-fg-muted">
        full verification ladder — schema, chain, merkle, inclusion, signature, pinned signer
      </span>
    </div>
  ) : (
    <div data-verdict-strip="failed" className="rounded-sm border border-danger/50 bg-danger-subtle px-3 py-2">
      <span className="font-mono text-xs font-medium text-danger">FAILED</span>
      <span className="ml-2 break-all font-mono text-[11px] text-fg-muted">
        {verdict.findings[0] ?? "verification failed"}
      </span>
    </div>
  );

  return (
    <div className="space-y-5 p-4">
      <div>
        <h2 className="text-sm font-semibold text-fg">
          Evidence bundle · {bundle.policy.bundle_id || "unlabeled"}
        </h2>
        <p className="mt-0.5 font-mono text-[11px] text-fg-muted">{bundle.schema_version}</p>
      </div>

      {strip}

      <section aria-label="Meta">
        <SectionHeading>Meta</SectionHeading>
        <div className="mt-1.5 divide-y divide-border">
          <MetaRow label="bundle_id" value={bundle.policy.bundle_id || "—"} />
          <MetaRow
            label="source"
            value={`${bundle.source.kind}${
              typeof bundle.source.detail?.agent === "string" ? ` · ${bundle.source.detail.agent}` : ""
            }`}
          />
          <MetaRow label="org" value={bundle.policy.org_id || "—"} />
          <MetaRow label="created" value={bundle.created_at || "—"} />
          <MetaRow label="events" value={bundle.event_count} />
        </div>
      </section>

      <section aria-label="Events">
        <SectionHeading>Events</SectionHeading>
        <TimelineView className="mt-1.5" events={events} />
      </section>

      <section aria-label="Policy">
        <SectionHeading>Policy</SectionHeading>
        <DataTable
          className="mt-1.5"
          columns={POLICY_COLUMNS}
          rows={policyRows}
          rowKey="field"
          dense
          ariaLabel="Bundle policy"
        />
      </section>

      <section aria-label="Hashes">
        <SectionHeading>Hashes</SectionHeading>
        <div className="mt-1.5 divide-y divide-border">
          <MetaRow label="chain head" value={chainHead} />
          <MetaRow label="merkle root" value={bundle.merkle_root} />
        </div>
      </section>
    </div>
  );
}

function TapeDetail({
  entry,
  integrityLabel,
  merkle,
}: {
  entry: RecordLedgerEntry;
  integrityLabel: string;
  merkle: AuditMerkleRoot | null;
}): React.JSX.Element {
  return (
    <div className="space-y-5 p-4">
      <div>
        <h2 className="text-sm font-semibold text-fg">Platform tape · seq {entry.seq ?? "unreported"}</h2>
        <p className="mt-0.5 font-mono text-[11px] text-fg-muted">internal audit chain record</p>
      </div>

      <div data-verdict-strip="recorded" className="rounded-sm border border-border-strong bg-surface px-3 py-2">
        <span className="font-mono text-xs font-medium text-fg-muted">RECORDED</span>
        <span className="ml-2 text-xs text-fg-muted">
          platform tape · {integrityLabel}
        </span>
      </div>

      <section aria-label="Meta">
        <SectionHeading>Meta</SectionHeading>
        <div className="mt-1.5 divide-y divide-border">
          <MetaRow label="seq" value={entry.seq ?? "unreported"} />
          <MetaRow label="event" value={entry.action} />
          <MetaRow label="actor" value={`${entry.actorLabel} · ${entry.actorKind}`} />
          <MetaRow label="target" value={entry.target} />
          <MetaRow label="outcome" value={entry.outcome} />
          <MetaRow label="created" value={entry.isoTimestamp || entry.timestampEt} />
        </div>
      </section>

      <section aria-label="Hashes">
        <SectionHeading>Hashes</SectionHeading>
        <div className="mt-1.5 divide-y divide-border">
          <MetaRow label="entry hash" value={entry.hash || "—"} />
          <MetaRow label="prev hash" value={entry.prevHash || "—"} />
          {merkle ? <MetaRow label="tape merkle" value={merkle.merkleRoot} /> : null}
        </div>
      </section>
    </div>
  );
}
