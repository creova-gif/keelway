import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DataTable } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { CodeBlock } from "@/components/ui/CodeBlock";
import { DiffView } from "@/components/ui/DiffView";
import { TimelineView } from "@/components/ui/TimelineView";
import { SurfaceState, type SurfaceStateKind } from "@/components/ui/StateKit";
import { RoleBadge } from "@/components/ui/RoleBadge";
import { VerdictBadge, type EvidenceVerdict } from "@/components/ui/VerdictBadge";
import { FormActions, FormField, FormSection } from "@/components/ui/FormKit";
import type { FileDiffHunk } from "@/lib/types";

/* ================================ DataTable ============================== */

interface ExecRow {
  id: string;
  command: string;
  exitCode: number;
}

const EXEC_COLUMNS = [
  { key: "id" as const, header: "ID", mono: true },
  { key: "command" as const, header: "Command" },
  { key: "exitCode" as const, header: "Exit", align: "right" as const, mono: true },
];

const EXEC_ROWS: ExecRow[] = [
  { id: "r-1", command: "pytest -q", exitCode: 0 },
  { id: "r-2", command: "lint", exitCode: 1 },
];

describe("DataTable", () => {
  it("renders headers and typed rows with th scope", () => {
    render(<DataTable columns={EXEC_COLUMNS} rows={EXEC_ROWS} rowKey="id" />);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Command" })).toBeInTheDocument();
    expect(screen.getByText("pytest -q")).toBeInTheDocument();
    expect(screen.getByText("r-2")).toBeInTheDocument();
  });

  it("renders the empty state when rows are empty", () => {
    render(
      <DataTable
        columns={EXEC_COLUMNS}
        rows={[]}
        rowKey="id"
        empty={<p>Nothing executed yet</p>}
      />,
    );
    expect(screen.getByText("Nothing executed yet")).toBeInTheDocument();
    expect(screen.queryByText("pytest -q")).not.toBeInTheDocument();
  });

  it("renders skeleton rows and marks the table busy while loading", () => {
    const { container } = render(
      <DataTable columns={EXEC_COLUMNS} rows={EXEC_ROWS} rowKey="id" loading />,
    );
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    expect(container.querySelectorAll("[data-skeleton-row]").length).toBeGreaterThan(0);
    expect(screen.queryByText("pytest -q")).not.toBeInTheDocument();
  });

  it("renders the failed banner with a retry slot", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(
      <DataTable
        columns={EXEC_COLUMNS}
        rows={EXEC_ROWS}
        rowKey="id"
        failed="Runner unreachable — sandbox socket refused."
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Runner unreachable");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("invokes onRowClick for pointer and keyboard activation", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(
      <DataTable columns={EXEC_COLUMNS} rows={EXEC_ROWS} rowKey="id" onRowClick={onRowClick} />,
    );
    await user.click(screen.getByText("pytest -q"));
    expect(onRowClick).toHaveBeenCalledWith(EXEC_ROWS[0]);

    const row = screen.getByText("lint").closest("tr")!;
    fireEvent.keyDown(row, { key: "Enter" });
    expect(onRowClick).toHaveBeenCalledWith(EXEC_ROWS[1]);
  });
});

/* ================================ StateKit =============================== */

describe("SurfaceState", () => {
  const cases: Array<{ kind: SurfaceStateKind; role: "status" | "alert" }> = [
    { kind: "loading", role: "status" },
    { kind: "empty", role: "status" },
    { kind: "recovering", role: "status" },
    { kind: "failed", role: "alert" },
    { kind: "restricted", role: "alert" },
    { kind: "disconnected", role: "alert" },
  ];

  for (const { kind, role } of cases) {
    it(`kind="${kind}" renders title with role="${role}"`, () => {
      render(<SurfaceState kind={kind} title={`state-${kind}`} body="context" />);
      const el = screen.getByRole(role);
      expect(el).toHaveAttribute("data-surface-state", kind);
      expect(el).toHaveTextContent(`state-${kind}`);
      expect(el).toHaveTextContent("context");
    });
  }

  it("renders the retry action and wires onRetry", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    render(<SurfaceState kind="failed" title="Fetch failed" onRetry={onRetry} />);
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

/* ================================= Drawer ================================ */

describe("Drawer", () => {
  it("renders a labelled dialog with title and close control", () => {
    render(
      <Drawer open onOpenChange={vi.fn()} title="Run inspector">
        <p>panel body</p>
      </Drawer>,
    );
    expect(screen.getByRole("dialog", { name: "Run inspector" })).toBeInTheDocument();
    expect(screen.getByText("panel body")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close drawer" })).toBeInTheDocument();
  });

  it("close button requests close via onOpenChange(false)", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Drawer open onOpenChange={onOpenChange} title="Run inspector">
        <p>panel body</p>
      </Drawer>,
    );
    await user.click(screen.getByRole("button", { name: "Close drawer" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("Escape requests close via onOpenChange(false)", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Drawer open onOpenChange={onOpenChange} title="Run inspector">
        <p>panel body</p>
      </Drawer>,
    );
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("renders nothing when closed", () => {
    render(
      <Drawer open={false} onOpenChange={vi.fn()} title="Run inspector">
        <p>panel body</p>
      </Drawer>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("panel body")).not.toBeInTheDocument();
  });
});

/* ================================ CodeBlock ============================== */

describe("CodeBlock", () => {
  it("renders the code payload with language chip and copy button", () => {
    render(<CodeBlock code="echo hello" language="bash" path="scripts/run.sh" />);
    expect(screen.getByText("echo hello")).toBeInTheDocument();
    expect(screen.getByText("bash")).toBeInTheDocument();
    expect(screen.getByText("scripts/run.sh")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy code" })).toBeInTheDocument();
  });

  it("copy writes to the clipboard and reports the outcome", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<CodeBlock code="echo hello" />);
    await user.click(screen.getByRole("button", { name: "Copy code" }));
    expect(writeText).toHaveBeenCalledWith("echo hello");
    expect(await screen.findByText("Copied")).toBeInTheDocument();
  });
});

/* ================================ DiffView =============================== */

const HUNKS: FileDiffHunk[] = [
  {
    path: "core/router.py",
    oldStart: 10,
    newStart: 10,
    additions: 2,
    deletions: 1,
    lines: [
      { type: "context", oldLine: 10, newLine: 10, content: "def route():" },
      { type: "del", oldLine: 11, content: "    return old()" },
      { type: "add", newLine: 11, content: "    return new()" },
      { type: "add", newLine: 12, content: "    audit()" },
    ],
  },
];

describe("DiffView", () => {
  it("renders path header with +adds/-dels counts and colored lines", () => {
    render(<DiffView hunks={HUNKS} />);
    expect(screen.getByText("core/router.py")).toBeInTheDocument();
    expect(screen.getByText("+2")).toBeInTheDocument();
    expect(screen.getByText("-1")).toBeInTheDocument();
    expect(screen.getByText(/\+\s+return new\(\)/)).toBeInTheDocument();
    expect(screen.getByText(/-\s+return old\(\)/)).toBeInTheDocument();
  });

  it("renders the empty state when no hunks exist", () => {
    render(<DiffView hunks={[]} />);
    expect(screen.getByRole("status")).toHaveTextContent("No changes.");
  });
});

/* =============================== TimelineView ============================ */

describe("TimelineView", () => {
  it("renders mono tape rows with timestamp gutter and tag", () => {
    render(
      <TimelineView
        events={[
          { id: "e1", timeLabel: "09:41", tag: "plan", text: "4 steps planned" },
          { id: "e2", timeLabel: null, tag: "p10.held", text: "git push", tone: "warning" },
        ]}
      />,
    );
    expect(screen.getByText("09:41")).toBeInTheDocument();
    expect(screen.getByText("plan")).toBeInTheDocument();
    expect(screen.getByText("4 steps planned")).toBeInTheDocument();
    expect(screen.getByText("p10.held")).toBeInTheDocument();
    expect(screen.getByText("git push")).toBeInTheDocument();
  });

  it("renders the empty state when no events exist", () => {
    render(<TimelineView events={[]} empty={<p>Tape is empty</p>} />);
    expect(screen.getByRole("status")).toHaveTextContent("Tape is empty");
  });
});

/* ================================ RoleBadge ============================== */

describe("RoleBadge", () => {
  it("renders the three console personas", () => {
    render(
      <div>
        <RoleBadge role="engineer" />
        <RoleBadge role="security-approver" />
        <RoleBadge role="infra-operator" />
      </div>,
    );
    expect(screen.getByText("Engineer")).toBeInTheDocument();
    expect(screen.getByText("Security approver")).toBeInTheDocument();
    expect(screen.getByText("Infra operator")).toBeInTheDocument();
  });

  it("renders RBAC roles with a data-role marker", () => {
    const { container } = render(<RoleBadge role="viewer" />);
    expect(screen.getByText("Viewer")).toBeInTheDocument();
    expect(container.querySelector('[data-role="viewer"]')).toBeInTheDocument();
  });

  it("renders the server-auth-only roles", () => {
    render(
      <div>
        <RoleBadge role="auditor" />
        <RoleBadge role="phone" />
      </div>,
    );
    expect(screen.getByText("Auditor")).toBeInTheDocument();
    expect(screen.getByText("Phone")).toBeInTheDocument();
  });
});

/* =============================== VerdictBadge ============================ */

describe("VerdictBadge", () => {
  const ALL: EvidenceVerdict[] = [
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

  it("renders a distinct label for every verdict", () => {
    render(
      <div>
        {ALL.map((v) => (
          <VerdictBadge key={v} verdict={v} />
        ))}
      </div>,
    );
    expect(screen.getByText("Signature valid")).toBeInTheDocument();
    expect(screen.getByText("Integrity verified")).toBeInTheDocument();
    expect(screen.getByText("Signer trusted")).toBeInTheDocument();
    expect(screen.getByText("Confinement evidence")).toBeInTheDocument();
    expect(screen.getByText("Policy evidence")).toBeInTheDocument();
    expect(screen.getByText("Unverified")).toBeInTheDocument();
    expect(screen.getByText("Unsigned")).toBeInTheDocument();
    expect(screen.getByText("Missing")).toBeInTheDocument();
    expect(screen.getByText("Verification failed")).toBeInTheDocument();
  });

  it("missing renders hollow/dashed and never borrows verified tones", () => {
    const { container } = render(<VerdictBadge verdict="missing" />);
    const chip = container.querySelector('[data-verdict="missing"]')!;
    expect(chip.className).toContain("border-dashed");
    expect(chip.className).toContain("bg-transparent");
    expect(chip.className).not.toContain("accent");
    expect(chip.className).not.toContain("text-ok");
    expect(chip.className).not.toContain("bg-ok");
  });

  it("verified-class verdicts carry the accent tone", () => {
    const { container } = render(<VerdictBadge verdict="signature-valid" />);
    const chip = container.querySelector('[data-verdict="signature-valid"]')!;
    expect(chip.className).toContain("text-accent");
  });

  it("failed carries the danger tone", () => {
    const { container } = render(<VerdictBadge verdict="failed" />);
    const chip = container.querySelector('[data-verdict="failed"]')!;
    expect(chip.className).toContain("text-danger");
  });

  it("leads with an 8px status dot in chip form (kit: status = dot + word)", () => {
    const { container } = render(<VerdictBadge verdict="signature-valid" />);
    const chip = container.querySelector('[data-verdict="signature-valid"]')!;
    const dot = chip.querySelector("[data-status-dot]");
    expect(dot).not.toBeNull();
    expect(chip.firstElementChild).toBe(dot);
    expect(dot!.className).toContain("h-2");
    expect(dot!.className).toContain("w-2");
    expect(dot!.className).toContain("rounded-full");
  });

  it("missing renders a dashed hollow dot matching the dashed hollow chip", () => {
    const { container } = render(<VerdictBadge verdict="missing" />);
    const dot = container.querySelector('[data-verdict="missing"] [data-status-dot]')!;
    expect(dot.className).toContain("border-dashed");
    expect(dot.className).toContain("bg-transparent");
  });

  it("bare renders dot + word with no pill chrome and no glyph (dense rows)", () => {
    const { container } = render(<VerdictBadge verdict="failed" labelOverride="failed" bare />);
    const el = container.querySelector('[data-verdict="failed"]')!;
    expect(el.className).not.toContain("rounded-xs");
    expect(el.className).not.toContain("px-1.5");
    expect(el.className).not.toContain("border ");
    expect(el.querySelector("[data-status-dot]")).not.toBeNull();
    expect(el).toHaveTextContent("failed");
  });
});

/* ================================= FormKit =============================== */

describe("FormKit", () => {
  it("FormField wires label + hint via aria-describedby", () => {
    render(
      <FormField label="Tenant key" hint="Shown once at mint time.">
        <input type="text" />
      </FormField>,
    );
    const input = screen.getByLabelText("Tenant key");
    const hint = screen.getByText("Shown once at mint time.");
    expect(input).toHaveAttribute("aria-describedby", hint.id);
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("FormField wires error via aria-invalid + role=alert", () => {
    render(
      <FormField label="Tenant key" error="Key label is required.">
        <input type="text" />
      </FormField>,
    );
    const input = screen.getByLabelText("Tenant key");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Key label is required.");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input.getAttribute("aria-describedby")).toContain(alert.id);
  });

  it("FormField supports render-prop controls", () => {
    render(
      <FormField label="Scope" hint="Least privilege only.">
        {(ctl) => <input type="text" {...ctl} />}
      </FormField>,
    );
    const input = screen.getByLabelText("Scope");
    const hint = screen.getByText("Least privilege only.");
    expect(input).toHaveAttribute("aria-describedby", hint.id);
  });

  it("FormSection groups children under a legend title", () => {
    render(
      <FormSection title="Routing policy" description="Where requests may egress.">
        <FormField label="Zone">
          <input type="text" />
        </FormField>
      </FormSection>,
    );
    expect(screen.getByText("Routing policy")).toBeInTheDocument();
    expect(screen.getByText("Where requests may egress.")).toBeInTheDocument();
    expect(screen.getByLabelText("Zone")).toBeInTheDocument();
  });

  it("FormActions renders primary + cancel and wires callbacks", async () => {
    const user = userEvent.setup();
    const onPrimary = vi.fn();
    const onCancel = vi.fn();
    render(
      <FormActions
        primaryLabel="Apply policy"
        onPrimary={onPrimary}
        onCancel={onCancel}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Apply policy" }));
    expect(onPrimary).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
