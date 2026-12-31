import { afterEach, describe, expect, it, vi } from "vitest";
import { subscribeDataFallbacks } from "@/lib/api";
import { postExecutionP10Decision, startExecutionRunStream } from "@/lib/platformRuntimeApi";

describe("platform runtime fallback honesty (KEEL-APP-121)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("marks offline-fabricated execution streams as synthetic and counts them", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeDataFallbacks(listener);
    try {
      listener.mockClear();
      const result = await startExecutionRunStream({
        kind: "agent",
        targetId: "feature-coder",
        objective: "Audit module boundaries",
        onEvent: () => {},
      });
      expect(result.synthetic).toBe(true);
      expect(result.status).toBe("awaiting_p10_approval");
      expect(result.events.some((e) => e.type === "p10.held")).toBe(true);
      expect(listener).toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it("marks offline-fabricated P-10 decisions as synthetic and counts them", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeDataFallbacks(listener);
    try {
      listener.mockClear();
      const outcome = await postExecutionP10Decision({ runId: "run_abc123def0", decision: "approve" });
      expect(outcome.synthetic).toBe(true);
      expect(outcome.ok).toBe(true);
      expect(outcome.events.some((e) => e.type === "p10.approved")).toBe(true);
      expect(listener).toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it("never fabricates a P-10 approval on a real HTTP rejection", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ detail: "forbidden" }), { status: 403 })),
    );
    const listener = vi.fn();
    const unsubscribe = subscribeDataFallbacks(listener);
    try {
      listener.mockClear();
      const outcome = await postExecutionP10Decision({ runId: "run-real-1", decision: "approve", role: "viewer" });
      expect(outcome.ok).toBe(false);
      expect(outcome.synthetic).toBe(false);
      expect(outcome.status).toBe("awaiting_p10_approval");
      expect(outcome.events).toHaveLength(0);
      expect(outcome.events.some((e) => e.type === "p10.approved")).toBe(false);
      expect(outcome.error).toContain("HTTP 403");
      expect(listener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });
});
