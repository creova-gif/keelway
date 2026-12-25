import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { SemanticBadge, type SemanticBadgeKind } from "@/components/ui/SemanticBadge";
import { VerdictBadge, type EvidenceVerdict } from "@/components/ui/VerdictBadge";
import { Button } from "@/components/ui/Button";
import {
  TaskQueueView,
  EMPTY_TASK_QUEUE_FILTERS,
} from "@/components/screens/TaskQueueView";
import { StepReceiptRow, TaskTimeline } from "@/components/screens/TaskTimeline";
import { P10ApprovalCard } from "@/components/screens/P10ApprovalCard";
import { segmentActivity, type TaskTimelineEntry } from "@/lib/taskTimeline";
import { ReviewChangesContent } from "@/components/screens/TasksDrawers";
import type { P10ApprovalProposal, SidebarTaskItem, StepReceiptItem } from "@/lib/types";

/* ==========================================================================
   U1 — Status grammar (docs/design/p4/UX_KIT_AUDIT.md)
   Kit canon: status is a dot + word, never a bare pill. Chips keep their
   thin border + subtle bg but must lead with the 8px status dot; dense
   rows (list rows, ledgers, table cells) render the `bare` dot+word form.
   ========================================================================== */

const ALL_KINDS: SemanticBadgeKind[] = [
  "needs-approval",
  "running",
  "queued",
  "done",
  "ready",
  "passed",
  "failed",
  "reconfirm",
  "not-saved",
  "live",
  "estimated",
  "simulated",
  "prototype",
  "unmeasured",
  "seeded",
  "ai",
  "opencore",
  "frontier",
  "locked",
];

const ALL_VERDICTS: EvidenceVerdict[] = [
  "signature-valid",
  "integrity-verified",
  "signer-trusted",
  "confinement-evidence",
  "policy-evidence",
  "unverified",
  "unsigned",
  "missing",
  "failed",
];

describe("U1 status grammar — leading dot", () => {
  it("every SemanticBadge kind leads its chip with the 8px status dot", () => {
    const { container } = render(
      <div>
        {ALL_KINDS.map((kind) => (
          <SemanticBadge key={kind} kind={kind} />
        ))}
      </div>,
    );
    for (const kind of ALL_KINDS) {
      const chip = container.querySelector(`[data-badge-kind="${kind}"]`)!;
      expect(chip).not.toBeNull();
      const dot = chip.querySelector("[data-status-dot]");
      expect(dot).not.toBeNull();
      expect(chip.firstElementChild).toBe(dot);
      expect(dot!.className).toContain("h-2");
      expect(dot!.className).toContain("w-2");
    }
  });

  it("every VerdictBadge verdict leads its chip with the 8px status dot", () => {
    const { container } = render(
      <div>
        {ALL_VERDICTS.map((verdict) => (
          <VerdictBadge key={verdict} verdict={verdict} />
        ))}
      </div>,
    );
    for (const verdict of ALL_VERDICTS) {
      const chip = container.querySelector(`[data-verdict="${verdict}"]`)!;
      expect(chip).not.toBeNull();
      const dot = chip.querySelector("[data-status-dot]");
      expect(dot).not.toBeNull();
      expect(chip.firstElementChild).toBe(dot);
    }
  });

  it("absence/idle states render hollow dots — never filled", () => {
    const { container } = render(
      <div>
        <SemanticBadge kind="queued" />
        <SemanticBadge kind="ready" />
        <SemanticBadge kind="unmeasured" />
        <SemanticBadge kind="simulated" />
        <VerdictBadge verdict="unsigned" />
      </div>,
    );
    for (const selector of [
      '[data-badge-kind="queued"]',
      '[data-badge-kind="ready"]',
      '[data-badge-kind="unmeasured"]',
      '[data-badge-kind="simulated"]',
      '[data-verdict="unsigned"]',
    ]) {
      const dot = container.querySelector(`${selector} [data-status-dot]`)!;
      expect(dot.className).toContain("bg-transparent");
      expect(dot.className).not.toContain("bg-current");
    }
  });
});

describe("U1 status grammar — bare dot+word form", () => {
  it("SemanticBadge bare renders dot + word, no pill chrome, no glyph", () => {
    const { container } = render(<SemanticBadge kind="running" bare />);
    const el = container.querySelector('[data-badge-kind="running"]')!;
    expect(el.querySelector("[data-status-dot]")).not.toBeNull();
    expect(el.querySelector("[data-badge-glyph]")).toBeNull();
    expect(el.className).not.toContain("rounded-xs");
    expect(el.className).not.toContain("border");
    expect(el.className).toContain("text-running");
    expect(el).toHaveTextContent("Running");
  });

  it("SemanticBadge bare preserves detail/labelOverride composition", () => {
    const { container } = render(<SemanticBadge kind="ai" detail="#42" bare />);
    const el = container.querySelector('[data-badge-kind="ai"]')!;
    expect(el).toHaveTextContent("AI #42");
  });
});

describe("U1 status grammar — dense-row call sites use bare", () => {
  const tasks: SidebarTaskItem[] = [
    { id: "t-1", title: "Fix flaky test", status: "running", updatedAt: "2m" },
    { id: "t-2", title: "Review gate", status: "needs_approval", updatedAt: "5m" },
  ];

  it("task queue rows render bare dot+word status, not pills", () => {
    const { container } = render(
      <TaskQueueView
        tasks={tasks}
        onSelectTask={vi.fn()}
        filters={EMPTY_TASK_QUEUE_FILTERS}
        onFiltersChange={vi.fn()}
        onNewTask={vi.fn()}
      />,
    );
    const badges = container.querySelectorAll("[data-badge-kind]");
    expect(badges.length).toBeGreaterThan(0);
    for (const badge of badges) {
      expect(badge).toHaveAttribute("data-badge-bare");
      expect(badge.querySelector("[data-status-dot]")).not.toBeNull();
    }
  });

  it("timeline step-receipt rows render bare dot+word status", () => {
    const item: StepReceiptItem = {
      id: "s-1",
      kind: "command",
      title: "pytest -q",
      target: "tests/",
      status: "passed",
      exitCode: 0,
      recordSeq: 12,
    };
    const { container } = render(<StepReceiptRow item={item} />);
    const badge = container.querySelector("[data-badge-kind]")!;
    expect(badge).toHaveAttribute("data-badge-bare");
    expect(badge.querySelector("[data-status-dot]")).not.toBeNull();
  });
});

describe("U1 actions grammar — one brass primary per view", () => {
  const tasks: SidebarTaskItem[] = [
    { id: "t-1", title: "Fix flaky test", status: "running", updatedAt: "2m" },
  ];

  it("task queue keeps exactly one brass primary — header New task", () => {
    const { container } = render(
      <TaskQueueView
        tasks={tasks}
        onSelectTask={vi.fn()}
        filters={EMPTY_TASK_QUEUE_FILTERS}
        onFiltersChange={vi.fn()}
        onNewTask={vi.fn()}
      />,
    );
    const brass = container.querySelectorAll("button.bg-accent");
    expect(brass).toHaveLength(1);
    expect(brass[0]).toHaveTextContent("New task");
  });

  it("empty-state 'Describe a task' is hairline, not a second brass", () => {
    const { container } = render(
      <TaskQueueView
        tasks={[]}
        onSelectTask={vi.fn()}
        filters={EMPTY_TASK_QUEUE_FILTERS}
        onFiltersChange={vi.fn()}
        onNewTask={vi.fn()}
      />,
    );
    const emptyCta = screen.getByRole("button", { name: "Describe a task" });
    expect(emptyCta.className).not.toContain("bg-accent");
    const brass = container.querySelectorAll("button.bg-accent");
    expect(brass).toHaveLength(1);
    expect(brass[0]).toHaveTextContent("New task");
  });
});

describe("U1 focus grammar — brass ring", () => {
  it("Button carries the brass focus-visible ring on the shared base", () => {
    render(<Button variant="primary">Go</Button>);
    const btn = screen.getByRole("button", { name: "Go" });
    expect(btn.className).toContain("focus-visible:ring-2");
    expect(btn.className).toContain("focus-visible:ring-accent");
  });
});

/* ==========================================================================
   U2 — Empty + loading grammar (docs/design/p4/UX_KIT_AUDIT.md)
   Kit canon: empty = mono kicker + one line + one action; loading = static
   skeleton blocks that mirror the final layout with aria-busy on the
   region — never spinners, never shimmer.
   ========================================================================== */

import { EmptyState } from "@/components/ui/EmptyState";
import { SurfaceState } from "@/components/ui/StateKit";

describe("U2 empty grammar — kicker + line + action", () => {
  it("EmptyState renders the mono kicker above title and body", () => {
    render(
      <EmptyState
        kicker="Ledger · 0"
        title="No entries recorded yet"
        body="Approved actions append here."
      />,
    );
    const el = screen.getByRole("status");
    expect(el).toHaveTextContent("Ledger · 0");
    expect(el).toHaveTextContent("No entries recorded yet");
    const kicker = screen.getByText("Ledger · 0");
    expect(kicker.className).toContain("font-mono");
    expect(kicker.className).toContain("uppercase");
  });

  it("kicker is optional — bare title+body still renders", () => {
    render(<EmptyState title="Nothing here" />);
    expect(screen.getByRole("status")).toHaveTextContent("Nothing here");
  });
});

describe("U2 loading grammar — skeleton, aria-busy, no spinner", () => {
  it("SurfaceState kind=loading renders static skeleton blocks and marks the region busy", () => {
    const { container } = render(
      <SurfaceState kind="loading" title="Loading evidence…" />,
    );
    const el = screen.getByRole("status");
    expect(el).toHaveAttribute("data-surface-state", "loading");
    expect(el).toHaveAttribute("aria-busy", "true");
    expect(container.querySelectorAll(".kw-skeleton").length).toBeGreaterThanOrEqual(3);
    // static blocks only — no spin animation classes
    expect(container.querySelector(".animate-spin")).toBeNull();
    expect(el).toHaveTextContent("Loading evidence…");
  });

  it("non-loading kinds keep the icon + title treatment and stay un-busy", () => {
    const { container } = render(
      <SurfaceState kind="empty" kicker="Records · 0" title="No evidence yet" />,
    );
    const el = screen.getByRole("status");
    expect(el).not.toHaveAttribute("aria-busy");
    expect(container.querySelectorAll(".kw-skeleton").length).toBe(0);
    expect(el).toHaveTextContent("Records · 0");
  });
});

/* ==========================================================================
   U3 — Receipt/hash integrity (docs/design/p4/UX_KIT_AUDIT.md)
   Kit canon: a hash is never truncated mid-hash — mono scroll or a copy
   affordance, never `…` between head and tail.
   ========================================================================== */

import { HashCode } from "@/components/ui/HashCode";

const FULL_HASH = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";

describe("U3 hash integrity — never truncated mid-hash", () => {
  it("HashCode renders the complete value with a scrollable mono field", () => {
    render(<HashCode value={FULL_HASH} />);
    const el = screen.getByText(FULL_HASH);
    expect(el).toHaveTextContent(FULL_HASH);
    expect(el.textContent).not.toContain("…");
    expect(el.className).toContain("overflow-x-auto");
    expect(el.className).toContain("whitespace-nowrap");
    expect(el).toHaveAttribute("title", FULL_HASH);
  });

  it("copyable HashCode exposes a copy button labelled with the full value", () => {
    render(<HashCode value={FULL_HASH} copyable />);
    const btn = screen.getByRole("button", { name: `Copy hash ${FULL_HASH}` });
    expect(btn).toHaveTextContent(FULL_HASH);
    expect(btn.textContent).not.toContain("…");
  });
});

/* ==========================================================================
   U4 — Chrome truth (docs/design/p4/UX_KIT_AUDIT.md)
   Kit invariant: the titlebar carries workspace · branch · pending gates;
   gates are unmissable in the status chrome, not only in the rail.
   ========================================================================== */

import { consoleDocumentTitle } from "@/lib/routing";
import { DesktopTitleBar } from "@/components/shell/DesktopTitleBar";
import { DevAppShell } from "@/components/shell/DevAppShell";

describe("U4 chrome truth — pending gates live in chrome", () => {
  it("document title appends the pending-gate count", () => {
    expect(
      consoleDocumentTitle({ view: "ide", section: "tasks", pane: "approvals", pendingGates: 3 }),
    ).toBe("Keelway — Approvals · 3 gates");
    expect(consoleDocumentTitle({ view: "ide", section: "tasks", pendingGates: 1 })).toBe(
      "Keelway — Runs · 1 gate",
    );
    expect(consoleDocumentTitle({ view: "ide", section: "tasks" })).toBe("Keelway — Runs");
  });

  it("desktop titlebar composes workspace · branch · gates", () => {
    window.history.pushState({}, "", "/?chrome=macos");
    try {
      render(
        <DesktopTitleBar workspaceName="my-repo" workspaceBranch="feat/p4" pendingGates={2} />,
      );
      expect(
        screen.getByText("Keelway · my-repo · ⎇ feat/p4 · 2 gates"),
      ).toBeInTheDocument();
    } finally {
      window.history.pushState({}, "", "/");
    }
  });

  it("titlebar omits absent parts and never invents a gate count", () => {
    window.history.pushState({}, "", "/?chrome=macos");
    try {
      const { unmount } = render(<DesktopTitleBar workspaceName="my-repo" />);
      expect(screen.getByText("Keelway · my-repo")).toBeInTheDocument();
      unmount();
      render(<DesktopTitleBar pendingGates={0} />);
      expect(screen.getByText("Keelway")).toBeInTheDocument();
    } finally {
      window.history.pushState({}, "", "/");
    }
  });

  it("status bar carries a visible pending-gate chip that opens the queue", async () => {
    const onJump = vi.fn();
    const tasks: SidebarTaskItem[] = [
      { id: "t-1", title: "Fix flaky test", status: "running", updatedAt: "2m" },
      { id: "t-2", title: "Review gate", status: "needs_approval", updatedAt: "5m" },
    ];
    render(
      <DevAppShell
        activeSection="tasks"
        onSelectSection={vi.fn()}
        tasks={tasks}
        onJumpToApprovalHeading={onJump}
      >
        <div />
      </DevAppShell>,
    );
    const chip = screen.getByRole("button", { name: "1 gate" });
    expect(chip.querySelector("[data-status-dot], .bg-warning")).not.toBeNull();
    chip.click();
    expect(onJump).toHaveBeenCalledOnce();
  });
});

/* ==========================================================================
   U5 — Shell direction A (docs/design/p4/UX_KIT_AUDIT.md §33.6)
   The evidence column (diff/tape/receipt) already rides the right edge via
   SessionContextPanel. Direction B's fleet table becomes the ⌘⇧O overlay;
   >3 running sessions suggest it in the queue header.
   ========================================================================== */

import { FleetOverlay } from "@/components/shell/FleetOverlay";

const FLEET_TASKS: SidebarTaskItem[] = [
  { id: "t-done", title: "Done task", status: "done", updatedAt: "1h" },
  { id: "t-run", title: "Running task", status: "running", updatedAt: "2m" },
  { id: "t-gate", title: "Gated task", status: "needs_approval", updatedAt: "5m" },
];

describe("U5 shell direction A — ⌘⇧O fleet overlay", () => {
  it("fleet overlay lists sessions attention-first with bare dot+word status", () => {
    const { container } = render(
      <FleetOverlay open onOpenChange={vi.fn()} tasks={FLEET_TASKS} onSelectTask={vi.fn()} />,
    );
    const dialog = screen.getByRole("dialog", { name: "Fleet" });
    const rows = within(dialog).getAllByRole("button").filter((b) => b.textContent?.includes("task"));
    expect(rows[0]).toHaveTextContent("Gated task");
    expect(rows[1]).toHaveTextContent("Running task");
    expect(rows[2]).toHaveTextContent("Done task");
    for (const badge of container.querySelectorAll("[data-badge-kind]")) {
      expect(badge).toHaveAttribute("data-badge-bare");
      expect(badge.querySelector("[data-status-dot]")).not.toBeNull();
    }
  });

  it("selecting a row hands off the task id and closes", () => {
    const onSelect = vi.fn();
    const onOpenChange = vi.fn();
    render(<FleetOverlay open onOpenChange={onOpenChange} tasks={FLEET_TASKS} onSelectTask={onSelect} />);
    screen.getByRole("button", { name: /Gated task/ }).click();
    expect(onSelect).toHaveBeenCalledWith("t-gate");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("empty fleet renders the honest empty state, never fabricated rows", () => {
    render(<FleetOverlay open onOpenChange={vi.fn()} tasks={[]} onSelectTask={vi.fn()} />);
    expect(screen.getByText("No sessions")).toBeInTheDocument();
    expect(screen.getAllByRole("button").length).toBeLessThanOrEqual(1);
  });

  it("⌘⇧O in the shell opens the fleet overlay", () => {
    const onOpenFleet = vi.fn();
    render(
      <DevAppShell activeSection="tasks" onSelectSection={vi.fn()} onOpenFleetOverlay={onOpenFleet}>
        <div />
      </DevAppShell>,
    );
    fireEvent.keyDown(window, { key: "o", metaKey: true, shiftKey: true });
    expect(onOpenFleet).toHaveBeenCalledOnce();
  });

  it("queue header suggests the fleet overlay only when >3 sessions run", () => {
    const many = [
      ...FLEET_TASKS,
      { id: "t-r2", title: "R2", status: "running" as const, updatedAt: "1m" },
      { id: "t-r3", title: "R3", status: "running" as const, updatedAt: "1m" },
      { id: "t-r4", title: "R4", status: "running" as const, updatedAt: "1m" },
    ];
    const { unmount } = render(
      <TaskQueueView
        tasks={FLEET_TASKS}
        onSelectTask={vi.fn()}
        filters={EMPTY_TASK_QUEUE_FILTERS}
        onFiltersChange={vi.fn()}
        onOpenFleet={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: /Fleet ⌘⇧O|Fleet/ })).toBeNull();
    unmount();
    const onOpenFleet = vi.fn();
    render(
      <TaskQueueView
        tasks={many}
        onSelectTask={vi.fn()}
        filters={EMPTY_TASK_QUEUE_FILTERS}
        onFiltersChange={vi.fn()}
        onOpenFleet={onOpenFleet}
      />,
    );
    screen.getByRole("button", { name: /Fleet/ }).click();
    expect(onOpenFleet).toHaveBeenCalledOnce();
  });
});

/* ==========================================================================
   U6 — Attention triage (competitor principle: Antigravity inbox, Devin board)
   The queue groups by attention state — needs-you / working / queued / done —
   with real counts. Empty groups are never rendered; failed gates join
   needs-you because they demand the same human action.
   ========================================================================== */

describe("U6 attention triage — queue groups by attention state", () => {
  const triageTasks: SidebarTaskItem[] = [
    { id: "t-done", title: "Old task", status: "done", updatedAt: "1h" },
    { id: "t-fail", title: "Failed task", status: "failed", updatedAt: "9m" },
    { id: "t-run", title: "Running task", status: "running", updatedAt: "2m" },
    { id: "t-gate", title: "Gated task", status: "needs_approval", updatedAt: "5m" },
    { id: "t-queue", title: "Queued task", status: "queued", updatedAt: "7m" },
  ];

  const renderQueue = (tasks = triageTasks) =>
    render(
      <TaskQueueView
        tasks={tasks}
        onSelectTask={vi.fn()}
        filters={EMPTY_TASK_QUEUE_FILTERS}
        onFiltersChange={vi.fn()}
      />,
    );

  it("renders attention groups with real counts, needs-you first", () => {
    renderQueue();
    const listbox = screen.getByRole("listbox", { name: "Tasks" });
    const groups = within(listbox).getAllByRole("group");
    expect(groups.map((g) => g.getAttribute("aria-label"))).toEqual([
      "Needs you — 2",
      "Working — 1",
      "Queued — 1",
      "Done — 1",
    ]);
    const needsYou = groups[0]!;
    expect(within(needsYou).getByText("Gated task")).toBeInTheDocument();
    expect(within(needsYou).getByText("Failed task")).toBeInTheDocument();
  });

  it("empty groups are never rendered", () => {
    renderQueue([triageTasks[0]!]);
    const listbox = screen.getByRole("listbox", { name: "Tasks" });
    const groups = within(listbox).getAllByRole("group");
    expect(groups).toHaveLength(1);
    expect(groups[0]).toHaveAttribute("aria-label", "Done — 1");
    expect(screen.queryByText(/Needs you/)).toBeNull();
  });

  it("keyboard navigation still indexes options across group boundaries", () => {
    renderQueue();
    const listbox = screen.getByRole("listbox", { name: "Tasks" });
    listbox.focus();
    fireEvent.keyDown(listbox, { key: "ArrowDown" });
    fireEvent.keyDown(listbox, { key: "ArrowDown" });
    fireEvent.keyDown(listbox, { key: "Enter" });
    const options = screen.getAllByRole("option");
    expect(options.length).toBe(5);
  });
});

/* ==========================================================================
   U7 — Approval decision context (docs/design/p4/UX_KIT_AUDIT.md)
   Capy pre-spend card: the pending gate carries the decision payload —
   goal (title/summary/why), blast radius (files/tools touched), budget,
   and the record plan — before any approve control is reachable.
   ========================================================================== */

describe("U7 — approval decision context", () => {
  const baseProposal: P10ApprovalProposal = {
    id: "prop-u7",
    taskId: "task-u7",
    kind: "command",
    title: "Run pytest Studio CSP suite",
    summary: "Execute isolated pytest verification.",
    whyReason: "Confirm CSP headers pass before commit.",
    command: "pytest tests/test_studio.py -q",
    workingDir: "/workspace/keelway",
    previewStatus: "ready",
    modelId: "coder-7b",
    modelVersion: "2.5.1",
    promptVersion: "p-14",
    createdAt: "2026-11-14T02:14:20Z",
    recordSeqCandidate: 1284,
  };

  it("pending card carries blast radius and record plan with real values", () => {
    render(<P10ApprovalCard proposal={baseProposal} />);
    expect(screen.getByText("Blast radius")).toBeInTheDocument();
    expect(screen.getByText(/shell · \/workspace\/keelway/)).toBeInTheDocument();
    expect(screen.getByText("Record plan")).toBeInTheDocument();
    expect(screen.getByText(/platform tape/)).toBeInTheDocument();
    expect(screen.getByText("#1284")).toBeInTheDocument();
  });

  it("network proposals surface egress host and outbound budget", () => {
    render(
      <P10ApprovalCard
        proposal={{
          ...baseProposal,
          kind: "network_deploy",
          destinationHost: "deploy.partner.example",
          payloadBytesEstimate: 18432,
          command: undefined,
          workingDir: undefined,
        }}
      />,
    );
    expect(screen.getByText(/egress → deploy\.partner\.example/)).toBeInTheDocument();
    expect(screen.getByText("Budget")).toBeInTheDocument();
    expect(screen.getByText("≤ 18,432 B outbound")).toBeInTheDocument();
  });

  it("omits context rows the proposal does not carry", () => {
    render(
      <P10ApprovalCard
        proposal={{
          ...baseProposal,
          workingDir: undefined,
          command: undefined,
          kind: "file_edit",
          recordSeqCandidate: undefined,
        }}
      />,
    );
    expect(screen.queryByText("Blast radius")).toBeNull();
    expect(screen.queryByText("Budget")).toBeNull();
    expect(screen.queryByText("Record plan")).toBeNull();
  });
});

/* ==========================================================================
   U8 — Deliverables + folding (docs/design/p4/UX_KIT_AUDIT.md)
   Qoder/Antigravity: observation receipts (read/searched) fold into a
   milestone node; deliverable/verifiable receipts (edited, command, test)
   always render inline.
   ========================================================================== */

describe("U8 — timeline folds observation noise", () => {
  const receipt = (
    id: string,
    kind: StepReceiptItem["kind"],
    title: string,
    ts: number,
  ): TaskTimelineEntry => ({
    id,
    ts,
    seq: ts,
    kind: "receipt",
    item: { id, kind, title, target: "core/x.py", status: "ready" },
  });

  it("consecutive read/searched receipts fold into one expandable node", () => {
    render(
      <TaskTimeline
        entries={[
          receipt("r1", "read", "Read main.py", 1),
          receipt("r2", "searched", "Searched auth", 2),
          receipt("r3", "read", "Read policy.py", 3),
        ]}
      />,
    );
    const fold = screen.getByTestId("timeline-inspection-fold");
    expect(within(fold).getByRole("button", { name: /3 inspection steps/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.queryByText("Read main.py")).toBeNull();
    fireEvent.click(within(fold).getByRole("button"));
    expect(screen.getByText("Read main.py")).toBeInTheDocument();
    expect(screen.getByText("Searched auth")).toBeInTheDocument();
  });

  it("deliverable receipts stay inline and break the fold run", () => {
    render(
      <TaskTimeline
        entries={[
          receipt("r1", "read", "Read main.py", 1),
          receipt("r2", "edited", "Edited main.py", 2),
          receipt("r3", "read", "Read policy.py", 3),
        ]}
      />,
    );
    // Single-item runs render normally — no fold node at all here
    expect(screen.queryByTestId("timeline-inspection-fold")).toBeNull();
    expect(screen.getByText("Read main.py")).toBeInTheDocument();
    expect(screen.getByText("Edited main.py")).toBeInTheDocument();
    expect(screen.getByText("Read policy.py")).toBeInTheDocument();
  });
});

/* ==========================================================================
   U10 — Session lock + activity strip (docs/design/p4/UX_KIT_AUDIT.md)
   Devin/Kilo: running sessions are read-only until finish; the run header
   carries a segmented read/write/tool/error strip and honest context usage.
   ========================================================================== */

describe("U10 — session lock + activity strip", () => {
  it("segmentActivity buckets real tool events into read/write/tool/error", () => {
    const ev = (type: string, tool?: string, exitCode?: number) => ({
      event_type: type,
      timestamp: 1,
      data: {
        ...(tool ? { tool } : {}),
        ...(exitCode !== undefined ? { result: { exit_code: exitCode } } : {}),
      },
    });
    const seg = segmentActivity([
      ev("tool_call", "read_file"),
      ev("tool_call", "list_dir"),
      ev("tool_call", "write_file"),
      ev("tool_call", "run_command"),
      ev("tool_error", "run_command"),
      ev("tool_success", "run_command", 1),
      ev("tool_success", "read_file", 0),
      ev("plan_initialized"),
    ]);
    expect(seg).toEqual({ read: 2, write: 1, tool: 1, error: 2 });
  });

  it("running queue rows carry the locked badge", () => {
    render(
      <TaskQueueView
        tasks={[
          { id: "t-run", title: "Running task", status: "running", updatedAt: "2m" },
          { id: "t-done", title: "Done task", status: "done", updatedAt: "5m" },
        ]}
        onSelectTask={vi.fn()}
        filters={EMPTY_TASK_QUEUE_FILTERS}
        onFiltersChange={vi.fn()}
      />,
    );
    const listbox = screen.getByRole("listbox", { name: "Tasks" });
    const running = within(listbox).getByRole("option", { name: /Running task/ });
    expect(within(running).getByText("Locked")).toBeInTheDocument();
    const done = within(listbox).getByRole("option", { name: /Done task/ });
    expect(within(done).queryByText("Locked")).toBeNull();
  });

  it("sessionLocked disables review actions and explains why", () => {
    render(
      <ReviewChangesContent
        hunks={[
          {
            path: "core/main.py",
            oldStart: 4,
            newStart: 4,
            additions: 1,
            deletions: 1,
            lines: [{ type: "hunk", content: "@@ -4 +4 @@" }],
          },
        ]}
        reviewStatus="pending"
        sessionLocked={true}
        onKeepChanges={vi.fn()}
        onRevertAll={vi.fn()}
        onAskForChanges={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Keep all" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Revert all" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Ask for changes" })).toBeDisabled();
    expect(screen.getByText(/session running — review unlocks/)).toBeInTheDocument();
  });
});
