import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { SemanticBadge, type SemanticBadgeKind } from "@/components/ui/SemanticBadge";
import { VerdictBadge, type EvidenceVerdict } from "@/components/ui/VerdictBadge";
import { Button } from "@/components/ui/Button";
import {
  TaskQueueView,
  EMPTY_TASK_QUEUE_FILTERS,
} from "@/components/screens/TaskQueueView";
import { StepReceiptRow } from "@/components/screens/TaskTimeline";
import type { SidebarTaskItem, StepReceiptItem } from "@/lib/types";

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
