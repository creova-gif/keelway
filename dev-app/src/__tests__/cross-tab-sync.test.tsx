import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "@/App";
import { publishAirGapState, subscribeCrossTabState } from "@/lib/crossTabSync";
import "@/styles/tokens.css";

/* Fake BroadcastChannel bus — models real cross-tab semantics: postMessage
   is delivered to every channel instance except the poster. */
class FakeBroadcastChannel {
  static instances: FakeBroadcastChannel[] = [];
  readonly name: string;
  posted: unknown[] = [];
  private listeners = new Map<string, Set<(e: { data: unknown }) => void>>();
  constructor(name: string) {
    this.name = name;
    FakeBroadcastChannel.instances.push(this);
  }
  postMessage(msg: unknown): void {
    this.posted.push(msg);
    for (const peer of FakeBroadcastChannel.instances) if (peer !== this) peer.emit(msg);
  }
  addEventListener(type: string, fn: (e: { data: unknown }) => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(fn);
    this.listeners.set(type, set);
  }
  removeEventListener(type: string, fn: (e: { data: unknown }) => void): void {
    this.listeners.get(type)?.delete(fn);
  }
  emit(msg: unknown): void {
    for (const fn of this.listeners.get("message") ?? []) fn({ data: msg });
  }
  close(): void {}
}

function setUrl(url: string) {
  window.history.replaceState({}, "", url);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setUrl("/app/");
});

describe("cross-tab sync — air-gap posture over BroadcastChannel", () => {
  it("publishes posture to sibling channels and never adopts its own echo", () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    const ownSeen: string[] = [];
    subscribeCrossTabState((m) => ownSeen.push(`${m.airGapLocked}/${m.mode}`));

    const sibling = new FakeBroadcastChannel("keelway.app-state");
    const siblingSeen: unknown[] = [];
    sibling.addEventListener("message", (e) => siblingSeen.push(e.data));

    publishAirGapState(true, "air_gapped_verified");
    expect(siblingSeen).toEqual([
      expect.objectContaining({ kind: "air-gap", airGapLocked: true, mode: "air_gapped_verified" }),
    ]);
    expect(ownSeen).toEqual([]); // origin filter: own echo never adopted

    // A sibling's broadcast is adopted by our subscriber.
    const sibling2 = new FakeBroadcastChannel("keelway.app-state");
    sibling2.postMessage({ kind: "air-gap", airGapLocked: false, mode: "unmeasured", origin: "other-tab" });
    expect(ownSeen).toEqual(["false/unmeasured"]);
  });

  it("Alt+A toggle publishes air-gap posture to sibling tabs", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    vi.spyOn(await import("@/lib/api"), "toggleAirGap").mockResolvedValue({
      airGapEnabled: true,
      mode: "air_gapped_verified",
      verifiedAt: "2026-12-14T00:00:00Z",
    } as never);
    setUrl("/app/?view=ide");
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("main");

    await user.keyboard("{Alt>}a{/Alt}");
    await screen.findByText(/Air-gapped · verified/i);

    const published = FakeBroadcastChannel.instances.flatMap((c) => c.posted);
    expect(published).toContainEqual(
      expect.objectContaining({ kind: "air-gap", airGapLocked: true, mode: "air_gapped_verified" }),
    );
  });

  it("adopts a sibling tab's air-gap posture without calling the API", async () => {
    vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
    const api = await import("@/lib/api");
    const toggleSpy = vi.spyOn(api, "toggleAirGap");
    setUrl("/app/?view=ide");
    render(<App />);
    await screen.findByRole("main");
    expect(screen.queryByText(/Air-gapped · verified/i)).not.toBeInTheDocument();

    const sibling = new FakeBroadcastChannel("keelway.app-state");
    sibling.postMessage({ kind: "air-gap", airGapLocked: true, mode: "air_gapped_verified", origin: "other-tab" });

    await screen.findByText(/Air-gapped · verified/i);
    expect(toggleSpy).not.toHaveBeenCalled();
    const diags = JSON.parse(localStorage.getItem("keelway.diagnostics") || "[]") as Array<{ type: string; scope: string }>;
    expect(diags.some((d) => d.type === "cross-tab" && d.scope === "air-gap")).toBe(true);
  });
});
