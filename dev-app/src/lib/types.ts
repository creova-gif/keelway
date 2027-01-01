import type React from "react";

/* ==========================================================================
   Shell, Navigation, Appearance & Honest Status Bar Types
   ========================================================================== */

export type RailSection = "tasks" | "files" | "record" | "settings";

export type PlatformViewId =
  | "home"
  | "ide"
  | "agents"
  | "chat"
  | "pm"
  | "product"
  | "automation"
  | "marketplace"
  | "security"
  | "docs"
  | "operations"
  | "nocode";

export type ExperienceMode = "builder" | "non_coder";

export type SubscriptionTierId = "community" | "pro" | "byom" | "enterprise";

export type MarketplaceCategoryId =
  | "ai_agent"
  | "multi_agent_system"
  | "agent_skill"
  | "plugin_extension"
  | "automation_template"
  | "dev_tool"
  | "industry_enterprise_solution"
  | "uncategorized";

export type SettingsSubSection =
  | "permissions"
  | "models"
  | "governance"
  | "network"
  | "agents"
  | "infrastructure"
  | "compliance"
  | "appearance"
  | "labs"
  | "billing"
  | "general"
  | "keyboard"
  | "health"
  | "updates"
  | "danger";

export type ThemeMode = "dark" | "light" | "system";
export type ContrastMode = "standard" | "high";
export type DensityMode = "compact" | "default" | "comfortable";
export type LocaleCode = "en-US" | "es" | "fr" | "de" | "ja" | "zh-CN" | "pt-BR" | "ar";

export type TaskStatus =
  | "needs_approval"
  | "running"
  | "queued"
  | "done"
  | "ready"
  | "failed";

export type EgressBarMode =
  | "unmeasured"
  | "measured_offline"
  | "air_gapped_verified"
  | "air_gapped_unverified"
  | "unknown_probe_failed"
  | "connected_warning";

export interface EgressEndpointSummary {
  host: string;
  purpose: string;
  calls: number | null;
  bytesSent: number | null;
  modelId?: string;
}

export interface EgressTelemetryState {
  mode: EgressBarMode;
  cloudCallsCount: number | null;
  bytesSent: number | null;
  airGapLocked: boolean;
  endpoints: EgressEndpointSummary[];
  lastCheckedAt?: string;
  sc7Compliant?: boolean;
  sc7Checks?: Array<{ id: string; label: string; passed: boolean | null; detail?: string }>;
}

/* ==========================================================================
   Tasks & Step Receipts (Screens 02 & 04)
   ========================================================================== */

export interface SidebarTaskItem {
  id: string;
  title: string;
  status: TaskStatus;
  branch?: string;
  modelLabel?: string;
  updatedAt: string;
  pendingApprovalId?: string;
  filesChangedCount?: number;
  /** Assigned agent display name — present only when the runtime reports one. */
  agentLabel?: string;
  /** Operator priority — present only when set; never inferred. */
  priority?: "P1" | "P2" | "P3";
  /** True when the task's receipt chain is sealed/verified. */
  receiptSealed?: boolean;
  /** Plan progress from `/v1/agent/runs` — undefined for non-run rows. */
  stepsDone?: number;
  stepsTotal?: number;
  /** Raw backend run status (e.g. "planning", "awaiting_approval"). */
  runStatus?: string;
  /** Epoch seconds of last update — used for queue age sorting. */
  updatedAtTs?: number;
  /** Live in-memory loop vs persisted session vs ended run. */
  live?: boolean;
  ended?: boolean;
  resumable?: boolean;
}

export interface SidebarAgentItem {
  id: string;
  name: string;
  roleTitle: string;
  status: Extract<TaskStatus, "ready" | "running" | "needs_approval"> | "unreported";
}

export type StepReceiptKind = "read" | "searched" | "edited" | "command" | "test" | "unreported";

export interface StepReceiptItem {
  id: string;
  kind: StepReceiptKind;
  title: string;
  target: string;
  detail?: string;
  output?: string;
  status: "ready" | "running" | "passed" | "failed" | "unreported";
  recordSeq?: number;
  durationMs?: number;
  linesAdded?: number;
  linesRemoved?: number;
  exitCode?: number | null;
  timestamp?: string;
}

/* ==========================================================================
   Inline P-10 Human-Only Gate (Screen 03)
   ========================================================================== */

export type P10ApprovalKind = "file_edit" | "command" | "network_deploy" | "unreported";
export type P10PreviewStatus = "loading" | "ready" | "failed";
export type ProvisionalConfidence = "Low" | "Medium";

export interface P10DiffLine {
  type: "context" | "add" | "del" | "hunk" | "unreported";
  oldLine?: number;
  newLine?: number;
  content: string;
}

export interface P10ApprovalProposal {
  id: string;
  taskId: string;
  kind: P10ApprovalKind;
  title: string;
  summary: string;
  whyReason: string;
  targetPath?: string;
  command?: string;
  workingDir?: string;
  destinationHost?: string;
  payloadBytesEstimate?: number;
  diffLines?: P10DiffLine[];
  previewStatus: P10PreviewStatus;
  previewError?: string;
  modelId: string;
  /** Concrete version when the runtime exposes one; agent-loop bindings carry only modelId. */
  modelVersion?: string;
  promptVersion: string;
  confidence?: ProvisionalConfidence;
  domainPolicyCode?: string;
  createdAt: string;
  recordSeqCandidate?: number;
}

export type P10DecisionAction = "allow_once" | "allow_always_scoped" | "deny";

export interface P10ScopedRuleSpec {
  scopePattern: string;
  actionKind: P10ApprovalKind;
  modelId: string;
  promptVersion: string;
  expiresAfterSession?: boolean;
}

export interface P10ApprovalDecisionPayload {
  proposalId: string;
  taskId: string;
  decision: P10DecisionAction;
  modifiedCommand?: string;
  modifiedTargetPath?: string;
  escalatedToNetwork?: boolean;
  scopedRule?: P10ScopedRuleSpec;
  denyReason?: string;
  confirmedExternalSend?: boolean;
  decidedBy: "human_keyboard_or_pointer";
  decidedAt: string;
}

export interface P10DecisionSubmitMeta {
  /** Committed audit-ledger seq for the decision row — present only when the runtime recorded one. */
  recordSeq?: number;
  /** Agent-loop status from the approve response; drives task status when present. */
  agentStatus?: string;
  /** Title of the gated proposal so the receipt names the real action. */
  proposalTitle?: string;
}

export interface P10ApprovalReceipt {
  proposalId: string;
  recordSeq?: number;
  decision: P10DecisionAction;
  summary: string;
  modifiedByUser: boolean;
  escalatedByEdit?: boolean;
  decidedAt: string;
  actorLabel: string;
}

/* ==========================================================================
   Files & Codebase Explorer (Screen 05)
   ========================================================================== */

export type GitFileStatus = "M" | "A" | "D" | "U";

export interface WorkspaceFileNode {
  path: string;
  name: string;
  type: "file" | "directory";
  language?: string;
  gitStatus?: GitFileStatus;
  dirty?: boolean;
  saveError?: string;
  aiRecordSeq?: number;
  children?: WorkspaceFileNode[];
}

export interface CodeSymbolItem {
  name: string;
  kind: "function" | "class" | "interface" | "variable" | "method" | "type" | "unreported";
  path: string;
  line: number | null;
  signature?: string;
}

export interface FileDiffHunk {
  path: string;
  oldStart: number | null;
  newStart: number | null;
  additions: number | null;
  deletions: number | null;
  aiRecordSeq?: number;
  lines: P10DiffLine[];
}

export interface GitCommitProposal {
  clean: boolean | null;
  branch: string;
  filesCount: number;
  files: Array<{ path: string; status: string }>;
  proposedTitle: string;
  proposedMessage: string;
  patchHash: string;
  diffPreview?: string;
}

export interface GitCommitResult {
  ok: boolean;
  commitSha: string;
  branch: string;
  message: string;
  author: string;
  clean: boolean | null;
  /** Present only on local test-path results — marks non-wire provenance. */
  simulated?: boolean;
}

/* ==========================================================================
   Record SHA-256 Hash-Chained Audit Ledger (Screen 06)
   ========================================================================== */

export type RecordActorKind = "human" | "agent" | "system" | "policy" | "unreported";
export type RecordOutcomeKind =
  | "passed"
  | "ready"
  | "allowed"
  | "denied"
  | "blocked"
  | "failed"
  | "unreported";

export interface RecordFourDRouteReceipt {
  privacy: "private" | "internal" | "public";
  latencyTier: "interactive" | "standard" | "batch";
  costCapUsd: number;
  taskComplexity: "low" | "medium" | "high";
  selectedProvider: string;
  selectedModel: string;
  dataBoundary: "local_loopback" | "sovereign_vpc" | "external_vendor_api";
  reason: string;
}

export interface RecordLedgerEntry {
  /** Present only on local test-path records — marks non-wire provenance. */
  seeded?: boolean;
  /** Wire-reported ledger seq; null when the runtime omits it — a fabricated
   *  seq would produce false Merkle inclusion proofs. */
  seq: number | null;
  timestampEt: string;
  isoTimestamp: string;
  actorKind: RecordActorKind;
  actorLabel: string;
  action: string;
  target: string;
  modelId?: string;
  modelVersion?: string;
  promptVersion?: string;
  systemPromptHash?: string;
  approvalLabel?: string;
  approvedByHuman?: boolean;
  outcome: RecordOutcomeKind;
  hash: string;
  prevHash: string;
  prevSeq: number | null;
  merkleRoot?: string;
  diffPath?: string;
  fourDRoute?: RecordFourDRouteReceipt;
}

export interface ChainVerificationState {
  status: "verified" | "broken" | "checking" | "unverified";
  totalEntries: number | null;
  brokenAtSeq?: number;
  expectedPrevHash?: string;
  actualPrevHash?: string;
  merkleRoot?: string;
  verifiedAt?: string;
}

export interface AuditHeadAnchor {
  schema: string;
  anchoredAt: string;
  entriesCount: number | null;
  headHash: string;
  signature: string;
  gitNoteAnchored?: boolean;
}

export interface AuditMerkleProof {
  seq: number;
  leafHash: string;
  merkleRoot: string;
  siblings: Array<{ position: "left" | "right"; hash: string }>;
  verified: boolean | null;
}

/* ==========================================================================
   P4 Console — Evidence workspace (keelway-evidence/v0 bundles + audit tape)
   ========================================================================== */

/** `keelway-evidence/v0` signed bundle — mirrors `pkgs/keelway-evidence`'s
 *  EvidenceBundle schema. Events are arbitrary run-record dicts; the console
 *  displays them verbatim and NEVER recomputes hashes or verdicts. */
export interface EvidenceBundleV0 {
  schema_version: string;
  created_at: string;
  source: { kind: string; detail?: Record<string, unknown> };
  policy: {
    bundle_id: string;
    org_id: string;
    version?: number;
    allowed_tools?: string[];
    allowed_repos?: string[];
    issued_at?: string;
  };
  event_count: number;
  events: Array<Record<string, unknown>>;
  chain_leaves: string[];
  merkle_root: string;
  public_key_pem: string;
  signature: string;
}

/** `GET /v1/console/evidence/status` — honest capability probe. */
export interface EvidenceVerifierStatus {
  verifierAvailable: boolean;
  trustConfigured: boolean;
  pinnedOrgs: string[];
}

/** `POST /v1/console/evidence/verify` — verdict-shaped response: transport
 *  errors are HTTP, but verification outcomes are always data. */
export interface EvidenceVerifyVerdict {
  ok: boolean;
  findings: string[];
  schemaVersion?: string;
  orgId?: string;
  bundleId?: string;
  merkleRoot?: string;
  eventCount?: number;
}

/** `GET /v1/auth/whoami` — authenticated principal + verbatim permissions. */
export interface WhoamiPrincipal {
  actor: string;
  role: string;
  permissions: string[];
}

/** `GET /v1/audit/merkle/root` — tape commitment (structural, unsigned). */
export interface AuditMerkleRoot {
  merkleRoot: string;
  totalEvents: number | null;
  tipHash: string;
}

/* ==========================================================================
   Settings & Sovereign Control Plane (Screens 08–11)
   ========================================================================== */

/** Real standing approval persisted by the backend in .keelway/approval_rules.json. */
export interface ApprovalRuleItem {
  id: string;
  toolName: string;
  scope: string;
  createdBy: string;
  createdAtEpoch: number | null;
  boundModelId: string | null;
  boundPromptVersion: string | null;
  expiresAtEpoch: number | null;
  expired: boolean;
  /** Present only on local test-path records — marks non-wire provenance. */
  seeded?: boolean;
}

export interface ApprovalRulesListResponse {
  rules: ApprovalRuleItem[];
  /** Name of the workspace these rules govern (rules live in that workspace's .keelway/). */
  workspace: string;
}

export interface AgentRegistryRecord {
  id: string;
  name: string;
  version: string;
  owner: string;
  enabled: boolean;
  digest: string;
}

export interface AgentManifestItem {
  id: string;
  name: string;
  version: string;
  schemaVersion: "keelway.agent/v1" | null;
  description: string;
  enabled: boolean | null;
  tools: string[];
  networkAllowed: boolean;
  maxTier: 1 | 2 | 3 | null;
  signatureStatus: "verified" | "unsigned" | "invalid" | "unreported";
  securityWarnings?: string[];
  rawJson?: string;
  /** Present only on local test-path records — marks non-wire provenance. */
  seeded?: boolean;
}

export interface ManifestInspectResult {
  valid: boolean;
  schemaVersion: string;
  name?: string;
  version?: string;
  clientRiskHint: "low" | "medium" | "high";
  requiresHumanP10: boolean;
  errors: string[];
  warnings: string[];
  capabilities: string[];
}

export interface OpenCoreWeightItem {
  id: string;
  name: string;
  version: string;
  quantization: string;
  sizeGb: number | null;
  vramGb: number | null;
  status: "loaded" | "cached" | "available" | "unreported";
  sha256: string;
  license: string;
  localLoopback: boolean;
  simulated?: boolean;
  runtimeAlias?: boolean;
}

export interface RoutingExplainRequest {
  taskKind: string;
  model?: string;
  privacy: "private" | "standard" | "internal" | "public";
  maxLatencyMs: number;
  maxCostUsd: number;
  candidateEndpoint?: string;
  preferLocal?: boolean;
}

export interface RoutingExplainResult {
  allowed: boolean;
  decision: "routed_local" | "routed_cloud" | "blocked_fail_closed" | "unreported";
  selectedModel: string;
  provider: string;
  license?: string;
  hosting?: string;
  dataBoundary: "local_loopback" | "sovereign_vpc" | "external_vendor_api" | "unreported";
  privacyClassification: "private" | "standard" | "internal" | "public" | "unreported";
  estimatedCostUsd: number | null;
  estimatedLatencyMs: number | null;
  rationale: string;
  blockedReason?: string;
  evaluatedCandidates: Array<{
    model: string;
    boundary: string;
    passed: boolean | null;
    reason: string;
  }>;
}

export type DataResidencyZone =
  | "local_only"
  | "africa_sovereign"
  | "eu_sovereign"
  | "global";

export interface GovernancePersistenceInfo {
  engine: string;
  journalMode: string;
  synchronous: string | null;
  dbPath: string | null;
  walBytes: number | null;
  foreignKeys: boolean | null;
  healthy: boolean | null;
  backend?: string;
  tenantsCount?: number;
  keysCount?: number;
  auditEventsCount?: number;
  chainHead?: string;
  emergencyStopEngaged?: boolean;
}

export interface TenantGovernancePolicy {
  tenantId: string;
  name: string;
  residencyZone: DataResidencyZone | "unreported";
  dlpEnabled?: boolean;
  dailyBudgetUsd?: number;
  dailySpendUsd?: number;
  monthlyBudgetUsd: number | null;
  currentSpendUsd?: number;
  warnThresholdPct: number | null;
  hardCapEnforced: boolean | null;
  fallbackToOpencoreOnBudgetExceeded: boolean | null;
  fallbackModelId: string;
  requireHumanApprovalForNetwork: boolean | null;
  updatedAt: string;
}

export interface GovernanceSpendSnapshot {
  tenantId: string;
  dailySpentUsd: number;
  monthlySpentUsd: number;
  totalTokens: number;
  dayUtc: string;
  monthUtc: string;
}

export interface ScopedKeyVerifyResult {
  valid: boolean;
  keyId?: string;
  scopes: string[];
  reason: string;
}

export interface ScopedApiKeyItem {
  id: string;
  label: string;
  prefix: string;
  scopes: string[];
  spendCapUsd: number | null;
  spentUsd: number | null;
  createdAt: string;
  revokedAt?: string | null;
  /** Present only on local test-path records — marks non-wire provenance. */
  seeded?: boolean;
}

export interface MintedScopedApiKeyResult {
  key: ScopedApiKeyItem;
  plaintextSecret: string;
  oneTimeWarning: string;
}

export interface DoctorCheckItem {
  id: string;
  label: string;
  status: "ok" | "warning" | "failed";
  detail: string;
  seeded?: boolean;
  remediation?: string;
}

export interface LabsExperimentItem {
  id: string;
  kind: "benchmark" | "swarm" | "speculative" | "drift";
  title: string;
  summary: string;
  epistemicStatus: "simulated" | "estimated" | "prototype" | "live";
  metricLabel: string;
  metricValue: string;
  lastRunAt?: string;
  methodologyNote: string;
}

export interface StudioWsEvent {
  type: string;
  payload: Record<string, unknown>;
  timestamp: string;
}

/* ==========================================================================
   P-10 Trusted User Event Verification
   ========================================================================== */

interface MaybeUntrustedFlag {
  __kwUntrustedSynthetic?: boolean;
}

/**
 * Enforces P-10 human-only gesture authenticity:
 * - Any event flagged `__kwUntrustedSynthetic: true` is unconditionally rejected.
 * - Real browser hardware events (`event.isTrusted === true`) are accepted.
 * - In Vitest (`import.meta.env.MODE === "test"`), `@testing-library/user-event`
 *   dispatches synthetic jsdom events unless tagged `__kwUntrustedSynthetic`.
 * - In production/runtime builds (`mode !== "test"`), `event.isTrusted === true`
 *   is strictly required.
 */
export function isTrustedUserEvent(
  event: Event | React.SyntheticEvent,
  envMode: string = import.meta.env.MODE,
): boolean {
  if ((event as unknown as MaybeUntrustedFlag).__kwUntrustedSynthetic === true) {
    return false;
  }

  const native: Event =
    "nativeEvent" in event && event.nativeEvent ? event.nativeEvent : (event as Event);

  if ((native as unknown as MaybeUntrustedFlag).__kwUntrustedSynthetic === true) {
    return false;
  }

  if (native.isTrusted === true) {
    return true;
  }

  if (envMode === "test") {
    return true;
  }

  return false;
}

/** Backend-published subscription tier specification (`/v1/subscriptions/tiers`). */
export interface BackendTierSpec {
  id: string;
  name: string;
  badgeLabel: string;
  monthlyPriceUsd: number | null;
  annualMonthlyPriceUsd: number | null;
  pricingLabel?: string;
  dailyOpenWeightTokens: number | null;
  rpmLimit: number | null;
  maxConcurrentAgents: number | null;
  maxActiveWorkflows: number | null;
  capabilities: string[];
  streamKind?: string;
  consumerSubscriptionNotice?: string;
}

/** Marketplace settlement ledger summary (`/v1/marketplace/settlements`). */
export interface SettlementSummary {
  count: number | null;
  grossUsd: number | null;
  creatorPayoutUsd: number | null;
  platformFeeUsd: number | null;
  receiptSigned: boolean;
}
