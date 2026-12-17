import React from "react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Bosun } from "@/components/screens/Bosun";
import { BosunAscii, bosunAscii } from "@/components/screens/BosunAscii";
import { BosunDock } from "@/components/screens/BosunDock";
import {
  COMPANION_LABEL,
  companionAnnouncement,
  mapAgentLoopStatus,
  mapTaskState,
  motionClass,
  type CompanionState,
} from "@/lib/companion";
import { TasksWorkspace } from "@/components/screens/TasksWorkspace";
import "@/styles/tokens.css";
import { axe } from "@/test/setup";

describe("companion state machine", () => {
  it("maps every agent-loop status to a real companion state", () => {
    expect(mapAgentLoopStatus("idle", true)).toBe("idle");
    expect(mapAgentLoopStatus("planning", true)).toBe("planning");
    expect(mapAgentLoopStatus("executing_tool", true)).toBe("executing");
    expect(mapAgentLoopStatus("awaiting_approval", true)).toBe("awaiting_approval");
    expect(mapAgentLoopStatus("completed", true)).toBe("completed");
    expect(mapAgentLoopStatus("failed", true)).toBe("failed");
    expect(mapAgentLoopStatus("cancelled", true)).toBe("cancelled");
  });

  it("offline wins over every runtime status — never fabricates execution", () => {
    for (const s of ["executing_tool", "awaiting_approval", "planning", "completed"]) {
      expect(mapAgentLoopStatus(s, false)).toBe("offline");
    }
    expect(mapAgentLoopStatus(null, true)).toBe("idle");
    expect(mapAgentLoopStatus("awaiting_steps", true)).toBe("unknown");
    expect(mapAgentLoopStatus(undefined, true)).toBe("idle");
  });

  it("maps all 16 TaskState enum values and rejects unknown strings", () => {
    const states = [
      "created", "context_loading", "planning", "planned", "plan_ready",
      "awaiting_approval", "running", "executing", "verifying", "paused",
      "blocked", "awaiting_retry", "timed_out", "completed", "failed", "cancelled",
    ];
    for (const s of states) {
      expect(mapTaskState(s, true)).toBe(s);
    }
    expect(mapTaskState("definitely_not_a_state", true)).toBe("unknown");
    expect(mapTaskState("running", false)).toBe("offline");
  });

  it("every state has a label and an announcement", () => {
    const all: CompanionState[] = [
      ...Object.keys(COMPANION_LABEL),
    ] as CompanionState[];
    for (const s of all) {
      expect(COMPANION_LABEL[s].length).toBeGreaterThan(0);
      expect(companionAnnouncement(s).length).toBeGreaterThan(0);
    }
  });

  it("gated and terminal states are statically calm — no busy motion classes", () => {
    expect(motionClass("awaiting_approval")).toBe("gate");
    expect(motionClass("plan_ready")).toBe("gate");
    expect(motionClass("completed")).toBe("done");
    expect(motionClass("failed")).toBe("fail");
    expect(motionClass("cancelled")).toBe("rest");
    expect(motionClass("offline")).toBe("off");
    expect(motionClass("executing")).toBe("run");
  });
});

describe("Bosun glyph", () => {
  it("renders an accessible status image with the state in its label", () => {
    render(<Bosun state="executing" />);
    const el = screen.getByTestId("bosun");
    expect(el).toHaveAttribute("role", "img");
    expect(el).toHaveAttribute("data-state", "executing");
    expect(el).toHaveAttribute("data-motion", "run");
    expect(el.getAttribute("aria-label")).toContain("executing");
  });

  it("surfaces raw status text for unknown states", () => {
    render(<Bosun state="unknown" rawStatus="awaiting_steps" />);
    expect(screen.getByTestId("bosun").getAttribute("aria-label")).toContain("awaiting_steps");
  });

  it("pip variant renders a status dot", () => {
    const { container } = render(<Bosun state="awaiting_approval" variant="pip" />);
    const el = container.querySelector(".bosun-pip");
    expect(el).toBeTruthy();
    expect(el).toHaveAttribute("data-state", "awaiting_approval");
  });

  it("animated=false freezes motion via data attribute", () => {
    render(<Bosun state="executing" animated={false} />);
    expect(screen.getByTestId("bosun")).toHaveAttribute("data-animated", "false");
  });

  it("fires one WAAPI acknowledgment pulse on state change — not on mount", () => {
    const animate = vi.fn();
    const proto = window.SVGElement?.prototype as unknown as { animate?: unknown } | undefined;
    const had = proto && "animate" in proto;
    const original = proto?.animate;
    if (proto) proto.animate = animate;
    try {
      const { rerender } = render(<Bosun state="idle" />);
      expect(animate).not.toHaveBeenCalled(); // mount is not a transition
      rerender(<Bosun state="executing" />);
      expect(animate).toHaveBeenCalledTimes(1);
      rerender(<Bosun state="executing" />);
      expect(animate).toHaveBeenCalledTimes(1); // same state: no re-fire
    } finally {
      if (proto) {
        if (had) proto.animate = original;
        else delete proto.animate;
      }
    }
  });

  it("does not fire the gesture when animated=false or variant=pip", () => {
    const animate = vi.fn();
    const proto = window.SVGElement?.prototype as unknown as { animate?: unknown } | undefined;
    const had = proto && "animate" in proto;
    const original = proto?.animate;
    if (proto) proto.animate = animate;
    try {
      const { rerender } = render(<Bosun state="idle" animated={false} />);
      rerender(<Bosun state="executing" animated={false} />);
      expect(animate).not.toHaveBeenCalled();
      rerender(<Bosun state="planning" variant="pip" />);
      expect(animate).not.toHaveBeenCalled();
    } finally {
      if (proto) {
        if (had) proto.animate = original;
        else delete proto.animate;
      }
    }
  });
});

describe("BosunAscii terminal variant", () => {
  it("renders a single-line glyph whose aperture carries the state", () => {
    expect(bosunAscii("executing")).toBe("┌─────┐ ═══●═══ └─────┘");
    expect(bosunAscii("awaiting_approval")).toBe("┌─────┐ ═══◉═══ └─────┘");
    expect(bosunAscii("completed")).toBe("┌─────┐ ═══✓═══ └─────┘");
    expect(bosunAscii("offline")).toBe("┌─────┐ ═══○═══ └─────┘");
  });

  it("component exposes state via data attributes and accessible label", () => {
    render(<BosunAscii state="failed" rawStatus={undefined} />);
    const el = screen.getByTestId("bosun-ascii");
    expect(el).toHaveAttribute("data-state", "failed");
    expect(el).toHaveAttribute("data-motion", "fail");
    expect(el.getAttribute("aria-label")).toContain("failed");
  });

  it("unknown state surfaces the raw status in the label", () => {
    render(<BosunAscii state="unknown" rawStatus="awaiting_steps" />);
    expect(screen.getByTestId("bosun-ascii").getAttribute("aria-label")).toContain("awaiting_steps");
  });
});

describe("BosunDock", () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it("shows label, toggles, and announces state changes via live region", async () => {
    const { rerender, container } = render(<BosunDock state="idle" />);
    expect(screen.getByTestId("bosun-label")).toHaveTextContent("Idle");
    expect(screen.getByTestId("bosun-live")).toHaveTextContent(/idle/i);

    rerender(<BosunDock state="awaiting_approval" />);
    await waitFor(() => {
      expect(screen.getByTestId("bosun-live")).toHaveTextContent(/awaiting your approval/i);
    });
    expect(await axe(container)).toHaveNoViolations();
  });

  it("does not re-announce when state is unchanged", () => {
    const { rerender } = render(<BosunDock state="executing" />);
    const first = screen.getByTestId("bosun-live").textContent;
    rerender(<BosunDock state="executing" />);
    expect(screen.getByTestId("bosun-live").textContent).toBe(first);
  });

  it("hide toggle persists and shows a restore affordance", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<BosunDock state="idle" />);
    await user.click(screen.getByRole("button", { name: /Hide assistant companion/i }));
    expect(screen.queryByTestId("bosun")).not.toBeInTheDocument();
    expect(window.localStorage.getItem("keelway.companion.visible")).toBe("false");

    // Remount honors persisted preference.
    rerender(<BosunDock state="idle" />);
    expect(screen.queryByTestId("bosun")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Show assistant companion/i }));
    expect(screen.getByTestId("bosun")).toBeInTheDocument();
  });

  it("Ask the assistant drafts into the governed composer — Bosun runs nothing", async () => {
    const onAsk = vi.fn();
    const user = userEvent.setup();
    render(<BosunDock state="idle" onAsk={onAsk} />);
    const input = screen.getByRole("textbox", { name: /Ask the assistant/i });
    await user.type(input, "What does awaiting approval mean?");
    await user.click(screen.getByRole("button", { name: "Draft" }));
    expect(onAsk).toHaveBeenCalledWith("What does awaiting approval mean?");
    expect(input).toHaveValue("");
    expect(screen.getByTestId("bosun-live")).toHaveTextContent(/governed composer/i);
  });

  it("no onAsk prop renders no composer — companion cannot reach a model", () => {
    render(<BosunDock state="idle" />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("animation toggle persists and reflects pressed state", async () => {
    const user = userEvent.setup();
    render(<BosunDock state="executing" />);
    const animBtn = screen.getByRole("button", { name: /Pause assistant animation/i });
    expect(animBtn).toHaveAttribute("aria-pressed", "true");
    await user.click(animBtn);
    expect(window.localStorage.getItem("keelway.companion.motion")).toBe("false");
    expect(screen.getByTestId("bosun")).toHaveAttribute("data-animated", "false");
  });
});

describe("TasksWorkspace companion integration", () => {
  const BASE_STATE = {
    task_id: "task-live-1",
    goal: "Audit CSP headers",
    status: "awaiting_steps",
    policy: "confirm_mutation",
    plan: [{ id: "s1", description: "Inspect", status: "pending", observation: null }],
    pending_approval: null,
    events_count: 0,
    recent_events: [],
  };

  function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it("shows Bosun dock reflecting the live run status honestly", async () => {
    const heldState = {
      ...BASE_STATE,
      status: "awaiting_approval",
      pending_approval: {
        task_id: "task-live-1",
        tool_name: "edit_file",
        arguments: { path: "core/main.py" },
        is_mutation: true,
      },
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.includes("/v1/agent/run")) {
        return jsonResponse({ task_id: "task-live-1", goal: "g", policy: "confirm_mutation", state: heldState });
      }
      return jsonResponse({ detail: "unmocked" }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<TasksWorkspace taskId="task-ui" taskTitle="UI task" />);
    const composer = screen.getByRole("textbox", { name: /Ask agent|Instruction|Composer/i });
    const user = userEvent.setup();
    await user.type(composer, "Audit CSP headers");
    fireEvent.keyDown(composer, { key: "Enter", metaKey: true });

    await waitFor(() => {
      expect(screen.getByTestId("bosun-dock")).toHaveAttribute("data-state", "awaiting_approval");
    });
    expect(screen.getByTestId("bosun-label")).toHaveTextContent("Awaiting your approval");
  });

  it("idle with no run shows dormant state — no fabricated execution", () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ detail: "unmocked" }, 404)));
    render(<TasksWorkspace taskId="task-ui" taskTitle="UI task" />);
    expect(screen.getByTestId("bosun-dock")).toHaveAttribute("data-state", "idle");
    expect(screen.getByTestId("bosun")).toHaveAttribute("data-motion", "rest");
  });

  it("unreachable runtime shows offline, not executing", () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({ detail: "unmocked" }, 404)));
    render(<TasksWorkspace taskId="task-ui" taskTitle="UI task" runtimeReachable={false} />);
    expect(screen.getByTestId("bosun-dock")).toHaveAttribute("data-state", "offline");
  });
});
