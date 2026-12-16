import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { APIRequestContext } from "@playwright/test";

export interface StackState {
  apiBaseUrl: string;
  appUrl: string;
  token: string;
  stateDir: string;
  homeDir: string;
  workspaceDir: string;
  runtimeDbPath: string;
  coreDbPath: string;
  port: number;
}

const STATE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".stack-state.json",
);

export function readStackState(): StackState {
  return JSON.parse(fs.readFileSync(STATE_PATH, "utf8")) as StackState;
}

export function apiHeaders(st: StackState): Record<string, string> {
  return { Authorization: `Bearer ${st.token}` };
}

export async function apiJson<T = unknown>(
  request: APIRequestContext,
  st: StackState,
  apiPath: string,
  init?: { method?: string; data?: unknown },
): Promise<T> {
  const res = await request.fetch(`${st.apiBaseUrl}${apiPath}`, {
    method: init?.method ?? "GET",
    headers: apiHeaders(st),
    data: init?.data,
  });
  if (!res.ok()) {
    throw new Error(
      `${init?.method ?? "GET"} ${apiPath} -> HTTP ${res.status()}: ${await res.text()}`,
    );
  }
  return (await res.json()) as T;
}
