/**
 * assistant companion state machine.
 *
 * Design contract (docs/design/CHARACTER_ENGINEERING.md):
 * - The companion is a deterministic projection of real runtime state.
 *   It must never imply work is occurring when it is not.
 * - `offline` is transport-derived (runtime unreachable), never a fabricated
 *   execution state.
 * - Unrecognized status strings map to `unknown` — rendered dormant with the
 *   raw status surfaced as text, never a guessed animation.
 */

export type CompanionState =
  | "idle"
  | "created"
  | "context_loading"
  | "planning"
  | "planned"
  | "plan_ready"
  | "awaiting_approval"
  | "running"
  | "executing"
  | "verifying"
  | "paused"
  | "blocked"
  | "awaiting_retry"
  | "timed_out"
  | "completed"
  | "failed"
  | "cancelled"
  | "offline"
  | "unknown";

/** Agent-loop statuses surfaced by `/v1/agent/status` (core/orchestration/agent_loop.py). */
export type AgentLoopStatusString =
  | "idle"
  | "planning"
  | "executing_tool"
  | "awaiting_approval"
  | "completed"
  | "failed"
  | "cancelled";

const AGENT_LOOP_MAP: Record<string, CompanionState> = {
  idle: "idle",
  planning: "planning",
  executing_tool: "executing",
  awaiting_approval: "awaiting_approval",
  completed: "completed",
  failed: "failed",
  cancelled: "cancelled",
};

/**
 * Maps a live agent-loop status to a companion state.
 * Offline wins over every runtime state — a disconnected runtime cannot be
 * "executing" in any meaningful sense.
 */
export function mapAgentLoopStatus(
  status: string | null | undefined,
  runtimeReachable: boolean,
): CompanionState {
  if (!runtimeReachable) return "offline";
  if (!status) return "idle";
  return AGENT_LOOP_MAP[status] ?? "unknown";
}

/**
 * Maps a `TaskState` enum value (core/orchestration/state.py) to a companion
 * state. TaskState values pass through unchanged — they are already the
 * canonical vocabulary. Unknown strings degrade to `unknown`.
 */
const TASK_STATES = new Set<string>([
  "created",
  "context_loading",
  "planning",
  "planned",
  "plan_ready",
  "awaiting_approval",
  "running",
  "executing",
  "verifying",
  "paused",
  "blocked",
  "awaiting_retry",
  "timed_out",
  "completed",
  "failed",
  "cancelled",
]);

export function mapTaskState(state: string | null | undefined, runtimeReachable = true): CompanionState {
  if (!runtimeReachable) return "offline";
  if (!state) return "idle";
  return TASK_STATES.has(state) ? (state as CompanionState) : "unknown";
}

/** Human-readable label per state. `unknown` shows the raw status instead. */
export const COMPANION_LABEL: Record<CompanionState, string> = {
  idle: "Idle",
  created: "Created",
  context_loading: "Loading context",
  planning: "Planning",
  planned: "Planned",
  plan_ready: "Plan ready",
  awaiting_approval: "Awaiting your approval",
  running: "Running",
  executing: "Executing",
  verifying: "Verifying",
  paused: "Paused",
  blocked: "Blocked",
  awaiting_retry: "Awaiting retry",
  timed_out: "Timed out",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
  offline: "Offline",
  unknown: "Unknown state",
};

/** Screen-reader announcement per state — the text channel that never lies. */
export function companionAnnouncement(state: CompanionState, rawStatus?: string): string {
  switch (state) {
    case "awaiting_approval":
      return "Assistant: task awaiting your approval. Nothing runs until you approve.";
    case "executing":
    case "running":
      return "Assistant: task executing.";
    case "verifying":
      return "Assistant: verifying results.";
    case "completed":
      return "Assistant: task completed. Receipt sealed.";
    case "failed":
      return "Assistant: task failed. Review the error and recovery options.";
    case "blocked":
      return "Assistant: task blocked. A reason is shown in the workspace.";
    case "timed_out":
      return "Assistant: task timed out.";
    case "offline":
      return "Assistant: local runtime unreachable. Status is stale.";
    case "unknown":
      return `Assistant: unrecognized runtime status${rawStatus ? ` (${rawStatus})` : ""}.`;
    default:
      return `Assistant: ${COMPANION_LABEL[state].toLowerCase()}.`;
  }
}

/**
 * Motion classes — which states may animate at all. Terminal, gated, and
 * disconnected states are deliberately static; animation is never the only
 * channel and never implies activity that isn't happening.
 */
export type BosunMotionClass =
  | "rest"
  | "gather"
  | "deliberate"
  | "gate"
  | "run"
  | "verify"
  | "pause"
  | "halt"
  | "retry"
  | "timeout"
  | "done"
  | "fail"
  | "off"
  | "unknown";

export function motionClass(state: CompanionState): BosunMotionClass {
  switch (state) {
    case "context_loading": return "gather";
    case "planning": return "deliberate";
    case "plan_ready": return "gate";
    case "awaiting_approval": return "gate";
    case "running":
    case "executing": return "run";
    case "verifying": return "verify";
    case "paused": return "pause";
    case "blocked": return "halt";
    case "awaiting_retry": return "retry";
    case "timed_out": return "timeout";
    case "completed": return "done";
    case "failed": return "fail";
    case "offline": return "off";
    case "unknown": return "unknown";
    default: return "rest"; // idle, created, planned, cancelled
  }
}
