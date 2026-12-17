import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AgentsWorkspaceView } from "@/components/platform/AgentsWorkspaceView";
import { INITIAL_LIFECYCLE_AGENTS, INITIAL_MULTI_AGENT_TEAMS } from "@/lib/platformData";
import type { LifecycleAgentItem, MultiAgentTeamItem } from "@/lib/platformData";
import type { AgentRegistryRecord } from "@/lib/types";
import "@/styles/tokens.css";

/* ==========================================================================
   KEEL-APapproval1 design-conformance guards.
   Brass #c9a45c / #a8854a is the CANONICAL accent (docs/design/tokens.json,
   KEEL-APP-075). These tests fail on silent drift FROM canonical values and
   on retired teal literals — never on the canonical values themselves.
   ========================================================================== */

const REPO_ROOT = path.resolve(process.cwd(), "..");
const TOKENS_JSON_PATH = path.join(REPO_ROOT, "docs/design/tokens.json");
const TOKENS_CSS_PATH = path.join(process.cwd(), "src/styles/tokens.css");
const SRC_ROOT = path.join(process.cwd(), "src");

interface TokenFixture {
  color: {
    accent: { canonical: string };
    accentWash: { canonical: string };
    warning: { canonical: string };
  };
  lightTheme?: { values?: Record<string, string> };
}

function loadTokenFixture(): TokenFixture {
  let raw: string;
  try {
    raw = readFileSync(TOKENS_JSON_PATH, "utf8");
  } catch (err) {
    throw new Error(
      `token fixture unreadable at ${TOKENS_JSON_PATH}: ${(err as Error).message}. ` +
        "Expected docs/design/tokens.json (KEEL-DSN-001 schema).",
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `token fixture ${TOKENS_JSON_PATH} is not valid JSON: ${(err as Error).message}. ` +
        "Expected docs/design/tokens.json (KEEL-DSN-001 schema).",
    );
  }
  const t = parsed as TokenFixture;
  if (!t?.color?.accent?.canonical || !t?.lightTheme?.values) {
    throw new Error(
      `token fixture ${TOKENS_JSON_PATH} missing required blocks: ` +
        "color.accent.canonical, color.accentWash.canonical, color.warning.canonical, " +
        "lightTheme.values. Expected docs/design/tokens.json (KEEL-DSN-001 schema).",
    );
  }
  return t;
}

/** Extract top-level `selector { declarations }` blocks; returns selector->props map per theme. */
function parseThemeBlocks(css: string): { dark: Map<string, string>; light: Map<string, string> } {
  const dark = new Map<string, string>();
  const light = new Map<string, string>();
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blockRe = /([^{}]+)\{([^{}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(stripped)) !== null) {
    const selector = m[1];
    const body = m[2];
    // High-contrast overrides ([data-contrast="high"]) are an orthogonal axis —
    // they must not contaminate the standard dark/light fixture comparison.
    if (selector.includes('data-contrast')) continue;
    const isDark = selector.includes('[data-theme="dark"]') || /^\s*:root/.test(selector);
    const isLight = selector.includes('[data-theme="light"]');
    if (!isDark && !isLight) continue;
    const target = isLight ? light : dark;
    for (const decl of body.split(";")) {
      const idx = decl.indexOf(":");
      if (idx === -1) continue;
      const prop = decl.slice(0, idx).trim();
      const value = decl.slice(idx + 1).trim();
      if (prop.startsWith("--")) target.set(prop, value);
    }
  }
  return { dark, light };
}

function normalizeColor(v: string): string {
  return v.replace(/\s+/g, "").toLowerCase();
}

/** Resolve var(--x) one level within the same theme map; normalize for compare. */
function resolve(theme: Map<string, string>, name: string): string {
  const raw = theme.get(name);
  if (raw === undefined) return "";
  const varMatch = /^var\((--[\w-]+)\)$/.exec(raw);
  if (varMatch) {
    const inner = theme.get(varMatch[1]);
    return inner !== undefined ? normalizeColor(inner) : normalizeColor(raw);
  }
  return normalizeColor(raw);
}

describe("KEEL-APapproval1 token conformance — canonical brass, drift guard", () => {
  const fixture = loadTokenFixture();
  const { dark, light } = parseThemeBlocks(readFileSync(TOKENS_CSS_PATH, "utf8"));

  const cases: Array<{
    name: string;
    theme: Map<string, string>;
    expected: Record<string, string>;
  }> = [
    {
      name: "dark (:root + [data-theme=dark])",
      theme: dark,
      expected: {
        "--accent": fixture.color.accent.canonical,
        "--accent-subtle": fixture.color.accentWash.canonical,
        "--border-focus": fixture.color.accent.canonical,
        "--status-warning": fixture.color.warning.canonical,
        "--status-warning-subtle": fixture.color.accentWash.canonical,
      },
    },
    {
      name: "light ([data-theme=light])",
      theme: light,
      expected: fixture.lightTheme!.values!,
    },
  ];

  for (const { name, theme, expected } of cases) {
    it(`${name}: accent-derived tokens match the canonical fixture`, () => {
      for (const [prop, want] of Object.entries(expected)) {
        expect(
          resolve(theme, prop),
          `${prop} drifted from canonical ${want} (source: docs/design/tokens.json). ` +
            `Fix dev-app/src/styles/tokens.css ${prop} back to the canonical value.`,
        ).toBe(normalizeColor(want));
      }
    });

    it(`${name}: teal/attention aliases still resolve to var(--accent*)`, () => {
      const aliases: Array<[string, string]> = [
        ["--teal-accent", "var(--accent)"],
        ["--teal-ink", "var(--accent-ink)"],
        ["--teal-surface", "var(--accent-subtle)"],
        ["--attn-ochre", "var(--accent)"],
        ["--attn-ochre-subtle", "var(--accent-subtle)"],
        ["--attn-ochre-ink", "var(--accent-ink)"],
      ];
      for (const [prop, want] of aliases) {
        expect(theme.get(prop), `${prop} must stay the alias ${want}`).toBe(want);
      }
    });
  }
});

describe("KEEL-APapproval1 call-site drift scan — retired teal literal", () => {
  const ALLOWLIST = new Set([path.join("components", "ui", "BrandMark.tsx")]);
  const SELF = path.join("__tests__", "design-conformance.test.tsx");
  // Patterns assembled so this file does not match its own scan.
  const TEAL_HEX = new RegExp("#" + "2dd" + "4bf", "i");
  const TEAL_RGB = new RegExp("rgba?\\(\\s*45\\s*,\\s*212\\s*,\\s*191", "i");

  function* walk(dir: string): Generator<string> {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) {
        if (entry === "node_modules" || entry.startsWith(".")) continue;
        yield* walk(full);
      } else if (/\.(ts|tsx|css)$/.test(entry)) {
        yield full;
      }
    }
  }

  it("no #2dd4bf / rgb(45,212,191…) literals outside the BrandMark K-dot allowlist", () => {
    const offenders: string[] = [];
    for (const file of walk(SRC_ROOT)) {
      const rel = path.relative(SRC_ROOT, file);
      if (ALLOWLIST.has(rel) || rel === SELF) continue;
      const content = readFileSync(file, "utf8");
      if (TEAL_HEX.test(content) || TEAL_RGB.test(content)) offenders.push(rel);
    }
    expect(
      offenders,
      `Retired teal literal found outside the BrandMark allowlist: ${offenders.join(", ")}. ` +
        "Canonical accent is brass — see docs/design/tokens.json (KEEL-APP-075).",
    ).toEqual([]);
  });
});

describe("KEEL-APapproval1 home layout ratchet — no mt-auto on posture grid", () => {
  it("HomeOverviewView posture grid flows in normal order (no mt-auto pin)", () => {
    const src = readFileSync(
      path.join(SRC_ROOT, "components/screens/HomeOverviewView.tsx"),
      "utf8",
    );
    expect(src).not.toContain("mt-auto");
  });
});

/* ==========================================================================
   Agents card hierarchy — badge precedence, collapsed chip line, team cards.
   ========================================================================== */

function makeAgent(overrides: Partial<LifecycleAgentItem> = {}): LifecycleAgentItem {
  return {
    id: "agent-x",
    name: "agent-x",
    roleTitle: "Test Agent",
    plainSummary: "summary",
    stage: "3. Tracking",
    defaultModel: "keelway-core:7b",
    tools: ["read_file", "run_tests"],
    requiresP10: false,
    promptVersion: "p-14",
    status: "ready",
    ...overrides,
  };
}

function makeReg(overrides: Partial<AgentRegistryRecord> = {}): AgentRegistryRecord {
  return {
    id: "agent-x@1.0.0",
    name: "agent-x",
    version: "1.0.0",
    owner: "system",
    enabled: true,
    digest: "sha256:0123456789abcdef",
    ...overrides,
  };
}

function makeTeam(overrides: Partial<MultiAgentTeamItem> = {}): MultiAgentTeamItem {
  return {
    id: "team-x",
    name: "Team X",
    description: "desc",
    memberAgentIds: ["agent-a", "agent-b"],
    p10CheckpointLabel: "approval checkpoint",
    lastRunStatus: "ready",
    executionSteps: [
      { id: "s1", agentId: "agent-a", action: "do thing", status: "done" },
    ],
    ...overrides,
  };
}

function renderAgents(props: {
  experienceMode?: "builder" | "non_coder";
  agents?: LifecycleAgentItem[];
  teams?: MultiAgentTeamItem[];
  agentRegistry?: Map<string, AgentRegistryRecord> | null;
}) {
  return render(
    <AgentsWorkspaceView
      experienceMode={props.experienceMode ?? "builder"}
      agents={props.agents ?? [makeAgent()]}
      teams={props.teams ?? []}
      agentRegistry={props.agentRegistry}
      onCreateCustomAgent={() => {}}
      onDispatchTeam={() => {}}
      onUpdateAgentModel={() => {}}
      onJumpToIdeTask={() => {}}
    />,
  );
}

describe("KEEL-APapproval1 agents badge precedence + collapsed hierarchy", () => {
  it("registered agent: Live badge label-only + muted digest span (manifestDigest first)", () => {
    renderAgents({
      agents: [makeAgent({ registration: "registered", manifestDigest: "sha256:aaaa1111bbbb" })],
      agentRegistry: null,
    });
    const live = screen.getByText("Live").closest("[data-badge-kind='live']");
    expect(live).not.toBeNull();
    // Label-only: glyph + "Live" text, no " · detail" suffix.
    expect(screen.getByText("Live")).toHaveTextContent(/^Live$/);
    expect(live!.textContent).not.toContain("·");
    expect(screen.getByText("digest aaaa1111")).toBeInTheDocument();
  });

  it("registered agent falls back to registry digest then version then 'registry'", () => {
    const reg = makeReg({ digest: "sha256:feedface1234" });
    const { unmount } = renderAgents({
      agents: [makeAgent({ registration: "registered" })],
      agentRegistry: new Map([["agent-x", reg]]),
    });
    expect(screen.getByText("digest feedface")).toBeInTheDocument();
    unmount();

    const regNoDigest = makeReg({ digest: "" });
    renderAgents({
      agents: [makeAgent({ registration: "registered" })],
      agentRegistry: new Map([["agent-x", regNoDigest]]),
    });
    expect(screen.getByText("1.0.0")).toBeInTheDocument();
  });

  it("registry veto: enabled:false beats local registration=registered — Disabled, no Live, no digest", () => {
    renderAgents({
      agents: [makeAgent({ registration: "registered", manifestDigest: "sha256:aaaa1111bbbb" })],
      agentRegistry: new Map([["agent-x", makeReg({ enabled: false })]]),
    });
    expect(screen.getByText("Disabled")).toBeInTheDocument();
    expect(screen.queryByText("Live")).not.toBeInTheDocument();
    expect(screen.queryByText(/digest aaaa1111/)).not.toBeInTheDocument();
  });

  it("draft agent renders Local draft regardless of registry", () => {
    renderAgents({
      agents: [makeAgent({ registration: "draft" })],
      agentRegistry: new Map([["agent-x", makeReg({ enabled: false })]]),
    });
    expect(screen.getByText("Local draft")).toBeInTheDocument();
  });

  it("unregistered: registry present but no record -> Unregistered badge", () => {
    renderAgents({ agentRegistry: new Map() });
    expect(screen.getByText("Unregistered")).toBeInTheDocument();
  });

  it("null registry + unregistered agent renders no epistemic badge", () => {
    renderAgents({ agentRegistry: null });
    expect(screen.queryByText("Unregistered")).not.toBeInTheDocument();
    expect(screen.queryByText("Live")).not.toBeInTheDocument();
  });

  it("registry-only path: enabled record -> Live + muted span with reg digest", () => {
    renderAgents({ agentRegistry: new Map([["agent-x", makeReg()]]) });
    const live = screen.getByText("Live").closest("[data-badge-kind='live']");
    expect(live).not.toBeNull();
    expect(screen.getByText("Live")).toHaveTextContent(/^Live$/);
    expect(live!.textContent).not.toContain("·");
    expect(screen.getByText("digest 01234567")).toBeInTheDocument();
  });

  it("builder mode collapses stage/prompt/tools into one muted truncated line", () => {
    const { container } = renderAgents({ experienceMode: "builder" });
    const line = screen.getByText(/3\. Tracking · prompt:p-14 · read_file, run_tests/);
    expect(line).toHaveClass("truncate");
    expect(line).toHaveClass("text-fg-muted");
    expect(line.tagName).toBe("P");
    // No per-tool chip elements remain.
    expect(container.querySelectorAll("code.rounded-xs")).toHaveLength(0);
  });

  it("non_coder mode renders no collapsed agent line (unchanged)", () => {
    renderAgents({ experienceMode: "non_coder" });
    expect(screen.queryByText(/prompt:p-14/)).not.toBeInTheDocument();
  });

  it("builder team card: member ids collapse to one muted line; steps stay muted with agentId+action in DOM", () => {
    renderAgents({ experienceMode: "builder", teams: [makeTeam()] });
    const ids = screen.getByText("agent-a, agent-b");
    expect(ids).toHaveClass("truncate");
    expect(ids).toHaveClass("text-fg-muted");
    expect(screen.getByText("agent-a")).toBeInTheDocument();
    expect(screen.getByText(/do thing/)).toBeInTheDocument();
    const stepCode = screen.getByText("agent-a").closest("code");
    expect(stepCode).toHaveClass("text-fg-muted");
    expect(stepCode).not.toHaveClass("text-fg");
  });

  it("non_coder team card keeps member-id chips and brighter step code", () => {
    renderAgents({ experienceMode: "non_coder", teams: [makeTeam()] });
    const chipA = screen.getAllByText("agent-a").find((el) => el.tagName === "SPAN");
    expect(chipA).toBeDefined();
    expect(chipA).toHaveClass("text-accent");
    const stepCode = screen.getAllByText("agent-a").find((el) => el.closest("code"));
    expect(stepCode?.closest("code")).toHaveClass("text-fg");
  });
});
