#!/usr/bin/env node
/**
 * serve-stack.mjs — self-contained isolated Keelway stack for Playwright E2E.
 *
 * Replicates the verify-keelway isolation recipe (no dependency on the local
 * .agents skill): temp HOME + workspace + SQLite paths, fail-closed auth,
 * loopback-only uvicorn serving the prebuilt core/dev_app_dist.
 *
 * Writes dev-app/e2e/.stack-state.json for specs to consume, then stays alive
 * as the webServer process (Playwright terminates it on teardown).
 */
import { spawn, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEV_APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO_ROOT = path.resolve(DEV_APP_DIR, "..");
const STATE_PATH = path.join(DEV_APP_DIR, "e2e", ".stack-state.json");
const PORT = Number(process.env.KEELWAY_E2E_PORT || 4777);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pythonHasDeps(bin) {
  try {
    execFileSync(bin, ["-c", "import uvicorn, fastapi"], { stdio: "ignore", timeout: 15000 });
    return true;
  } catch {
    return false;
  }
}

function findPythonBin() {
  const candidates = [
    process.env.KEELWAY_PYTHON,
    path.join(REPO_ROOT, ".venv/bin/python"),
    // Sibling checkouts: main repo layout and git-worktree layouts.
    path.resolve(REPO_ROOT, "../kora-ai.nosync/.venv/bin/python"),
    path.resolve(REPO_ROOT, "../.venv/bin/python"),
    path.resolve(REPO_ROOT, "../../kora-ai.nosync/.venv/bin/python"),
    path.resolve(REPO_ROOT, "../../keelway/.venv/bin/python"),
    path.resolve(REPO_ROOT, "../../kora-ai/.venv/bin/python"),
    "python3",
  ].filter(Boolean);
  for (const bin of candidates) {
    if (pythonHasDeps(bin)) return bin;
  }
  throw new Error(
    "No Python interpreter with uvicorn + fastapi found. Set KEELWAY_PYTHON.",
  );
}

async function assertPortFree(port) {
  await new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once("error", () =>
      reject(new Error(`E2E port ${port} is in use; set KEELWAY_E2E_PORT.`)),
    );
    srv.listen(port, "127.0.0.1", () => srv.close(resolve));
  });
}

const pythonBin = findPythonBin();
await assertPortFree(PORT);

const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "keelway-e2e-"));
const homeDir = path.join(stateDir, "home");
const workspaceDir = path.join(stateDir, "workspace");
fs.mkdirSync(path.join(homeDir, ".keelway"), { recursive: true });
fs.mkdirSync(path.join(workspaceDir, ".keelway"), { recursive: true });

const token = `kw_e2e_${crypto.randomBytes(16).toString("hex")}`;
const apiBaseUrl = `http://127.0.0.1:${PORT}`;
const state = {
  apiBaseUrl,
  appUrl: `${apiBaseUrl}/app?token=${token}`,
  token,
  stateDir,
  homeDir,
  workspaceDir,
  runtimeDbPath: path.join(homeDir, ".keelway", "platform_runtime.db"),
  coreDbPath: path.join(homeDir, ".keelway", "keelway.db"),
  port: PORT,
};
fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));

const child = spawn(
  pythonBin,
  ["-m", "uvicorn", "core.main:app", "--host", "127.0.0.1", "--port", String(PORT)],
  {
    cwd: workspaceDir,
    env: {
      ...process.env,
      HOME: homeDir,
      PYTHONPATH: REPO_ROOT,
      KEELWAY_API_TOKEN: token,
      KEELWAY_RUNTIME_DB_PATH: state.runtimeDbPath,
      DATABASE_URL: `sqlite+aiosqlite:///${state.coreDbPath}`,
      AUTH_REQUIRED: "true",
      PYTHONUNBUFFERED: "1",
    },
    stdio: ["ignore", "inherit", "inherit"],
  },
);

child.on("exit", (code) => {
  console.error(`[serve-stack] uvicorn exited with code ${code}`);
  process.exit(code ?? 1);
});

process.on("SIGTERM", () => child.kill("SIGTERM"));
process.on("SIGINT", () => child.kill("SIGINT"));

console.log(`[serve-stack] ${apiBaseUrl} (state: ${STATE_PATH})`);
await sleep(86400000); // Playwright owns the lifecycle; park until killed.
