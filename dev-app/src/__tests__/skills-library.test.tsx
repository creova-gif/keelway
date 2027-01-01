import React from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SkillsLibraryView } from "@/components/platform/SkillsLibraryView";
import { AgentsWorkspaceView } from "@/components/platform/AgentsWorkspaceView";
import { INITIAL_LIFECYCLE_AGENTS, INITIAL_MULTI_AGENT_TEAMS } from "@/lib/platformData";
import { KSTACK_SKILLS_FIXTURE } from "@/lib/kstackSkillsFixture";
import { fetchKstackSkills } from "@/lib/kstackSkillsApi";
import { axe } from "@/test/setup";
import "@/styles/tokens.css";

function renderLibrary() {
  return render(<SkillsLibraryView />);
}

describe("SkillsLibraryView — artboard 25.14 builtin skill catalog", () => {
  it("renders every bundled KStack skill as a card with role and permissions", async () => {
    renderLibrary();

    const section = await screen.findByRole("region", { name: "KStack skills library" });
    // All 22 builtin skills render (bundled catalog fallback in tests)
    expect(within(section).getAllByRole("article")).toHaveLength(KSTACK_SKILLS_FIXTURE.length);
    expect(within(section).getByText("kstack/plan")).toBeInTheDocument();
    expect(within(section).getByText("kstack/security")).toBeInTheDocument();
    // Honest source label: bundled catalog, not a live registry claim
    expect(within(section).getAllByText(/bundled catalog/i).length).toBeGreaterThan(0);
    expect(within(section).getByText(/registry unreachable/i)).toBeInTheDocument();

    expect(await axe(section)).toHaveNoViolations();
  });

  it("filters skills by search query across name, id, and description", async () => {
    const user = userEvent.setup();
    renderLibrary();

    const section = await screen.findByRole("region", { name: "KStack skills library" });
    await user.type(screen.getByRole("searchbox", { name: /search skills/i }), "air-gap");

    const cards = within(section).getAllByRole("article");
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.length).toBeLessThan(KSTACK_SKILLS_FIXTURE.length);
    expect(within(section).getByText("kstack/airgap-verify")).toBeInTheDocument();
  });

  it("filters skills by role chip", async () => {
    const user = userEvent.setup();
    renderLibrary();

    const section = await screen.findByRole("region", { name: "KStack skills library" });
    await screen.findAllByRole("article");
    await user.click(screen.getByRole("button", { name: "architect", pressed: false }));

    const cards = within(section).getAllByRole("article");
    expect(cards).toHaveLength(1);
    expect(within(section).getByText("kstack/plan")).toBeInTheDocument();
  });

  it("expands a card to reveal the typed contract and digest", async () => {
    const user = userEvent.setup();
    renderLibrary();

    const section = await screen.findByRole("region", { name: "KStack skills library" });
    const planCard = within(section).getByText("kstack/plan").closest("article")!;
    await user.click(within(planCard).getByRole("button", { name: "Show contract" }));

    expect(within(planCard).getByText("inputs")).toBeInTheDocument();
    expect(within(planCard).getByText("outputs")).toBeInTheDocument();
    expect(within(planCard).getByText("goal")).toBeInTheDocument();
    expect(within(planCard).getByText(/digest: bundled/)).toBeInTheDocument();
  });

  it("shows an honest empty state when filters match nothing", async () => {
    const user = userEvent.setup();
    renderLibrary();

    await screen.findAllByRole("article");
    await user.type(screen.getByRole("searchbox", { name: /search skills/i }), "zzz-no-such-skill");
    expect(screen.getByText(/no skills match/i)).toBeInTheDocument();
  });
});

describe("SkillAuthorPanel — custom skill authoring", () => {
  const REGISTRY_SKILL = {
    name: "kestrel/custom-report",
    version: "1.2.0",
    role: "reviewer",
    description: "Authored skill.",
    permissions: ["read"],
    contract: { inputs: { goal: "objective" }, outputs: { report: "result" } },
    digest_sha256: "abc123def456abc123def456abc123def456abc123def456abc123def4",
    pinned: true,
    revoked: false,
  };

  function stubRegistryFlow(opts: { validateErrors?: string[] } = {}) {
    const authored: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        if (init?.method === "POST" && url.includes("/v1/kstack/skills/validate")) {
          const errors = opts.validateErrors ?? [];
          return new Response(
            JSON.stringify({
              valid: errors.length === 0,
              errors,
              skill: errors.length === 0 ? REGISTRY_SKILL : null,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (init?.method === "POST" && url.includes("/v1/kstack/skills/author")) {
          authored.push(String(init.body));
          return new Response(JSON.stringify(REGISTRY_SKILL), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify([REGISTRY_SKILL]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );
    return authored;
  }

  it("disables authoring when only the bundled catalog is reachable", async () => {
    renderLibrary();
    await screen.findAllByRole("article");
    expect(
      screen.getByRole("button", { name: "Author skill" }),
    ).toBeDisabled();
  });

  it("validates then registers a skill, and the new card appears in the library", async () => {
    const authored = stubRegistryFlow();
    const user = userEvent.setup();
    renderLibrary();

    await screen.findAllByRole("article");
    await user.click(screen.getByRole("button", { name: "Author skill" }));

    const panel = screen.getByTestId("skill-author-panel");
    expect(
      (within(panel).getByTestId("skill-author-source") as HTMLTextAreaElement).value,
    ).toContain("my-custom-skill");

    // Register stays gated until validation passes
    expect(within(panel).getByRole("button", { name: "Register skill" })).toBeDisabled();

    await user.click(within(panel).getByRole("button", { name: "Validate" }));
    expect(await within(panel).findByText("validation passed")).toBeInTheDocument();

    await user.click(within(panel).getByRole("button", { name: "Register skill" }));
    // Authored card lands in the library and the panel closes
    expect(await screen.findByText("kestrel/custom-report")).toBeInTheDocument();
    expect(authored).toHaveLength(1);
    expect(authored[0]).toContain("my-custom-skill");
    vi.unstubAllGlobals();
  });

  it("surfaces validation errors and keeps Register gated", async () => {
    stubRegistryFlow({ validateErrors: ["Invalid role 'bogus'"] });
    const user = userEvent.setup();
    renderLibrary();

    await screen.findAllByRole("article");
    await user.click(screen.getByRole("button", { name: "Author skill" }));
    const panel = screen.getByTestId("skill-author-panel");

    await user.click(within(panel).getByRole("button", { name: "Validate" }));
    expect(await within(panel).findByText("Invalid role 'bogus'")).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Register skill" })).toBeDisabled();
    vi.unstubAllGlobals();
  });
});

describe("fetchKstackSkills — registry decode + bundled fallback", () => {
  it("decodes live /v1/kstack/skills registry payloads", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify([
            {
              name: "kstack/custom-skill",
              version: "2.1.0",
              role: "engineer",
              description: "Registry-only skill.",
              permissions: ["read", "draft"],
              contract: { inputs: { target: "thing to inspect" }, outputs: { result: "verdict" } },
              digest_sha256: "sha256:abc123",
              pinned: true,
              revoked: false,
            },
            { name: "kstack/revoked-skill", revoked: true },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const snap = await fetchKstackSkills();
    expect(snap.source).toBe("registry");
    expect(snap.skills).toHaveLength(1);
    expect(snap.skills[0]).toMatchObject({
      id: "custom-skill",
      name: "kstack/custom-skill",
      role: "engineer",
      digestSha256: "sha256:abc123",
      pinned: true,
      source: "registry",
    });
    expect(snap.skills[0].inputs).toEqual({ target: "thing to inspect" });
    vi.unstubAllGlobals();
  });

  it("reports the registry as unreachable instead of silently substituting the bundled catalog", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("err", { status: 500 })));
    const snap = await fetchKstackSkills();
    expect(snap.source).toBe("unreachable");
    expect(snap.skills).toHaveLength(0);
    vi.unstubAllGlobals();
  });
});

describe("AgentsWorkspaceView — skills pane", () => {
  it("switches to the skills library pane from the agents workspace", async () => {
    const user = userEvent.setup();
    render(
      <AgentsWorkspaceView
        experienceMode="builder"
        agents={INITIAL_LIFECYCLE_AGENTS}
        teams={INITIAL_MULTI_AGENT_TEAMS}
        onCreateCustomAgent={() => {}}
        onDispatchTeam={async () => true}
        onUpdateAgentModel={() => {}}
        onJumpToIdeTask={() => {}}
        workspaceId="default"
        activeRbacRole="owner"
      />,
    );

    await user.click(screen.getByRole("button", { name: "Skills library" }));
    expect(
      await screen.findByRole("region", { name: "KStack skills library" }),
    ).toBeInTheDocument();
  });
});
