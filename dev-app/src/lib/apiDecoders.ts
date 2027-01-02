import type {
  AgentManifestItem, AgentRegistryRecord, ApprovalRuleItem, ApprovalRulesListResponse, AuditMerkleProof, ChainVerificationState, CodeSymbolItem, DataResidencyZone,
  DoctorCheckItem, EgressTelemetryState, FileDiffHunk, GitCommitProposal, GitCommitResult,
  GovernancePersistenceInfo, GovernanceSpendSnapshot, ManifestInspectResult, MintedScopedApiKeyResult, OpenCoreWeightItem,
  P10DiffLine, RecordLedgerEntry, RoutingExplainRequest, RoutingExplainResult, ScopedApiKeyItem,
  TenantGovernancePolicy, WorkspaceFileNode,
  BackendTierSpec,
  SettlementSummary,
  AuditMerkleRoot,
  EvidenceBundleV0,
  EvidenceVerifierStatus,
  EvidenceVerifyVerdict,
  WhoamiPrincipal,
} from "./types";
import { inferLanguageFromPath } from "./apiFallbacks";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function hasWireFields(raw: Record<string, unknown>, fields: readonly string[]): boolean {
  return fields.every((k) => raw[k] !== undefined);
}

export function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function normalizeDoctorStatus(rawStatus: unknown): DoctorCheckItem["status"] {
  const upper = asString(rawStatus, "").toUpperCase();
  if (upper === "OK" || upper === "PASS" || upper === "HEALTHY") return "ok";
  if (upper === "WARN" || upper === "WARNING" || upper === "DEGRADED") return "warning";
  return "failed";
}

export function decodeDoctorChecks(raw: unknown): DoctorCheckItem[] | null {
  const items = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.checks)
      ? raw.checks
      : isRecord(raw) && Array.isArray(raw.sections)
        ? raw.sections
        : null;
  if (!items) return null;

  return items.filter(isRecord).map((item, idx): DoctorCheckItem => {
    const wireLabel = asString(item.label) || asString(item.name);
    const label = wireLabel || "unreported";
    const id =
      asString(item.id) ||
      (wireLabel
        ? wireLabel
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
        : `unreported-${idx + 1}`);
    let detail = asString(item.detail);
    if (!detail && isRecord(item.details)) {
      detail = Object.entries(item.details)
        .slice(0, 3)
        .map(([k, v]) => `${k}=${String(v)}`)
        .join(" · ");
    }
    return {
      id: id || `unreported-${idx}`,
      label,
      status:
        item.status === "ok" || item.status === "warning" || item.status === "failed"
          ? item.status
          : normalizeDoctorStatus(item.status),
      detail: detail || "no detail reported",
      remediation: typeof item.remediation === "string" ? item.remediation : undefined,
    };
  });
}

function decodeFileNode(raw: unknown): WorkspaceFileNode | null {
  if (!isRecord(raw)) return null;
  const path = asString(raw.path);
  const name = asString(raw.name) || path.split("/").pop() || "";
  if (!name && !path) return null;
  const rawType = asString(raw.type, Array.isArray(raw.children) ? "directory" : "file");
  const type: WorkspaceFileNode["type"] =
    rawType === "directory" || rawType === "dir" ? "directory" : "file";
  const rawGit = asString(raw.gitStatus || raw.git_status);
  const gitStatus =
    rawGit === "M" || rawGit === "A" || rawGit === "D" || rawGit === "U" ? rawGit : undefined;
  const children = Array.isArray(raw.children)
    ? raw.children.map(decodeFileNode).filter((n): n is WorkspaceFileNode => n !== null)
    : undefined;

  return {
    path: path || name,
    name,
    type,
    language:
      typeof raw.language === "string"
        ? raw.language
        : type === "file"
          ? inferLanguageFromPath(path || name)
          : undefined,
    gitStatus,
    dirty: typeof raw.dirty === "boolean" ? raw.dirty : undefined,
    saveError: typeof raw.saveError === "string" ? raw.saveError : undefined,
    aiRecordSeq:
      typeof raw.aiRecordSeq === "number"
        ? raw.aiRecordSeq
        : typeof raw.ai_record_seq === "number"
          ? raw.ai_record_seq
          : undefined,
    children,
  };
}

export function decodeFilesTree(raw: unknown): WorkspaceFileNode[] | null {
  if (Array.isArray(raw)) {
    return raw.map(decodeFileNode).filter((n): n is WorkspaceFileNode => n !== null);
  }
  if (isRecord(raw)) {
    const source = Array.isArray(raw.children)
      ? raw.children
      : Array.isArray(raw.tree)
        ? raw.tree
        : null;
    if (source) {
      return source.map(decodeFileNode).filter((n): n is WorkspaceFileNode => n !== null);
    }
    if (isRecord(raw.tree)) {
      const rootNode = decodeFileNode(raw.tree);
      if (rootNode) {
        return rootNode.type === "directory" && rootNode.children ? rootNode.children : [rootNode];
      }
    }
  }
  return null;
}

function decodeDiffHunk(raw: unknown): FileDiffHunk | null {
  if (!isRecord(raw) || typeof raw.path !== "string") return null;
  const rawLines = Array.isArray(raw.lines) ? raw.lines : [];
  const lines: P10DiffLine[] = rawLines.filter(isRecord).map((line) => {
    const rawType = asString(line.type);
    const type: P10DiffLine["type"] =
      rawType === "add" || rawType === "del" || rawType === "hunk" || rawType === "context" ? rawType : "unreported";
    return {
      type,
      oldLine:
        typeof line.oldLine === "number"
          ? line.oldLine
          : typeof line.old === "number"
            ? line.old
            : undefined,
      newLine:
        typeof line.newLine === "number"
          ? line.newLine
          : typeof line.new === "number"
            ? line.new
            : undefined,
      content: typeof line.content === "string" ? line.content : asString(line.text),
    };
  });

  return {
    path: raw.path,
    oldStart: (() => { const v = raw.oldStart ?? raw.old_start; return typeof v === "number" && Number.isFinite(v) ? v : null; })(),
    newStart: (() => { const v = raw.newStart ?? raw.new_start; return typeof v === "number" && Number.isFinite(v) ? v : null; })(),
    additions: typeof raw.additions === "number" && Number.isFinite(raw.additions) ? raw.additions : null,
    deletions: typeof raw.deletions === "number" && Number.isFinite(raw.deletions) ? raw.deletions : null,
    aiRecordSeq:
      typeof raw.aiRecordSeq === "number"
        ? raw.aiRecordSeq
        : typeof raw.ai_record_seq === "number"
          ? raw.ai_record_seq
          : undefined,
    lines,
  };
}

export function decodeStudioDiff(raw: unknown): FileDiffHunk[] | null {
  const source = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.files)
      ? raw.files
      : null;
  return source ? source.map(decodeDiffHunk).filter((h): h is FileDiffHunk => h !== null) : null;
}

export function decodeSymbols(raw: unknown): CodeSymbolItem[] | null {
  const list = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.results)
      ? raw.results
      : isRecord(raw) && Array.isArray(raw.symbols)
        ? raw.symbols
        : null;
  if (!list) return null;

  const validKinds = new Set(["function", "class", "interface", "variable", "method", "type"]);
  return list
    .filter(isRecord)
    .map((item): CodeSymbolItem | null => {
      const name = asString(item.name || item.symbol);
      const path = asString(item.path || item.file_path || item.file);
      if (!name || !path) return null;
      const rawKind = asString(item.kind).toLowerCase();
      return {
        name,
        kind: (validKinds.has(rawKind) ? rawKind : "unreported") as CodeSymbolItem["kind"],
        path,
        line: typeof (item.line ?? item.start_line) === "number" ? Number(item.line ?? item.start_line) : null,
        signature: typeof item.signature === "string" ? item.signature : undefined,
      };
    })
    .filter((s): s is CodeSymbolItem => s !== null);
}

export function decodeGitProposal(raw: unknown): GitCommitProposal | null {
  if (!isRecord(raw)) return null;
  const files = Array.isArray(raw.files)
    ? raw.files
        .filter(isRecord)
        .map((f) => ({ path: asString(f.path), status: asString(f.status) || "unreported" }))
        .filter((f) => f.path.length > 0)
    : [];
  const proposedMessage = asString(raw.proposedMessage || raw.proposed_message || raw.message);
  return {
    clean: typeof raw.clean === "boolean" ? raw.clean : null,
    branch: asString(raw.branch, "unreported"),
    filesCount: asNumber(raw.filesCount ?? raw.files_count, files.length),
    files,
    proposedTitle:
      asString(raw.proposedTitle || raw.proposed_title) || proposedMessage.split("\n")[0] || "",
    proposedMessage,
    patchHash: asString(raw.patchHash || raw.patch_hash),
    diffPreview:
      typeof raw.diffPreview === "string"
        ? raw.diffPreview
        : typeof raw.diff_preview === "string"
          ? raw.diff_preview
          : undefined,
  };
}

export function decodeGitCommitResult(raw: unknown, fallbackMsg: string): GitCommitResult | null {
  if (!isRecord(raw)) return null;
  const commitSha = asString(raw.commitSha || raw.commit_sha);
  if (!commitSha) return null;
  return {
    ok: typeof raw.ok === "boolean" ? raw.ok : raw.status === "committed",
    commitSha,
    branch: asString(raw.branch, "unreported"),
    message: asString(raw.message, fallbackMsg),
    author: asString(raw.author, "unreported"),
    clean: typeof raw.clean === "boolean" ? raw.clean : null,
  };
}

export function decodeManifestItem(raw: unknown): AgentManifestItem | null {
  if (!isRecord(raw)) return null;
  const name = asString(raw.name);
  const version = asString(raw.version, "unreported");
  const id = asString(raw.id) || (name ? `${name}@${version}` : "");
  if (!id) return null;

  const gov = isRecord(raw.governance_summary) ? raw.governance_summary : {};
  const rawTools = Array.isArray(raw.tools)
    ? raw.tools
    : Array.isArray(gov.tools)
      ? gov.tools
      : [];
  const networkAllowed =
    typeof raw.networkAllowed === "boolean"
      ? raw.networkAllowed
      : typeof raw.network_allowed === "boolean"
        ? raw.network_allowed
        : typeof gov.network === "string"
          ? gov.network !== "none"
          : Boolean(gov.network);
  const rawSig = asString(raw.signatureStatus || raw.signature_status);
  const signatureStatus: AgentManifestItem["signatureStatus"] =
    rawSig === "verified" || rawSig === "valid"
      ? "verified"
      : rawSig.startsWith("invalid")
        ? "invalid"
        : rawSig === "unsigned"
          ? "unsigned"
          : "unreported";
  const rawTier = raw.maxTier ?? raw.max_tier ?? gov.max_tier;
  const tierNum = typeof rawTier === "number" && Number.isFinite(rawTier) ? rawTier : null;
  const rawWarnings = Array.isArray(raw.securityWarnings)
    ? raw.securityWarnings
    : Array.isArray(raw.security_warnings)
      ? raw.security_warnings
      : undefined;

  return {
    id,
    name: name || id,
    version,
    schemaVersion: raw.schemaVersion === "keelway.agent/v1" || raw.schema_version === "keelway.agent/v1" ? "keelway.agent/v1" : null,
    description: asString(raw.description),
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : null,
    tools: rawTools.filter((t): t is string => typeof t === "string"),
    networkAllowed,
    maxTier: tierNum === null ? null : tierNum <= 1 ? 1 : tierNum >= 3 ? 3 : 2,
    signatureStatus,
    securityWarnings: rawWarnings
      ? rawWarnings.filter((w): w is string => typeof w === "string")
      : undefined,
    rawJson:
      typeof raw.rawJson === "string"
        ? raw.rawJson
        : typeof raw.canonical_json === "string"
          ? raw.canonical_json
          : undefined,
  };
}

export function decodeManifestList(raw: unknown): AgentManifestItem[] | null {
  const list = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.manifests)
      ? raw.manifests
      : null;
  return list ? list.map(decodeManifestItem).filter((m): m is AgentManifestItem => m !== null) : null;
}

export function decodeAgentRegistry(raw: unknown): AgentRegistryRecord[] | null {
  const list = isRecord(raw) && Array.isArray(raw.manifests) ? raw.manifests : null;
  if (!list) return null;
  const out: AgentRegistryRecord[] = [];
  for (const item of list) {
    if (!isRecord(item)) continue;
    const name = asString(item.name);
    if (!name) continue;
    const version = asString(item.version, "unreported");
    out.push({
      id: asString(item.id) || "unreported",
      name,
      version,
      owner: asString(item.owner, "unknown"),
      enabled: item.enabled !== false,
      digest: asString(item.digest, ""),
    });
  }
  return out;
}

export function decodeRegistryToggle(raw: unknown): { id: string; enabled: boolean } | null {
  if (!isRecord(raw) || typeof raw.enabled !== "boolean") return null;
  const id = asString(raw.id);
  return id ? { id, enabled: raw.enabled } : null;
}

export function decodeManifestInspectResult(
  raw: unknown,
  parsedManifest: Record<string, unknown>,
): ManifestInspectResult | null {
  if (!isRecord(raw) || typeof raw.valid !== "boolean") return null;
  const gov = isRecord(raw.governance_summary) ? raw.governance_summary : {};
  const errors = Array.isArray(raw.errors)
    ? raw.errors.filter((e): e is string => typeof e === "string")
    : [];
  const warningsSource = Array.isArray(raw.warnings)
    ? raw.warnings
    : Array.isArray(raw.security_warnings)
      ? raw.security_warnings
      : [];
  const capsSource = Array.isArray(raw.capabilities)
    ? raw.capabilities
    : Array.isArray(gov.tools)
      ? gov.tools
      : Array.isArray(parsedManifest.tools)
        ? parsedManifest.tools
        : [];
  const capabilities = capsSource.filter((c): c is string => typeof c === "string");
  const netAllowed =
    typeof gov.network === "string" ? gov.network !== "none" : Boolean(gov.network);
  const rawRisk = asString(raw.riskLevel || gov.risk_level);
  const clientRiskHint: ManifestInspectResult["clientRiskHint"] =
    rawRisk === "low" || rawRisk === "medium" || rawRisk === "high"
      ? rawRisk
      : !raw.valid || netAllowed
        ? "high"
        : capabilities.length > 3
          ? "medium"
          : "low";

  return {
    valid: raw.valid,
    schemaVersion: asString(
      raw.schemaVersion || raw.schema_version || parsedManifest.schemaVersion,
      "keelway.agent/v1",
    ),
    name: typeof raw.name === "string" ? raw.name : asString(parsedManifest.name) || undefined,
    version:
      typeof raw.version === "string" ? raw.version : asString(parsedManifest.version) || undefined,
    clientRiskHint,
    requiresHumanP10: typeof raw.requiresHumanP10 === "boolean" ? raw.requiresHumanP10 : true,
    errors,
    warnings: warningsSource.filter((w): w is string => typeof w === "string"),
    capabilities,
  };
}

export function decodeAuditEntry(raw: unknown, _idx: number): RecordLedgerEntry | null {
  if (!isRecord(raw)) return null;
  const seq = typeof raw.seq === "number" ? raw.seq : null;
  const isoTimestamp = asString(raw.isoTimestamp || raw.timestamp, "unreported");
  const rawRole = asString(raw.actorKind || raw.role).toLowerCase();
  const actorKind: RecordLedgerEntry["actorKind"] =
    rawRole === "human" || rawRole === "engineer" || rawRole === "admin"
      ? "human"
      : rawRole === "policy"
        ? "policy"
        : rawRole === "system"
          ? "system"
          : rawRole === "agent"
            ? "agent"
            : "unreported";

  const allowedBool = typeof raw.allowed === "boolean" ? raw.allowed : null;
  const rawOutcome = asString(raw.outcome, allowedBool === null ? "unreported" : allowedBool ? "allowed" : "denied");
  const validOutcomes = new Set(["passed", "ready", "allowed", "denied", "blocked", "failed", "unreported"]);

  return {
    seq,
    timestampEt: asString(raw.timestampEt) || (isoTimestamp === "unreported" ? "unreported" : `${isoTimestamp} UTC`),
    isoTimestamp,
    actorKind,
    actorLabel: asString(raw.actorLabel || raw.actor, "unreported"),
    action: asString(raw.action, "unreported"),
    target: asString(raw.target || raw.resource, "-"),
    // Provenance is pass-through only — rows that lack it render "not
    // recorded" rather than fabricated model/approval claims.
    modelId: asString(raw.modelId || raw.model_id) || undefined,
    modelVersion: asString(raw.modelVersion || raw.model_version) || undefined,
    promptVersion: asString(raw.promptVersion || raw.prompt_version) || undefined,
    systemPromptHash: asString(raw.systemPromptHash || raw.system_prompt_hash) || undefined,
    approvalLabel: asString(raw.approvalLabel || raw.approval_label) || undefined,
    approvedByHuman: typeof raw.approvedByHuman === "boolean" ? raw.approvedByHuman : undefined,
    outcome: (
      validOutcomes.has(rawOutcome)
        ? rawOutcome
        : allowedBool === null
          ? "unreported"
          : allowedBool
            ? "allowed"
            : "denied"
    ) as RecordLedgerEntry["outcome"],
    hash: asString(raw.hash || raw.entry_hash, ""),
    prevHash: asString(raw.prevHash || raw.prev_hash, ""),
    prevSeq:
      typeof raw.prevSeq === "number"
        ? raw.prevSeq
        : typeof raw.prev_seq === "number"
          ? raw.prev_seq
          : null,
    merkleRoot: asString(raw.merkleRoot || raw.merkle_root) || undefined,
    diffPath: asString(raw.diffPath || raw.diff_path) || undefined,
    fourDRoute:
      isRecord(raw.fourDRoute) &&
      hasWireFields(raw.fourDRoute, ["privacy", "latencyTier", "costCapUsd", "taskComplexity", "selectedProvider", "selectedModel", "dataBoundary", "reason"])
        ? (raw.fourDRoute as unknown as RecordLedgerEntry["fourDRoute"])
        : undefined,
  };
}

export function decodeChainVerification(raw: unknown): ChainVerificationState | null {
  if (!isRecord(raw)) return null;
  const status: ChainVerificationState["status"] | null =
    raw.status === "verified" || raw.status === "broken" || raw.status === "checking" || raw.status === "unverified"
      ? raw.status
      : raw.valid === false || raw.chain_valid === false
        ? "broken"
        : raw.valid === true || raw.chain_valid === true
          ? "verified"
          : null;
  if (status === null) return null;
  const rawBroken = raw.brokenAtSeq ?? raw.broken_at_seq ?? raw.broken_at;
  return {
    status,
    totalEntries: (() => { const v = raw.totalEntries ?? raw.total_entries ?? raw.entries ?? raw.count; return typeof v === "number" && Number.isFinite(v) ? v : null; })(),
    brokenAtSeq: typeof rawBroken === "number" ? rawBroken : undefined,
    expectedPrevHash: asString(raw.expectedPrevHash || raw.expected_prev_hash) || undefined,
    actualPrevHash: asString(raw.actualPrevHash || raw.actual_prev_hash) || undefined,
    merkleRoot: asString(raw.merkleRoot || raw.merkle_root || raw.head || raw.head_hash) || undefined,
    verifiedAt: asString(raw.verifiedAt || raw.verified_at, "unreported"),
  };
}

export function decodeMerkleProof(raw: unknown, fallbackSeq: number): AuditMerkleProof | null {
  if (!isRecord(raw)) return null;
  const rawSiblings = Array.isArray(raw.siblings) ? raw.siblings : Array.isArray(raw.proof) ? raw.proof : [];
  return {
    seq: asNumber(raw.seq, fallbackSeq),
    leafHash: asString(raw.leafHash || raw.leaf_hash || raw.entry_hash),
    merkleRoot: asString(raw.merkleRoot || raw.merkle_root),
    siblings: rawSiblings.filter(isRecord).map((s) => {
      const pos = s.position ?? s.direction;
      return pos === "left" || pos === "right" ? { position: pos as "left" | "right", hash: asString(s.hash) } : null;
    }).filter((s): s is { position: "left" | "right"; hash: string } => s !== null),
    verified: typeof raw.verified === "boolean" ? raw.verified : null,
  };
}

function isEgressBarMode(v: unknown): v is EgressTelemetryState["mode"] {
  return v === "unmeasured" || v === "measured_offline" || v === "air_gapped_verified" || v === "air_gapped_unverified" || v === "unknown_probe_failed" || v === "connected_warning";
}

export function decodeAirGapAudit(raw: unknown): EgressTelemetryState | null {
  if (!isRecord(raw)) return null;
  const sc7Compliant =
    typeof raw.overall_compliant === "boolean"
      ? raw.overall_compliant
      : typeof raw.overallCompliant === "boolean"
        ? raw.overallCompliant
        : typeof raw.sc7Compliant === "boolean"
          ? raw.sc7Compliant
          : undefined;
  const checksList = Array.isArray(raw.sc7Checks) ? raw.sc7Checks : Array.isArray(raw.checks) ? raw.checks : null;
  const sc7Checks = checksList
    ? checksList.filter(isRecord).map((c, i) => ({
        id: asString(c.id || c.check_id, `unreported-${i + 1}`),
        label: asString(c.label || c.title || c.name, "unreported"),
        passed: typeof (c.passed ?? c.compliant ?? c.ok) === "boolean" ? Boolean(c.passed ?? c.compliant ?? c.ok) : null,
        detail: asString(c.detail || c.details) || undefined,
      }))
    : isRecord(raw.checks)
      ? Object.entries(raw.checks).map(([k, v]) => ({
          id: k,
          label: isRecord(v) ? asString(v.label || v.title || v.name, k) : k,
          passed: typeof v === "boolean" ? v : isRecord(v) ? (typeof (v.passed ?? v.compliant ?? v.ok) === "boolean" ? Boolean(v.passed ?? v.compliant ?? v.ok) : null) : null,
          detail: isRecord(v) ? asString(v.detail || v.details) || undefined : undefined,
        }))
      : undefined;
  const endpoints = Array.isArray(raw.endpoints)
    ? raw.endpoints.filter(isRecord).map((e) => {
        const epBytes = e.bytesSent ?? e.bytes_sent ?? e.egressBytes ?? e.egress_bytes;
        return {
          host: asString(e.host || e.url, "unknown"),
          purpose: asString(e.purpose, "egress"),
          calls: typeof e.calls === "number" && Number.isFinite(e.calls) ? e.calls : null,
          bytesSent: typeof epBytes === "number" && Number.isFinite(epBytes) ? epBytes : null,
          ...(typeof e.modelId === "string" ? { modelId: e.modelId } : {}),
        };
      })
    : [];
  const rawBytes = raw.bytes_sent ?? raw.bytesSent ?? raw.egress_bytes ?? raw.egressBytes;
  const bytesSent = typeof rawBytes === "number" && Number.isFinite(rawBytes) ? rawBytes : null;
  const rawCloudCalls = raw.cloud_calls_count ?? raw.cloudCallsCount;
  const cloudCallsCount = typeof rawCloudCalls === "number" && Number.isFinite(rawCloudCalls) ? rawCloudCalls : null;
  const airGapLocked = Boolean(raw.air_gap_enabled ?? raw.airGapLocked ?? raw.air_gapped ?? false);
  const mode: EgressTelemetryState["mode"] = isEgressBarMode(raw.mode)
    ? raw.mode
    : raw.mode === "air_gap_locked" || airGapLocked
      ? "air_gapped_unverified"
      : (cloudCallsCount ?? 0) > 0 || raw.offline === false
        ? "connected_warning"
        : bytesSent !== null
          ? "measured_offline"
          : "unmeasured";
  return {
    mode,
    cloudCallsCount,
    bytesSent,
    airGapLocked,
    endpoints,
    lastCheckedAt: asString(raw.timestamp_utc || raw.lastCheckedAt) || undefined,
    sc7Compliant,
    sc7Checks,
  };
}

export function decodeOpenCoreWeights(raw: unknown): OpenCoreWeightItem[] | null {
  if (!Array.isArray(raw)) return null;
  return raw
    .filter(isRecord)
    .map((w): OpenCoreWeightItem | null => {
      const id = asString(w.id || w.model_id);
      if (!id) return null;
      const status: OpenCoreWeightItem["status"] =
        w.status === "loaded" || w.status === "cached" || w.status === "available"
          ? w.status
          : w.is_cached === true
            ? "cached"
            : "unreported";
      return {
        id,
        name: asString(w.name, id),
        version: asString(w.version, "unreported"),
        quantization: asString(w.quantization || w.default_quantization, "unreported"),
        sizeGb: typeof (w.sizeGb ?? w.size_gb) === "number" ? Number(w.sizeGb ?? w.size_gb) : null,
        vramGb: typeof (w.vramGb ?? w.vram_gb ?? w.min_ram_gb) === "number" ? Number(w.vramGb ?? w.vram_gb ?? w.min_ram_gb) : null,
        status,
        sha256: asString(w.sha256, "unreported"),
        license: asString(w.license, "unreported"),
        localLoopback: w.localLoopback === true || w.local_loopback === true,
        simulated: w.simulated === true,
        runtimeAlias: w.runtime_alias === true || w.runtimeAlias === true,
      };
    })
    .filter((item): item is OpenCoreWeightItem => item !== null)
    // A weight manifest can list the same model id twice (alias + canonical
    // entry) — first occurrence wins so counts and selects stay honest.
    .filter((item, i, arr) => arr.findIndex((x) => x.id === item.id) === i);
}

export function decodeRoutingExplanation(
  raw: unknown,
  req: RoutingExplainRequest,
): RoutingExplainResult | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.allowed === "boolean" &&
    typeof raw.decision === "string" &&
    Array.isArray(raw.evaluatedCandidates)
  ) {
    const decision = asString(raw.decision);
    const dataBoundary = asString(raw.dataBoundary);
    const privacyClassification = asString(raw.privacyClassification);
    return {
      allowed: raw.allowed,
      decision:
        decision === "routed_local" || decision === "routed_cloud" || decision === "blocked_fail_closed"
          ? decision
          : "unreported",
      selectedModel: asString(raw.selectedModel, "unreported"),
      provider: asString(raw.provider, "unreported"),
      license: asString(raw.license) || undefined,
      hosting: asString(raw.hosting) || undefined,
      dataBoundary:
        dataBoundary === "local_loopback" || dataBoundary === "sovereign_vpc" || dataBoundary === "external_vendor_api"
          ? dataBoundary
          : "unreported",
      privacyClassification:
        privacyClassification === "private" || privacyClassification === "standard" || privacyClassification === "internal" || privacyClassification === "public"
          ? privacyClassification
          : "unreported",
      estimatedCostUsd: typeof raw.estimatedCostUsd === "number" ? raw.estimatedCostUsd : null,
      estimatedLatencyMs: typeof raw.estimatedLatencyMs === "number" ? raw.estimatedLatencyMs : null,
      rationale: asString(raw.rationale, "unreported"),
      evaluatedCandidates: raw.evaluatedCandidates
        .map((c): RoutingExplainResult["evaluatedCandidates"][number] | null => {
          if (!isRecord(c)) return null;
          return {
            model: asString(c.model, "unreported"),
            boundary: asString(c.boundary, "unreported"),
            passed: c.passed === true ? true : c.passed === false ? false : null,
            reason: asString(c.reason, "unreported"),
          };
        })
        .filter((c): c is RoutingExplainResult["evaluatedCandidates"][number] => c !== null),
    };
  }

  if ("privacy_compliant" in raw || "governance_provenance" in raw || "decision_id" in raw) {
    const prov = isRecord(raw.governance_provenance) ? raw.governance_provenance : {};
    const rawBoundary = asString(prov.data_boundary, "");
    const dataBoundary: RoutingExplainResult["dataBoundary"] =
      rawBoundary === "external_vendor_api"
        ? "external_vendor_api"
        : rawBoundary === "vpc_network_boundary" || rawBoundary === "sovereign_vpc"
          ? "sovereign_vpc"
          : rawBoundary === "zero_external_egress" || rawBoundary === "local_loopback"
            ? "local_loopback"
            : "unreported";

    const selectedProvider =
      typeof raw.selected_provider === "string" ? raw.selected_provider : null;
    const privacyCompliant = Boolean(raw.privacy_compliant) && selectedProvider !== null;
    const rationale = asString(raw.reason, "unreported");
    const fallbackChain = Array.isArray(raw.fallback_chain)
      ? raw.fallback_chain.filter((p): p is string => typeof p === "string")
      : [];
    const rawPrivacy = asString(raw.privacy_level);
    const privacyClassification: RoutingExplainResult["privacyClassification"] =
      rawPrivacy === "private" ||
      rawPrivacy === "standard" ||
      rawPrivacy === "internal" ||
      rawPrivacy === "public"
        ? rawPrivacy
        : "unreported";

    const evaluatedCandidates = fallbackChain.map((candidate) => ({
      model: candidate,
      boundary: dataBoundary,
      passed: null,
      reason: "fallback-chain entry — not evaluated",
    }));

    return {
      allowed: privacyCompliant,
      decision: !privacyCompliant
        ? "blocked_fail_closed"
        : dataBoundary === "external_vendor_api"
          ? "routed_cloud"
          : dataBoundary === "unreported"
            ? "unreported"
            : "routed_local",
      selectedModel: privacyCompliant
        ? asString(raw.requested_model) || req.model || "unreported"
        : "none",
      provider: selectedProvider ?? asString(prov.operator, "unreported"),
      license: typeof prov.license === "string" ? prov.license : undefined,
      hosting: typeof prov.hosting === "string" ? prov.hosting : undefined,
      dataBoundary,
      privacyClassification,
      estimatedCostUsd: typeof raw.estimated_cost_usd === "number" ? raw.estimated_cost_usd : null,
      estimatedLatencyMs: typeof raw.estimated_latency_ms === "number" ? raw.estimated_latency_ms : null,
      rationale,
      blockedReason: privacyCompliant ? undefined : rationale,
      evaluatedCandidates,
    };
  }
  return null;
}

export function decodeGovernancePersistence(raw: unknown): GovernancePersistenceInfo | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.engine === "string" && typeof raw.journalMode === "string") {
    return {
      engine: raw.engine,
      journalMode: raw.journalMode,
      synchronous: asString(raw.synchronous) || null,
      dbPath: asString(raw.dbPath) || null,
      walBytes: typeof raw.walBytes === "number" ? raw.walBytes : null,
      foreignKeys: raw.foreignKeys === true ? true : raw.foreignKeys === false ? false : null,
      healthy: raw.healthy === true ? true : raw.healthy === false ? false : null,
    };
  }
  const backend = asString(raw.backend, "unreported");
  const isSqliteWal = backend === "sqlite_wal";
  const isMemory = backend === "memory";
  return {
    engine: isSqliteWal ? "SQLite 3" : isMemory ? "In-Memory" : "unreported",
    journalMode: isSqliteWal ? "WAL" : isMemory ? "MEMORY" : "unreported",
    synchronous: asString(raw.synchronous) || null,
    dbPath: asString(raw.db_path || raw.dbPath) || (isMemory ? ":memory:" : null),
    walBytes: typeof raw.wal_bytes === "number" ? raw.wal_bytes : null,
    foreignKeys: typeof raw.foreign_keys === "boolean" ? raw.foreign_keys : null,
    healthy:
      typeof raw.persistent === "boolean" && typeof raw.chain_verified === "boolean"
        ? raw.persistent && raw.chain_verified
        : null,
    backend,
    tenantsCount: typeof raw.tenants_count === "number" ? raw.tenants_count : undefined,
    keysCount: typeof raw.keys_count === "number" ? raw.keys_count : undefined,
    auditEventsCount: typeof raw.audit_events_count === "number" ? raw.audit_events_count : undefined,
    chainHead: asString(raw.chain_head) || undefined,
    emergencyStopEngaged: typeof raw.emergency_stop_engaged === "boolean" ? raw.emergency_stop_engaged : undefined,
  };
}

export function decodeTenantPolicy(raw: unknown): TenantGovernancePolicy | null {
  if (!isRecord(raw)) return null;
  const rawZone = asString(raw.residencyZone || raw.residency_zone, "unreported");
  const validZones = new Set<DataResidencyZone>(["local_only", "africa_sovereign", "eu_sovereign", "global"]);
  const rawDlp = raw.dlpEnabled ?? raw.dlp_enabled ?? raw.log_redacted_prompts;
  const rawFallback = raw.fallbackToOpencoreOnBudgetExceeded ?? raw.fallback_to_opencore_on_budget_exceeded;
  const rawDailySpend = raw.dailySpendUsd ?? raw.daily_spend_usd;
  const rawCurrentSpend = raw.currentSpendUsd ?? raw.current_spend_usd;
  const rawMonthlyBudget = raw.monthlyBudgetUsd ?? raw.monthly_spend_limit_usd;
  const rawWarnThreshold = raw.warnThresholdPct ?? raw.warn_threshold_pct;
  const rawDailyBudget = raw.dailyBudgetUsd ?? raw.daily_spend_limit_usd;
  return {
    tenantId: asString(raw.tenantId || raw.tenant_id, "default"),
    name: asString(raw.name, "unreported"),
    residencyZone: validZones.has(rawZone as DataResidencyZone) ? (rawZone as DataResidencyZone) : "unreported",
    dlpEnabled: typeof rawDlp === "boolean" ? rawDlp : undefined,
    dailyBudgetUsd: typeof rawDailyBudget === "number" ? rawDailyBudget : undefined,
    dailySpendUsd: typeof rawDailySpend === "number" ? rawDailySpend : undefined,
    monthlyBudgetUsd: typeof rawMonthlyBudget === "number" ? rawMonthlyBudget : null,
    currentSpendUsd:
      typeof rawCurrentSpend === "number" ? rawCurrentSpend : undefined,
    warnThresholdPct: typeof rawWarnThreshold === "number" ? rawWarnThreshold : null,
    hardCapEnforced: typeof raw.hardCapEnforced === "boolean" ? raw.hardCapEnforced : null,
    fallbackToOpencoreOnBudgetExceeded: typeof rawFallback === "boolean" ? rawFallback : null,
    fallbackModelId: asString(raw.fallbackModelId || raw.fallback_model_id, "unreported"),
    requireHumanApprovalForNetwork: typeof raw.requireHumanApprovalForNetwork === "boolean" ? raw.requireHumanApprovalForNetwork : null,
    updatedAt: asString(raw.updatedAt || raw.updated_at, "unreported"),
  };
}

export function decodeGovernanceSpend(raw: unknown): GovernanceSpendSnapshot | null {
  if (!isRecord(raw)) return null;
  const daily = raw.dailySpentUsd ?? raw.daily_spent_usd;
  const monthly = raw.monthlySpentUsd ?? raw.monthly_spent_usd;
  if (typeof daily !== "number" || typeof monthly !== "number") return null;
  return {
    tenantId: asString(raw.tenantId || raw.tenant_id, "default"),
    dailySpentUsd: daily,
    monthlySpentUsd: monthly,
    totalTokens: asNumber(raw.totalTokens ?? raw.total_tokens, 0),
    dayUtc: asString(raw.dayUtc || raw.day_utc, ""),
    monthUtc: asString(raw.monthUtc || raw.month_utc, ""),
  };
}

export function decodeScopedKey(raw: unknown): ScopedApiKeyItem | null {
  if (!isRecord(raw)) return null;
  const id = asString(raw.id || raw.key_id);
  if (!id) return null;
  return {
    id,
    label: asString(raw.label || raw.name, "unreported"),
    prefix: asString(raw.prefix || raw.key_prefix, "unreported"),
    scopes: Array.isArray(raw.scopes)
      ? raw.scopes.filter((s): s is string => typeof s === "string")
      : [],
    spendCapUsd:
      typeof raw.spendCapUsd === "number" ? raw.spendCapUsd
      : typeof raw.spend_cap_usd === "number" ? raw.spend_cap_usd
      : null,
    spentUsd: typeof (raw.spentUsd ?? raw.spent_usd) === "number" ? Number(raw.spentUsd ?? raw.spent_usd) : null,
    createdAt: asString(raw.createdAt || raw.created_at, "unreported"),
    revokedAt:
      typeof raw.revokedAt === "string"
        ? raw.revokedAt
        : raw.revoked === true
          ? "unreported"
          : null,
  };
}

export function decodeMintedScopedKey(
  raw: unknown,
): MintedScopedApiKeyResult | null {
  if (!isRecord(raw)) return null;
  if (isRecord(raw.key) && typeof raw.plaintextSecret === "string") {
    const key = decodeScopedKey(raw.key);
    return key
      ? {
          key,
          plaintextSecret: raw.plaintextSecret,
          oneTimeWarning: asString(
            raw.oneTimeWarning,
            "Copy this secret now. Keelway stores only its SHA-256 digest and cannot show it again.",
          ),
        }
      : null;
  }
  const plaintextSecret = asString(raw.api_key || raw.plaintextSecret);
  const key = decodeScopedKey(raw);
  if (!key || !plaintextSecret) return null;
  return {
    key,
    plaintextSecret,
    oneTimeWarning:
      "Copy this secret now. Keelway stores only its SHA-256 digest and cannot show it again.",
  };
}

export function decodeApprovalRule(raw: unknown): ApprovalRuleItem | null {
  if (!isRecord(raw)) return null;
  const id = asString(raw.id);
  const toolName = asString(raw.tool_name || raw.toolName);
  const scope = asString(raw.scope);
  if (!id || !toolName || !scope) return null;
  return {
    id,
    toolName,
    scope,
    createdBy: asString(raw.created_by || raw.createdBy, "unknown"),
    createdAtEpoch:
      typeof raw.created_at === "number" ? raw.created_at
      : typeof raw.createdAtEpoch === "number" ? raw.createdAtEpoch
      : null,
    boundModelId: asString(raw.bound_model_id || raw.boundModelId) || null,
    boundPromptVersion: asString(raw.bound_prompt_version || raw.boundPromptVersion) || null,
    expiresAtEpoch: raw.expires_at || raw.expiresAtEpoch ? asNumber(raw.expires_at ?? raw.expiresAtEpoch, 0) : null,
    expired: raw.expired === true,
  };
}

export function decodeApprovalRuleList(raw: unknown): ApprovalRulesListResponse | null {
  if (!isRecord(raw) || !Array.isArray(raw.rules)) return null;
  const rules = raw.rules
    .map((item) => decodeApprovalRule(item))
    .filter((item): item is ApprovalRuleItem => item !== null);
  return { rules, workspace: asString(raw.workspace, "unreported") };
}

export function decodeSubscriptionTiers(raw: unknown): BackendTierSpec[] | null {
  if (!isRecord(raw) || !Array.isArray(raw.tiers)) return null;
  const tiers: BackendTierSpec[] = [];
  for (const item of raw.tiers) {
    if (!isRecord(item)) continue;
    tiers.push({
      id: asString(item.id, "unreported"),
      name: asString(item.name, "Unnamed tier"),
      badgeLabel: asString(item.badge_label, ""),
      monthlyPriceUsd: typeof item.monthly_price_usd === "number" ? item.monthly_price_usd : null,
      annualMonthlyPriceUsd:
        typeof item.annual_monthly_price_usd === "number" ? item.annual_monthly_price_usd : null,
      pricingLabel: typeof item.pricing_label === "string" ? item.pricing_label : undefined,
      dailyOpenWeightTokens:
        typeof item.daily_open_weight_tokens === "number" ? item.daily_open_weight_tokens : null,
      rpmLimit: typeof item.rpm_limit === "number" ? item.rpm_limit : null,
      maxConcurrentAgents:
        typeof item.max_concurrent_agents === "number" ? item.max_concurrent_agents : null,
      maxActiveWorkflows:
        typeof item.max_active_workflows === "number" ? item.max_active_workflows : null,
      capabilities: Array.isArray(item.capabilities)
        ? item.capabilities.filter((c): c is string => typeof c === "string")
        : [],
      streamKind: typeof item.stream_kind === "string" ? item.stream_kind : undefined,
      consumerSubscriptionNotice:
        typeof item.consumer_subscription_notice === "string"
          ? item.consumer_subscription_notice
          : undefined,
    });
  }
  return tiers.length > 0 ? tiers : null;
}

export function decodeSettlementSummary(raw: unknown): SettlementSummary | null {
  if (!isRecord(raw)) return null;
  const totals = isRecord(raw.totals) ? raw.totals : {};
  return {
    count: typeof totals.count === "number" ? totals.count : null,
    grossUsd: typeof totals.gross_usd === "number" ? totals.gross_usd : null,
    creatorPayoutUsd:
      typeof totals.creator_payout_usd === "number" ? totals.creator_payout_usd : null,
    platformFeeUsd:
      typeof totals.platform_fee_usd === "number" ? totals.platform_fee_usd : null,
    receiptSigned: raw.receipt_signed === true || totals.receipt_signed === true,
  };
}

/* ==========================================================================
   P4 Console — Evidence workspace decoders (keelway-evidence/v0)
   ========================================================================== */

export function decodeEvidenceVerifierStatus(raw: unknown): EvidenceVerifierStatus | null {
  if (!isRecord(raw) || typeof raw.verifier_available !== "boolean") return null;
  return {
    verifierAvailable: raw.verifier_available,
    trustConfigured: raw.trust_configured === true,
    pinnedOrgs: Array.isArray(raw.pinned_orgs)
      ? raw.pinned_orgs.filter((o): o is string => typeof o === "string")
      : [],
  };
}

/** Verdict-shaped verify response — `ok`/`findings` are mandatory; everything
 *  else is display metadata. The console never recomputes these. */
export function decodeEvidenceVerifyVerdict(raw: unknown): EvidenceVerifyVerdict | null {
  if (!isRecord(raw) || typeof raw.ok !== "boolean" || !Array.isArray(raw.findings)) return null;
  return {
    ok: raw.ok,
    findings: raw.findings.filter((f): f is string => typeof f === "string"),
    schemaVersion: asString(raw.schema_version) || undefined,
    orgId: asString(raw.org_id) || undefined,
    bundleId: asString(raw.bundle_id) || undefined,
    merkleRoot: asString(raw.merkle_root) || undefined,
    eventCount: typeof raw.event_count === "number" ? raw.event_count : undefined,
  };
}

export function decodeWhoami(raw: unknown): WhoamiPrincipal | null {
  if (!isRecord(raw)) return null;
  return {
    actor: asString(raw.actor, "unknown"),
    role: asString(raw.role, "unknown"),
    permissions: Array.isArray(raw.permissions)
      ? raw.permissions.filter((p): p is string => typeof p === "string")
      : [],
  };
}

export function decodeAuditMerkleRoot(raw: unknown): AuditMerkleRoot | null {
  if (!isRecord(raw)) return null;
  const root = asString(raw.merkle_root);
  if (!root) return null;
  return {
    merkleRoot: root,
    totalEvents:
      typeof raw.total_events === "number" ? raw.total_events
      : typeof raw.totalEvents === "number" ? raw.totalEvents
      : null,
    tipHash: asString(raw.tip_hash || raw.tipHash),
  };
}

/** Structural check for a `keelway-evidence/v0` bundle dict — shape only,
 *  never a verdict. Verification is exclusively the server's job. */
export function isEvidenceBundleV0(raw: unknown): raw is EvidenceBundleV0 {
  if (!isRecord(raw)) return false;
  return (
    typeof raw.schema_version === "string" &&
    isRecord(raw.policy) &&
    Array.isArray(raw.events) &&
    Array.isArray(raw.chain_leaves)
  );
}
