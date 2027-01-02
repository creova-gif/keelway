import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MarketplaceWorkspaceView } from "@/components/platform/MarketplaceAndDocsViews";
import { AccountPairingPanel } from "@/components/platform/AccountPairingPanel";
import { INITIAL_MARKETPLACE_PACKAGES } from "@/lib/platformData";
import { axe } from "@/test/setup";
import "@/styles/tokens.css";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function mockAuthFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    return handler(url, init);
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const PHONE_TOKENS = [
  {
    id: "tok-phone-1",
    name: "Justin's iPhone",
    role: "phone",
    created_at: "2026-01-10T12:00:00Z",
    last_used_at: "2026-01-12T09:30:00Z",
    revoked_at: null,
    expires_at: null,
  },
  {
    id: "tok-engineer-1",
    name: "ci-runner",
    role: "engineer",
    created_at: "2026-01-01T00:00:00Z",
    last_used_at: null,
    revoked_at: null,
    expires_at: null,
  },
  {
    id: "tok-phone-old",
    name: "Old Android",
    role: "phone",
    created_at: "2025-12-01T00:00:00Z",
    last_used_at: null,
    revoked_at: "2025-12-15T00:00:00Z",
    expires_at: null,
  },
];

describe("AccountPairingPanel — Paper 25.24 Account · optional rail", () => {
  it("renders local-first copy and an honest empty paired-devices state", async () => {
    mockAuthFetch(() => new Response(JSON.stringify([]), { status: 200 }));
    render(<AccountPairingPanel />);

    const section = screen.getByRole("region", { name: /account/i });
    expect(within(section).getByText(/local-first by default/i)).toBeInTheDocument();
    expect(within(section).getByText(/no account is required/i)).toBeInTheDocument();
    expect(await within(section).findByText(/no paired devices/i)).toBeInTheDocument();
    expect(within(section).getByRole("button", { name: /start pairing/i })).toBeInTheDocument();
    expect(await axe(section)).toHaveNoViolations();
  });

  it("lists only phone-role tokens with status and revokes a paired device", async () => {
    const user = userEvent.setup();
    const calls: Array<{ url: string; method: string }> = [];
    mockAuthFetch((url, init) => {
      calls.push({ url, method: init?.method ?? "GET" });
      if (url.includes("/v1/auth/tokens/") && init?.method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      if (url.startsWith("/v1/auth/tokens")) {
        return new Response(JSON.stringify(PHONE_TOKENS), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    });

    render(<AccountPairingPanel />);
    const section = screen.getByRole("region", { name: /account/i });

    // Phone-role tokens only — engineer token must not appear as a device
    expect(await within(section).findByText("Justin's iPhone")).toBeInTheDocument();
    expect(within(section).getByText("Old Android")).toBeInTheDocument();
    expect(within(section).queryByText("ci-runner")).not.toBeInTheDocument();

    // Status chips: paired / revoked
    expect(within(section).getByText("paired")).toBeInTheDocument();
    expect(within(section).getByText("revoked")).toBeInTheDocument();

    // Revoke only offered on the live paired device
    const revokeButtons = within(section).getAllByRole("button", { name: /revoke/i });
    expect(revokeButtons).toHaveLength(1);
    await user.click(revokeButtons[0]);

    await waitFor(() => {
      expect(calls.some((c) => c.url.includes("/v1/auth/tokens/tok-phone-1") && c.method === "DELETE")).toBe(true);
    });
  });

  it("mints a single-use pairing code and shows it once", async () => {
    const user = userEvent.setup();
    mockAuthFetch((url, init) => {
      if (url.startsWith("/v1/auth/pairing-codes") && init?.method === "POST") {
        return new Response(
          JSON.stringify({ code: "K7Q2-PAIR", expires_at: "2026-01-12T13:00:00Z" }),
          { status: 200 },
        );
      }
      if (url.startsWith("/v1/auth/tokens")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    });

    render(<AccountPairingPanel />);
    const section = screen.getByRole("region", { name: /account/i });
    await user.click(await within(section).findByRole("button", { name: /start pairing/i }));

    const status = await within(section).findByRole("status");
    expect(within(status).getByText("K7Q2-PAIR")).toBeInTheDocument();
    expect(within(status).getByText(/will not be shown again/i)).toBeInTheDocument();
  });

  it("shows the runtime fingerprint and per-device grant chips from whoami + role", async () => {
    mockAuthFetch((url) => {
      if (url.startsWith("/v1/auth/whoami")) {
        return new Response(
          JSON.stringify({ actor: "owner", role: "owner", permissions: [], runtime_fingerprint: "ab12cd34ef56gh78" }),
          { status: 200 },
        );
      }
      if (url.startsWith("/v1/auth/tokens")) {
        return new Response(JSON.stringify(PHONE_TOKENS), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    });

    render(<AccountPairingPanel />);
    const section = screen.getByRole("region", { name: /account/i });

    expect(await within(section).findByText("ab12cd34ef56gh78")).toBeInTheDocument();
    expect(within(section).getByText(/paired phone shows the same value/i)).toBeInTheDocument();

    // Grant chips mirror ROLE_PERMISSIONS — phone devices get the single approve-steps grant
    const iphone = (await within(section).findByText("Justin's iPhone")).closest("li")!;
    expect(within(iphone).getByText("grants")).toBeInTheDocument();
    expect(within(iphone).getByText("approve agent steps")).toBeInTheDocument();
  });

  it("hides the fingerprint chip honestly when whoami is unreachable", async () => {
    mockAuthFetch((url) => {
      if (url.startsWith("/v1/auth/tokens")) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    });

    render(<AccountPairingPanel />);
    const section = screen.getByRole("region", { name: /account/i });
    await within(section).findByText(/no paired devices/i);
    expect(within(section).queryByText(/runtime fp/i)).not.toBeInTheDocument();
  });

  it("reports honestly when the runtime is unreachable", async () => {
    mockAuthFetch(() => new Response("err", { status: 500 }));
    render(<AccountPairingPanel />);

    const section = screen.getByRole("region", { name: /account/i });
    expect(await within(section).findByText(/device list unavailable/i)).toBeInTheDocument();
    expect(within(section).queryByText(/no paired devices/i)).not.toBeInTheDocument();
  });
});

describe("MarketplaceWorkspaceView — honest-state alignment (25.24)", () => {
  function renderMarketplace(installedIds: string[] = []) {
    return render(
      <MarketplaceWorkspaceView
        packages={INITIAL_MARKETPLACE_PACKAGES}
        installedPackageIds={installedIds}
        onToggleInstallPackage={() => {}}
        onPublishVerifiedPackage={async () => ({ ok: true })}
      />,
    );
  }

  it("shows honest install state — no fabricated receipt/license/settlement claims", async () => {
    const installedId = INITIAL_MARKETPLACE_PACKAGES[0].id;
    renderMarketplace([installedId]);

    const catalog = screen.getByRole("region", { name: /marketplace catalog listings/i });
    const card = within(catalog).getAllByRole("article")[0];
    expect(within(card).getByText(/^Installed · manifest sha256:/)).toBeInTheDocument();
    expect(within(card).queryByText(/Settlement Verified/i)).not.toBeInTheDocument();
    expect(within(card).queryByText(/SPDX License/i)).not.toBeInTheDocument();
  });

  it("lets the publisher set a real price that flows into the listing label", async () => {
    const user = userEvent.setup();
    renderMarketplace();

    const priceInput = screen.getByLabelText(/price usd per month/i);
    await user.clear(priceInput);
    await user.type(priceInput, "0");

    // Scan + publish path derives the label from the entered price
    await user.type(screen.getByLabelText(/package name/i), "Free Tool");
    await user.click(screen.getByRole("button", { name: /scan & publish package/i }));

    expect(await screen.findByText("Free")).toBeInTheDocument();
    expect(screen.queryByText("$14 / mo")).not.toBeInTheDocument();
  });

  it("mounts the Account · optional rail inside the marketplace view", async () => {
    mockAuthFetch(() => new Response(JSON.stringify([]), { status: 200 }));
    renderMarketplace();

    const aside = screen.getByRole("complementary", { name: /account and pairing/i });
    expect(within(aside).getByText(/local-first by default/i)).toBeInTheDocument();
    await screen.findByText(/no paired devices/i);
  });
});
