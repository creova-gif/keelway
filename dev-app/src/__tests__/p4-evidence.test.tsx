import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EvidenceWorkspace } from "@/components/screens/EvidenceWorkspace";

/* REAL artifacts — produced by pkgs/keelway-evidence itself (produce_bundle +
 * verify_bundle over a genuine ed25519 keypair), never hand-fabricated.
 * See tests/test_console_evidence_routes.py for the same ladder server-side. */
import validBundle from "./fixtures/evidence/valid-bundle.json";
import validVerify from "./fixtures/evidence/valid-bundle-verify.json";
import tamperedBundle from "./fixtures/evidence/tampered-bundle.json";
import tamperedVerify from "./fixtures/evidence/tampered-verify.json";
import wrongSignerBundle from "./fixtures/evidence/wrong-signer-bundle.json";
import wrongSignerVerify from "./fixtures/evidence/wrong-signer-verify.json";
import unpinnedVerify from "./fixtures/evidence/unpinned-verify.json";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const OK_STATUS = { verifier_available: true, trust_configured: true, pinned_orgs: ["test-org"] };
const OWNER_WHOAMI = {
  actor: "justin",
  role: "owner",
  permissions: ["view_audit_logs", "export_datasets", "manage_keys"],
};

interface HandlerOverrides {
  status?: Record<string, unknown> | "reject" | "forbidden";
  verify?: Record<string, unknown> | "reject";
  tape?: unknown[] | "forbidden" | "error";
  chain?: Record<string, unknown>;
  whoami?: Record<string, unknown>;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockEvidenceFetch(overrides: HandlerOverrides = {}) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith("/v1/console/evidence/status")) {
      if (overrides.status === "reject") throw new Error("connection refused");
      if (overrides.status === "forbidden") {
        return json({ detail: "Role 'phone' lacks permission 'view_audit_logs'." }, 403);
      }
      return json(overrides.status ?? OK_STATUS);
    }
    if (url.startsWith("/v1/console/evidence/verify")) {
      if (overrides.verify === "reject") throw new Error("connection refused");
      return json(overrides.verify ?? validVerify);
    }
    if (url.startsWith("/v1/audit/verify")) {
      return json(overrides.chain ?? { valid: true, entries: 3, head: "aa" });
    }
    if (url.startsWith("/v1/audit/merkle/root")) {
      return json({ merkle_root: "cd".repeat(32), total_events: 3, tip_hash: "ef" });
    }
    if (url.startsWith("/v1/audit")) {
      if (overrides.tape === "forbidden") {
        return json({ detail: "Role 'engineer' lacks permission 'view_audit_logs'." }, 403);
      }
      if (overrides.tape === "error") return new Response("boom", { status: 500 });
      return json(overrides.tape ?? []);
    }
    if (url.startsWith("/v1/auth/whoami")) {
      return json(overrides.whoami ?? OWNER_WHOAMI);
    }
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const TAPE_ENTRY = {
  seq: 1283,
  timestamp: "2026-12-22T09:12:44Z",
  actor: "justin",
  role: "owner",
  action: "execute_agent",
  resource: "POST /v1/agent/run",
  allowed: true,
  prev_hash: "aa".repeat(32),
  entry_hash: "bb".repeat(32),
};

/** File.prototype.text() is missing under some jsdom versions — polyfill once. */
function fileOf(payload: unknown, name = "bundle.json"): File {
  const text = JSON.stringify(payload);
  const file = new File([text], name, { type: "application/json" });
  if (typeof file.text !== "function") {
    Object.defineProperty(file, "text", { value: () => Promise.resolve(text) });
  }
  return file;
}

async function importBundle(bundle: unknown, name = "bundle.json") {
  const input = screen.getByLabelText("Import evidence bundle file");
  fireEvent.change(input, { target: { files: [fileOf(bundle, name)] } });
  await waitFor(() => expect(screen.queryByText("No evidence yet")).not.toBeInTheDocument());
}

function ladderRows() {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-ladder-step]"));
}

describe("EvidenceWorkspace — P4 T3 flagship evidence surface", () => {
  it("imports a genuine signed bundle and renders PASSED with a full-green ladder", async () => {
    mockEvidenceFetch();
    render(<EvidenceWorkspace />);
    await screen.findByText(/EVIDENCE · 0 records/);

    await importBundle(validBundle, "kw-0241.json");

    const strip = document.querySelector('[data-verdict-strip="passed"]');
    expect(strip).toBeInTheDocument();
    expect(strip).toHaveTextContent("PASSED");

    const rows = ladderRows();
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      expect(row).toHaveAttribute("data-ladder-state", "passed");
      expect(row).toHaveTextContent("passed");
    }
    // META + HASHES render real bundle fields (bundle_id appears in rail + heading + meta).
    expect(screen.getAllByText("KW-0241").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("heading", { name: /Evidence bundle · KW-0241/ })).toBeInTheDocument();
    expect(screen.getByText("codex_rollout · codex")).toBeInTheDocument();
    expect(screen.getByText(validBundle.merkle_root)).toBeInTheDocument();
  });

  it("marks the rail row as an evidence bundle, distinct from tape", async () => {
    mockEvidenceFetch({ tape: [TAPE_ENTRY] });
    render(<EvidenceWorkspace />);
    await importBundle(validBundle);
    expect(screen.getByText("evidence bundle")).toBeInTheDocument();
    expect(screen.getByText("platform tape")).toBeInTheDocument();
  });

  it("tampered bundle fails at ladder row 2 with the verbatim finding; rows 3–6 not evaluated", async () => {
    mockEvidenceFetch({ verify: tamperedVerify });
    render(<EvidenceWorkspace />);
    await importBundle(tamperedBundle, "tampered.json");

    const strip = document.querySelector('[data-verdict-strip="failed"]');
    expect(strip).toHaveTextContent("FAILED");
    expect(strip).toHaveTextContent(
      "chain_integrity_fail: events hash-chain does not reproduce stored leaves",
    );

    const rows = ladderRows();
    expect(rows).toHaveLength(6);
    expect(rows[0]).toHaveAttribute("data-ladder-state", "passed"); // schema
    expect(rows[1]).toHaveAttribute("data-ladder-state", "failed"); // chain
    expect(rows[1]).toHaveTextContent(
      "chain_integrity_fail: events hash-chain does not reproduce stored leaves",
    );
    for (const row of rows.slice(2)) {
      expect(row).toHaveAttribute("data-ladder-state", "not-evaluated");
      expect(row).toHaveTextContent("not evaluated");
    }
  });

  it("FLAGSHIP: re-signed-with-wrong-key fails row 6 (signer), never row 5 (signature)", async () => {
    mockEvidenceFetch({ verify: wrongSignerVerify });
    render(<EvidenceWorkspace />);
    await importBundle(wrongSignerBundle, "wrong-signer.json");

    const rows = ladderRows();
    expect(rows).toHaveLength(6);
    // Rows 1–5 green — the signature itself is valid for the attacker key.
    for (const row of rows.slice(0, 5)) {
      expect(row).toHaveAttribute("data-ladder-state", "passed");
    }
    // Row 6 fails with the verbatim trust-boundary finding.
    expect(rows[5]).toHaveAttribute("data-ladder-state", "failed");
    expect(rows[5]).toHaveTextContent(
      "signer_key_mismatch: bundle signer is not the pinned key",
    );
  });

  it("unpinned org renders the dedicated signer-trust row, ladder not evaluated", async () => {
    mockEvidenceFetch({ verify: unpinnedVerify });
    render(<EvidenceWorkspace />);
    await importBundle(validBundle);

    const rows = ladderRows();
    for (const row of rows.slice(0, 6)) {
      expect(row).toHaveAttribute("data-ladder-state", "not-evaluated");
    }
    const trustRow = rows.find((r) => r.textContent?.includes("signer trust"));
    expect(trustRow).toBeDefined();
    expect(trustRow).toHaveTextContent("untrusted_org_id: test-org (not pinned server-side)");
  });

  it("platform tape row renders RECORDED — never PASSED — with an honest integrity label", async () => {
    mockEvidenceFetch({ tape: [TAPE_ENTRY] });
    render(<EvidenceWorkspace />);
    const row = await screen.findByText(/#1283 · execute_agent/);
    await userEvent.click(row);

    const strip = document.querySelector('[data-verdict-strip="recorded"]');
    expect(strip).toBeInTheDocument();
    expect(strip).toHaveTextContent("RECORDED");
    expect(strip).toHaveTextContent("structural integrity verified — not independently signed");
    expect(document.querySelector('[data-verdict-strip="passed"]')).not.toBeInTheDocument();
    expect(screen.getByText(TAPE_ENTRY.entry_hash)).toBeInTheDocument();
    // signature + signer rows are hollow `missing`, never verified
    expect(screen.getAllByText("missing")).toHaveLength(2);
  });

  it("verify surface unreachable → disconnected banner + bundle stays UNVERIFIED", async () => {
    mockEvidenceFetch({ status: "reject", verify: "reject" });
    render(<EvidenceWorkspace />);
    expect(
      await screen.findByText(/Verification surface unreachable/),
    ).toBeInTheDocument();

    await importBundle(validBundle);
    const strip = document.querySelector('[data-verdict-strip="unverified"]');
    expect(strip).toBeInTheDocument();
    expect(strip).toHaveTextContent("UNVERIFIED");
    // No verdict fabricated — ladder rows all "not evaluated".
    for (const row of ladderRows()) {
      expect(row).toHaveAttribute("data-ladder-state", "not-evaluated");
    }
  });

  it("verifier unavailable (package missing) → honest banner, not a fabricated verdict", async () => {
    mockEvidenceFetch({ status: { ...OK_STATUS, verifier_available: false } });
    render(<EvidenceWorkspace />);
    expect(
      await screen.findByText(/Verification surface unavailable — bundles show recorded/),
    ).toBeInTheDocument();
  });

  it("unconfigured trust store → honest KEELWAY_EVIDENCE_KEYS_DIR banner", async () => {
    mockEvidenceFetch({ status: { ...OK_STATUS, trust_configured: false, pinned_orgs: [] } });
    render(<EvidenceWorkspace />);
    expect(
      await screen.findByText(/Signer trust store not configured \(KEELWAY_EVIDENCE_KEYS_DIR\)/),
    ).toBeInTheDocument();
  });

  it("403 on the tape endpoint → restricted state naming the permission", async () => {
    mockEvidenceFetch({ tape: "forbidden" });
    render(<EvidenceWorkspace />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveAttribute("data-surface-state", "restricted");
    expect(alert).toHaveTextContent("view_audit_logs");
  });

  it("tape endpoint 500 → failed alert with retry; surface stays mounted", async () => {
    mockEvidenceFetch({ tape: "error" });
    render(<EvidenceWorkspace />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("HTTP 500");
    expect(within(alert).getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("empty state is honest and offers the Import CTA", async () => {
    mockEvidenceFetch();
    render(<EvidenceWorkspace />);
    const status = await screen.findAllByText("No evidence yet");
    expect(status.length).toBeGreaterThan(0);
    const ctas = screen.getAllByRole("button", { name: "Import bundle" });
    expect(ctas.length).toBeGreaterThan(0);
  });

  it("malformed JSON import → inline alert, no record created", async () => {
    mockEvidenceFetch();
    render(<EvidenceWorkspace />);
    await screen.findByText(/EVIDENCE · 0 records/);
    const input = screen.getByLabelText("Import evidence bundle file");
    const bad = new File(["{not json"], "bad.json", { type: "application/json" });
    Object.defineProperty(bad, "text", { value: () => Promise.resolve("{not json") });
    fireEvent.change(input, { target: { files: [bad] } });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("not valid JSON — no record imported");
    expect(screen.getByText(/EVIDENCE · 0 records/)).toBeInTheDocument();
  });

  it("non-bundle JSON import → rejected with an honest shape error", async () => {
    mockEvidenceFetch();
    render(<EvidenceWorkspace />);
    await screen.findByText(/EVIDENCE · 0 records/);
    const input = screen.getByLabelText("Import evidence bundle file");
    fireEvent.change(input, { target: { files: [fileOf({ hello: "world" })] } });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("not a keelway-evidence/v0 bundle");
  });

  it("engineer without export_datasets sees no Export action; owner does", async () => {
    const user = userEvent.setup();
    mockEvidenceFetch({
      whoami: { actor: "eng", role: "engineer", permissions: ["view_audit_logs", "execute_agent"] },
    });
    const { unmount } = render(<EvidenceWorkspace />);
    await importBundle(validBundle);
    expect(screen.queryByRole("button", { name: "Export evidence" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Inspect events" })).toBeInTheDocument();
    unmount();

    mockEvidenceFetch({ whoami: OWNER_WHOAMI });
    render(<EvidenceWorkspace />);
    await importBundle(validBundle);
    expect(screen.getByRole("button", { name: "Export evidence" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Inspect events" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("run_started");
  });

  it("copy merkle root writes the real root to the clipboard and confirms", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    mockEvidenceFetch();
    render(<EvidenceWorkspace />);
    await importBundle(validBundle);
    await user.click(screen.getByRole("button", { name: "Copy merkle root" }));
    expect(writeText).toHaveBeenCalledWith(validBundle.merkle_root);
    expect(await screen.findByText("Merkle root copied")).toBeInTheDocument();
  });
});
