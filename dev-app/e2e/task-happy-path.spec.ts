import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { apiJson, readStackState } from "./helpers";

/** First run on a fresh HOME shows the onboarding wizard (Radix modal hides
 * the app tree); dismiss it to reach the workspace. */
async function dismissOnboarding(page: import("@playwright/test").Page) {
  const skip = page.getByRole("button", { name: /skip — workspace stays local/i });
  if (await skip.isVisible().catch(() => false)) {
    await skip.click();
  }
}

/**
 * Happy-path E2E: launch → task queue → new task → governed run →
 * mutating step → P-10 approval → file receipt, all through the real UI
 * against the isolated uvicorn stack.
 */
test.describe("agent task happy path", () => {
  test("run → approve → verify receipt", async ({ page, request }) => {
    const st = readStackState();

    // 1. Launch with ?token= — session exchange strips it from the URL.
    const sessionExchange = page.waitForResponse(
      (r) => r.url().includes("/v1/auth/session") && r.request().method() === "POST",
    );
    await page.goto(st.appUrl);
    await expect(page.locator('[aria-label="Unified workspace bar"]')).toBeVisible();
    await expect(page).not.toHaveURL(/token=/);
    // Wait for the session cookie before tokenless navigation.
    expect((await sessionExchange).ok()).toBeTruthy();
    await dismissOnboarding(page);

    // 2. Task queue (Paper 25.2) — real /v1/agent/runs data.
    await page.goto(`${st.apiBaseUrl}/app?view=ide&section=tasks`);
    await expect(page.getByText("Tasks · Level 1 queue")).toBeVisible();

    // 3. New task → workspace composer.
    await page.getByRole("button", { name: /new task/i }).first().click();
    const composer = page.getByPlaceholder(/describe the change/i);
    await expect(composer).toBeVisible();
    await composer.fill("Create hello-e2e.txt with a greeting");

    const runResponse = page.waitForResponse(
      (r) => r.url().includes("/v1/agent/run") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: /plan run/i }).click();
    const runRes = await runResponse;
    expect(runRes.ok()).toBeTruthy();
    const runBody = (await runRes.json()) as { task_id?: string };
    expect(runBody.task_id).toBeTruthy();
    const taskId = runBody.task_id!;

    // 4. Mutating step through the UI step controls → pauses for approval.
    await page.locator("#live-step-tool").selectOption("write_file");
    await page.locator("#live-step-args").fill(
      JSON.stringify({ path: "hello-e2e.txt", content: "hello from e2e\n" }),
    );
    const stepResponse = page.waitForResponse(
      (r) => r.url().includes(`/v1/agent/step/${taskId}`) && r.request().method() === "POST",
    );
    await page.getByRole("button", { name: /run step/i }).click();
    const stepRes = await stepResponse;
    expect(stepRes.ok()).toBeTruthy();
    const stepBody = (await stepRes.json()) as {
      step_result?: { status?: string };
      agent_state?: { pending_approval?: unknown };
    };
    expect(stepBody.step_result?.status).toBe("paused_for_approval");
    expect(stepBody.agent_state?.pending_approval).toBeTruthy();

    // 5. P-10 approval card appears; Allow once executes the write.
    const p10Card = page.locator("[data-p10-card]");
    await expect(p10Card).toBeVisible({ timeout: 15_000 });
    const approveResponse = page.waitForResponse(
      (r) => r.url().includes(`/v1/agent/approve/${taskId}`) && r.request().method() === "POST",
    );
    await p10Card.getByRole("button", { name: /allow once/i }).click();
    const approveRes = await approveResponse;
    expect(approveRes.ok()).toBeTruthy();

    // 6. Verify the mutation landed in the isolated workspace + receipts.
    const written = path.join(st.workspaceDir, "hello-e2e.txt");
    await expect
      .poll(() => fs.existsSync(written), { timeout: 15_000 })
      .toBe(true);
    expect(fs.readFileSync(written, "utf8")).toContain("hello from e2e");

    const status = await apiJson<{
      status?: string;
      recent_events?: Array<{ kind?: string }>;
    }>(request, st, `/v1/agent/status/${taskId}`);
    expect(status.recent_events?.length ?? 0).toBeGreaterThan(0);
  });
});
