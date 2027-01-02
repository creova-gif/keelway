/**
 * Receipt-joined timeline model (IMPLEMENTATION_TRACEABILITY §3-4).
 *
 * Merges the live agent-run data sources into one chronological stream:
 * conversation messages, the plan, gate/approval events, tool receipts
 * (call→result paired), and lifecycle events. Pure functions — the React
 * renderer lives in components/screens/TaskTimeline.tsx.
 */
import type { AgentLoopEvent, AgentPendingApproval, AgentRunState } from "@/lib/agentLoopApi";
import { mapEventToReceipt } from "@/lib/agentLoopApi";
import type { P10ApprovalProposal, StepReceiptItem } from "@/lib/types";

export interface TimelinePlanStep {
  id: string;
  description: string;
  observation?: string | null;
  done: boolean;
}

interface TimelineBase {
  id: string;
  ts: number;
  seq: number;
}

export type TaskTimelineEntry =
  | (TimelineBase & {
      kind: "message";
      role: "user" | "agent";
      content: string;
    })
  | (TimelineBase & { kind: "plan"; steps: TimelinePlanStep[] })
  | (TimelineBase & { kind: "receipt"; item: StepReceiptItem })
  | (TimelineBase & {
      kind: "gate_event";
      label: string;
      detail?: string;
      tone: "ok" | "warn" | "danger" | "info";
    })
  | (TimelineBase & { kind: "gate_proposal"; proposal: P10ApprovalProposal; live: boolean });

export interface TimelineMessageInput {
  id: string;
  role: "user" | "agent";
  content: string;
  timestamp?: string;
}

export interface BuildTaskTimelineInput {
  state: AgentRunState;
  messages?: TimelineMessageInput[];
  /** Live pending approval — its request event gets the interactive card. */
  pendingApproval?: AgentPendingApproval | null;
  pendingProposal?: P10ApprovalProposal | null;
  /** Non-live proposals (e.g. demo/studio gates) interleaved by createdAt. */
  extraProposals?: P10ApprovalProposal[];
  /** Timestamped static receipts interleaved by timestamp. */
  extraReceipts?: StepReceiptItem[];
}

function tsOf(iso: string | undefined | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

function evTs(ev: AgentLoopEvent): number {
  return typeof ev.timestamp === "number" && Number.isFinite(ev.timestamp)
    ? ev.timestamp * 1000
    : 0;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

/* ======================= U10 — activity segmentation ======================
 * Run-header strip: bucket real tool events into read / write / tool /
 * error segments. Calls count once (tool_call), failures count once
 * (tool_error, or tool_success carrying a nonzero exit code). */

export interface ActivitySegments {
  read: number;
  write: number;
  tool: number;
  error: number;
}

const READ_TOOLS = new Set(["read_file", "list_dir", "search_codebase"]);
const WRITE_TOOLS = new Set(["edit_file", "write_file"]);

export function segmentActivity(events: AgentLoopEvent[]): ActivitySegments {
  const seg: ActivitySegments = { read: 0, write: 0, tool: 0, error: 0 };
  for (const ev of events) {
    const data = isRecord(ev.data) ? ev.data : {};
    const tool = str(data.tool);
    if (ev.event_type === "tool_call" && tool) {
      if (READ_TOOLS.has(tool)) seg.read += 1;
      else if (WRITE_TOOLS.has(tool)) seg.write += 1;
      else seg.tool += 1;
      continue;
    }
    if (ev.event_type === "tool_error") {
      seg.error += 1;
      continue;
    }
    if (ev.event_type === "tool_success") {
      const result = isRecord(data.result) ? data.result : {};
      const exitCode = typeof result.exit_code === "number" ? result.exit_code : undefined;
      if (exitCode !== undefined && exitCode !== 0) seg.error += 1;
    }
  }
  return seg;
}

const GATE_REQUEST_TYPES = new Set(["approval_requested", "quorum_approval_requested"]);

function gateEventLabel(ev: AgentLoopEvent): { label: string; detail?: string; tone: "ok" | "warn" | "danger" | "info" } | null {
  const data = isRecord(ev.data) ? ev.data : {};
  const tool = str(data.tool_name) ?? str(data.tool) ?? "tool";
  switch (ev.event_type) {
    case "approval_granted":
      return { label: `Approved · ${tool}`, tone: "ok" };
    case "approval_denied":
      return { label: `Denied · ${tool}`, tone: "danger" };
    case "approval_auto_granted": {
      const rule = str(data.rule_id);
      return { label: `Auto-approved${rule ? ` by rule ${rule}` : ""} · ${tool}`, tone: "ok" };
    }
    case "quorum_fully_approved":
      return { label: "Quorum satisfied — approval granted", detail: str(data.quorum_id), tone: "ok" };
    case "quorum_approval_requested":
      return { label: `Quorum approval requested · ${tool}`, detail: str(data.quorum_id), tone: "warn" };
    case "policy_denied": {
      const reason = str(data.reason_code) ?? str(data.reason) ?? str(data.code);
      return { label: `Denied by policy · ${tool}`, detail: reason, tone: "danger" };
    }
    case "diff_proposed": {
      const file = str(data.file_path) ?? "file";
      const added = typeof data.lines_added === "number" ? data.lines_added : undefined;
      const removed = typeof data.lines_removed === "number" ? data.lines_removed : undefined;
      const detail = added !== undefined || removed !== undefined
        ? `+${added ?? 0} −${removed ?? 0}`
        : undefined;
      return { label: `Diff proposed · ${file}`, detail, tone: "info" };
    }
    case "task_cancelled":
      return { label: "Run cancelled", tone: "warn" };
    default:
      return null;
  }
}

/** Pairs tool_call → tool_success/tool_error events into single receipts. */
function pairToolEvents(events: AgentLoopEvent[]): { receipts: StepReceiptItem[]; consumed: Set<number> } {
  const receipts: StepReceiptItem[] = [];
  const consumed = new Set<number>();
  // FIFO queue of unmatched tool_call indexes per tool name (success/error carry no step_id).
  const openCalls = new Map<string, number[]>();

  events.forEach((ev, index) => {
    const tool = str(isRecord(ev.data) ? ev.data.tool : undefined);
    if (!tool) return;
    if (ev.event_type === "tool_call") {
      const base = mapEventToReceipt(ev, index);
      if (base) {
        const id = `tl-receipt-${index}`;
        receipts.push({ ...base, id });
        const q = openCalls.get(tool) ?? [];
        q.push(receipts.length - 1);
        openCalls.set(tool, q);
      }
      return;
    }
    if (ev.event_type !== "tool_success" && ev.event_type !== "tool_error") return;
    consumed.add(index);
    const q = openCalls.get(tool);
    const receiptIdx = q && q.length > 0 ? q.shift()! : undefined;
    const resolved = mapEventToReceipt(ev, index);
    if (!resolved) return;
    if (receiptIdx !== undefined) {
      const target = receipts[receiptIdx]!;
      receipts[receiptIdx] = {
        ...target,
        title: resolved.title,
        status: resolved.status,
        detail: resolved.detail,
        output: resolved.output,
        durationMs: resolved.durationMs,
        exitCode: resolved.exitCode,
        linesAdded: resolved.linesAdded,
        linesRemoved: resolved.linesRemoved,
      };
    } else {
      // Result without an observed call in the retained window — show honestly.
      receipts.push({ ...resolved, id: `tl-receipt-${index}` });
    }
  });
  return { receipts, consumed };
}

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;
type TimelineEntryInput = DistributiveOmit<TaskTimelineEntry, "seq">;

export function buildTaskTimeline(input: BuildTaskTimelineInput): TaskTimelineEntry[] {
  const { state, messages = [], pendingApproval = null, pendingProposal = null } = input;
  const entries: TaskTimelineEntry[] = [];
  let seq = 0;
  const push = (e: TimelineEntryInput) => {
    entries.push({ ...e, seq: seq++ } as TaskTimelineEntry);
  };

  for (const m of messages) {
    push({
      kind: "message",
      id: `msg-${m.id}`,
      role: m.role,
      content: m.content,
      ts: tsOf(m.timestamp),
    });
  }

  const events = [...state.recent_events].sort((a, b) => evTs(a) - evTs(b));

  // Anchor the plan at its last plan_initialized event; steps reflect live status.
  let planInitIdx = -1;
  events.forEach((ev, i) => {
    if (ev.event_type === "plan_initialized") planInitIdx = i;
  });
  if (planInitIdx >= 0 && state.plan.length > 0) {
    push({
      kind: "plan",
      id: "plan",
      ts: evTs(events[planInitIdx]!),
      steps: state.plan.map((s) => ({
        id: s.id,
        description: s.description,
        observation: s.observation,
        done: s.status === "completed",
      })),
    });
  }

  const { receipts, consumed } = pairToolEvents(events);
  for (const r of receipts) {
    // Recover the call timestamp: receipt ids encode the source event index.
    const idx = Number(r.id.replace("tl-receipt-", ""));
    const src = Number.isInteger(idx) ? events[idx] : undefined;
    push({ kind: "receipt", id: r.id, item: r, ts: src ? evTs(src) : 0 });
  }

  // Locate the request event that owns the current pending approval (latest
  // match on tool_name; step_id disambiguates when both sides carry one).
  let pendingEventIdx = -1;
  if (pendingApproval && pendingProposal) {
    events.forEach((ev, i) => {
      if (!GATE_REQUEST_TYPES.has(ev.event_type)) return;
      const data = isRecord(ev.data) ? ev.data : {};
      if (str(data.tool_name) !== pendingApproval.tool_name) return;
      const evStep = str(data.step_id);
      const pendingStep = str(pendingApproval.step_id);
      if (evStep && pendingStep && evStep !== pendingStep) return;
      pendingEventIdx = i;
    });
  }
  let pendingCardPlaced = false;

  events.forEach((ev, i) => {
    if (consumed.has(i)) return; // tool_success/tool_error already merged into call receipts
    if (ev.event_type === "plan_initialized") return;
    if (ev.event_type === "tool_call") return; // emitted via paired receipts

    const ts = evTs(ev);
    if (GATE_REQUEST_TYPES.has(ev.event_type) && i === pendingEventIdx && pendingProposal) {
      push({ kind: "gate_proposal", id: `gate-${i}`, proposal: pendingProposal, live: true, ts });
      pendingCardPlaced = true;
      return;
    }
    if (GATE_REQUEST_TYPES.has(ev.event_type)) {
      const tool = str(isRecord(ev.data) ? ev.data.tool_name : undefined) ?? "tool";
      push({
        kind: "gate_event",
        id: `gate-${i}`,
        label: ev.event_type === "quorum_approval_requested"
          ? `Quorum approval requested · ${tool}`
          : `Approval requested · ${tool}`,
        detail: str(isRecord(ev.data) ? ev.data.quorum_id : undefined),
        tone: "warn",
        ts,
      });
      return;
    }
    const gate = gateEventLabel(ev);
    if (gate) {
      push({ kind: "gate_event", id: `gate-${i}`, ...gate, ts });
      return;
    }
    // Unknown event types are skipped — never fabricate timeline rows.
  });

  // Pending approval whose request event scrolled out of recent_events: still show the card.
  if (pendingProposal && !pendingCardPlaced) {
    push({ kind: "gate_proposal", id: "gate-pending-now", proposal: pendingProposal, live: true, ts: tsOf(pendingProposal.createdAt) });
  }

  for (const p of input.extraProposals ?? []) {
    push({
      kind: "gate_proposal",
      id: `prop-${p.id}`,
      proposal: p,
      live: false,
      ts: tsOf(p.createdAt),
    });
  }
  for (const r of input.extraReceipts ?? []) {
    push({ kind: "receipt", id: `extra-${r.id}`, item: r, ts: tsOf(r.timestamp) });
  }

  entries.sort((a, b) => (a.ts - b.ts) || (a.seq - b.seq));
  return entries;
}
