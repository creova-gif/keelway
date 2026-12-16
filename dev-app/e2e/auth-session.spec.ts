import { expect, test } from "@playwright/test";
import { apiJson, readStackState } from "./helpers";

/**
 * SEC-068 regression: ?token= must be exchanged for a session at boot and
 * never leak into subsequent API request URLs.
 */
test.describe("session auth", () => {
  test("token stripped from URL; API calls carry no token query param", async ({
    page,
    request,
  }) => {
    const st = readStackState();
    const apiUrls: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/v1/")) apiUrls.push(r.url());
    });

    await page.goto(st.appUrl);
    await expect(page.locator('[aria-label="Unified workspace bar"]')).toBeVisible();
    await expect(page).not.toHaveURL(/token=/);

    // Let the app settle so hydration calls complete.
    await page.waitForTimeout(1500);
    expect(apiUrls.length).toBeGreaterThan(0);
    for (const url of apiUrls) {
      expect(url).not.toContain("token=");
    }

    // The session credential is usable for API calls without the launch token.
    const whoami = await apiJson<{ role?: string }>(request, st, "/v1/auth/whoami");
    expect(whoami.role).toBeTruthy();
  });
});
