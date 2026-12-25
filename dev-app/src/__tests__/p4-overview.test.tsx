import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  HomeOverviewView,
  type HomeOverviewViewProps,
} from "@/components/screens/HomeOverviewView";
import type { EgressTelemetryState, SidebarTaskItem } from "@/lib/types";
import type { LifecycleAgentItem } from "@/lib/platformData";

/* ==========================================================================
   P4 T5 — Overview destination & verification health
   --------------------------------------------------------------------------
   - Attention items deep-link to console destinations (approvals), never to
     frozen views ("security"/"agents" render a restricted state).
   - Every stat card deep-links to its owning destination; Record ledger
     carries `?seq=N` via onOpenEvidenceSeq when a real seq exists.
   - Verification health is honest: checking / unverified / unreachable are
     never rendered as ok.
   ========================================================================== */

const EGRESS: EgressTelemetryState = {
  mode: "unmeasured",
  cloudCallsCount: 0,
  bytesSent: null,
  airGapLocked: false,
  endpoints: [],
};

function makeTask(overrides: Partial<SidebarTaskItem> = {}): SidebarTaskItem {
  return {
    id: "task-1",
    title: "Hold at P-10",
    status: "needs_approval",
    updatedAt: "2m ago",
    ...overrides,
  };
}

function makeAgent(overrides: Partial<LifecycleAgentItem> = {}): LifecycleAgentItem {
  return {
    id: "agent-1",
    name: "sentry",
    roleTitle: "Sentry",
    plainSummary: "Waits for a human decision before running tools.",
    stage: "3. Tracking",
    defaultModel: "keelway-core:7b",
    tools: ["read_file"],
    requiresP10: true,
    promptVersion: "p-14",
    status: "needs_approval",
    ...overrides,
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

interface FetchOverrides {
  verifierStatus?: Record<string, unknown> | "reject";
  merkleVerified?: boolean;
}

function stubOverviewFetch(overrides: FetchOverrides = {}) {
  const fn = vi.fn(async (input: RequestInfo | URL) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith("/v1/console/evidence/status")) {
      if (overrides.verifierStatus === "reject") throw new Error("connection refused");
      return json(
        overrides.verifierStatus ?? {
          verifier_available: true,
          trust_configured: true,
          pinned_orgs: ["acme"],
        },
      );
    }
    if (url.startsWith("/v1/audit/merkle/proof/")) {
      return json({
        seq: Number(url.split("/").pop()),
        leaf_hash: "ab".repeat(32),
        merkle_root: "cd".repeat(32),
        siblings: [],
        verified: overrides.merkleVerified ?? true,
      });
    }
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

function renderOverview(overrides: Partial<HomeOverviewViewProps> = {}) {
  const props: HomeOverviewViewProps = {
    tasks: [],
    agents: [],
    egress: EGRESS,
    driftedRulesCount: 0,
    pendingApprovalCount: 0,
    recordSeqLatest: 0,
    platformHydration: "live",
    workspaceBranch: "main",
    activeModelLabel: "coder-7b",
    onOpenDestination: vi.fn(),
    onOpenEvidenceSeq: vi.fn(),
    onNewTask: vi.fn(),
    onSetupWorkspace: vi.fn(),
    onOpenSession: vi.fn(),
    ...overrides,
  };
  render(<HomeOverviewView {...props} />);
  return props;
}

function attentionList() {
  const heading = screen.getByText(/^Attention required/);
  const section = heading.closest("section");
  if (!section) throw new Error("attention section not found");
  return within(section);
}

function healthRegion() {
  return within(screen.getByRole("region", { name: /verification health/i }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("T5 Overview — attention items deep-link to destinations, not frozen views", () => {
  it("drifted approval rules route to the Approvals destination", async () => {
    const user = userEvent.setup();
    stubOverviewFetch();
    const props = renderOverview({ driftedRulesCount: 2 });

    const item = attentionList()
      .getByText(/drifted from the active prompt version/)
      .closest("li");
    expect(item).not.toBeNull();
    await user.click(within(item as HTMLElement).getByRole("button", { name: /review/i }));

    expect(props.onOpenDestination).toHaveBeenCalledWith("approvals");
    expect(props.onOpenDestination).toHaveBeenCalledTimes(1);
    expect(props.onOpenEvidenceSeq).not.toHaveBeenCalled();
  });

  it("a P-10-holding agent routes to the Approvals destination", async () => {
    const user = userEvent.setup();
    stubOverviewFetch();
    const props = renderOverview({ agents: [makeAgent()] });

    const item = attentionList()
      .getByText(/holding at a P-10 checkpoint/)
      .closest("li");
    expect(item).not.toBeNull();
    await user.click(within(item as HTMLElement).getByRole("button", { name: /review/i }));

    expect(props.onOpenDestination).toHaveBeenCalledWith("approvals");
    expect(props.onOpenDestination).toHaveBeenCalledTimes(1);
  });

  it("in-flight gate tasks still route through onOpenSession (runs destination)", async () => {
    const user = userEvent.setup();
    stubOverviewFetch();
    const props = renderOverview({ tasks: [makeTask({ id: "task-9", title: "Sealed diff" })] });

    const item = attentionList()
      .getByText(/Sealed diff/)
      .closest("li");
    await user.click(within(item as HTMLElement).getByRole("button", { name: /review/i }));
    expect(props.onOpenSession).toHaveBeenCalledWith("task-9");
    expect(props.onOpenDestination).not.toHaveBeenCalled();
  });
});

describe("T5 Overview — stat strip deep-links", () => {
  it("record ledger stat deep-links to Evidence with the real seq", async () => {
    const user = userEvent.setup();
    stubOverviewFetch();
    const props = renderOverview({ recordSeqLatest: 42 });

    await user.click(screen.getByRole("button", { name: /record ledger/i }));
    expect(props.onOpenEvidenceSeq).toHaveBeenCalledWith(42);
    expect(props.onOpenDestination).not.toHaveBeenCalled();
  });

  it("empty record ledger falls back to the plain Evidence destination", async () => {
    const user = userEvent.setup();
    stubOverviewFetch();
    const props = renderOverview({ recordSeqLatest: 0 });

    await user.click(screen.getByRole("button", { name: /record ledger/i }));
    expect(props.onOpenDestination).toHaveBeenCalledWith("evidence");
    expect(props.onOpenEvidenceSeq).not.toHaveBeenCalled();
  });

  it("gates awaiting → approvals; egress posture & agents registered → environment", async () => {
    const user = userEvent.setup();
    stubOverviewFetch();
    const props = renderOverview({
      pendingApprovalCount: 3,
      agents: [makeAgent({ id: "a1" }), makeAgent({ id: "a2", name: "pilot" })],
    });

    await user.click(screen.getByRole("button", { name: /gates awaiting/i }));
    expect(props.onOpenDestination).toHaveBeenLastCalledWith("approvals");

    await user.click(screen.getByRole("button", { name: /egress posture/i }));
    expect(props.onOpenDestination).toHaveBeenLastCalledWith("environment");

    await user.click(screen.getByRole("button", { name: /agents registered/i }));
    expect(props.onOpenDestination).toHaveBeenLastCalledWith("environment");
  });
});

describe("T5 Overview — verification health", () => {
  it("available verifier with pinned orgs renders an ok row that links to Evidence", async () => {
    const user = userEvent.setup();
    stubOverviewFetch({
      verifierStatus: {
        verifier_available: true,
        trust_configured: true,
        pinned_orgs: ["acme", "globex"],
      },
    });
    const props = renderOverview();

    await healthRegion().findByText("Verifier available · 2 orgs pinned");

    await user.click(
      healthRegion().getByRole("button", { name: /evidence verifier/i }),
    );
    expect(props.onOpenDestination).toHaveBeenCalledWith("evidence");
  });

  it("verifier present but signer trust unconfigured renders an honest warn row", async () => {
    stubOverviewFetch({
      verifierStatus: {
        verifier_available: true,
        trust_configured: false,
        pinned_orgs: [],
      },
    });
    renderOverview();

    const chip = await healthRegion().findByText("Signer trust not configured");
    expect(chip.closest("[data-verdict]")).toHaveAttribute("data-verdict", "unverified");
  });

  it("verifier status fetch failure renders an unreachable row, never ok", async () => {
    stubOverviewFetch({ verifierStatus: "reject" });
    renderOverview();

    const chip = await healthRegion().findByText("Status unreachable");
    expect(chip.closest("[data-verdict]")).toHaveAttribute("data-verdict", "unverified");
    // Nothing in the strip may claim a verified/available posture.
    expect(healthRegion().queryByText(/^verified/i)).toBeNull();
    expect(healthRegion().queryByText(/verifier available/i)).toBeNull();
  });

  it("audit tape row reflects the merkle proof and deep-links to Evidence seq", async () => {
    const user = userEvent.setup();
    stubOverviewFetch({ merkleVerified: true });
    const props = renderOverview({ recordSeqLatest: 77 });

    const chip = await healthRegion().findByText("Verified · seq 77");
    expect(chip.closest("[data-verdict]")).toHaveAttribute(
      "data-verdict",
      "integrity-verified",
    );

    await user.click(healthRegion().getByRole("button", { name: /audit tape/i }));
    expect(props.onOpenEvidenceSeq).toHaveBeenCalledWith(77);
  });

  it("unverified tape never borrows the ok tone", async () => {
    stubOverviewFetch({ merkleVerified: false });
    renderOverview({ recordSeqLatest: 77 });

    const chip = await healthRegion().findByText("Unverified · seq 77");
    expect(chip.closest("[data-verdict]")).toHaveAttribute("data-verdict", "failed");
  });
});
