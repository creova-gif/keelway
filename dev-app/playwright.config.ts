import { defineConfig } from "@playwright/test";

const PORT = Number(process.env.KEELWAY_E2E_PORT || 4777);
const API_BASE = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  timeout: 90_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1, // single shared stack + single workspace — serial by design
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: API_BASE,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node e2e/serve-stack.mjs",
    url: `${API_BASE}/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
