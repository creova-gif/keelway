/* APP-093 live evidence: real CDP keyboard events + network emulation.
   Reads instance.json from the verify-keelway launch. */
import fs from "node:fs";
import { withCdpPage } from "/Users/justinmafie/Documents/antigravity/mysterious-brahmagupta/keelway-worktrees/rel-070-rebase/.cursor/skills/verify-keelway/scripts/lib/cdp-browser.mjs";

const STATE = "/tmp/keelway-verify-app093";
const OUT = "/tmp/keelway-evidence-app093";
const inst = JSON.parse(fs.readFileSync(`${STATE}/instance.json`, "utf8"));
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const evidence = { startedAt: new Date().toISOString(), checks: [] };
const check = (name, detail, pass) => {
  evidence.checks.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} ${name} — ${detail}`);
};

// macOS-aware CDP key dispatch. modifiers: Alt=1 Ctrl=2 Meta=4 Shift=8
async function key(send, { key, code, vk, native, modifiers = 0, text }) {
  const base = { key, code, modifiers, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: native ?? vk };
  await send("Input.dispatchKeyEvent", { type: "keyDown", ...base, ...(text ? { text } : {}) });
  await send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
}

const describeFocus = `(() => {
  const el = document.activeElement;
  if (!el) return "none";
  const label = el.getAttribute("aria-label") || el.getAttribute("role") || "";
  const txt = (el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 48);
  return el.tagName + " | " + label + " | " + txt;
})()`;

await withCdpPage(inst, async ({ send, evalJson }) => {
  // -- 1. Focus baseline + Tab trail --------------------------------------
  const trail = [];
  for (let i = 0; i < 7; i++) {
    await key(send, { key: "Tab", code: "Tab", vk: 9, native: 48 });
    await sleep(120);
    trail.push(await evalJson(describeFocus));
  }
  evidence.tabTrail = trail;
  check(
    "Tab moves focus through interactive elements",
    trail.join(" ;; "),
    trail.every((t) => t !== "none" && !t.startsWith("BODY")),
  );

  // -- 2. F6 landmark cycling ----------------------------------------------
  const landmarks = [];
  for (let i = 0; i < 4; i++) {
    await key(send, { key: "F6", code: "F6", vk: 117, native: 97 });
    await sleep(120);
    landmarks.push(await evalJson(describeFocus));
  }
  evidence.f6Trail = landmarks;
  check(
    "F6 cycles landmark regions",
    landmarks.join(" ;; "),
    landmarks.every((t) => !t.startsWith("BODY")),
  );

  // -- 3. Cmd+K: palette focus-in + Escape restore -------------------------
  const invoker = await evalJson(describeFocus);
  await key(send, { key: "k", code: "KeyK", vk: 75, native: 40, modifiers: 4 });
  await sleep(400);
  const paletteFocus = await evalJson(describeFocus);
  const paletteOpen = await evalJson(`Boolean(document.querySelector('[role="dialog"]'))`);
  check("Cmd+K opens palette and focuses combobox", `open=${paletteOpen} focus=${paletteFocus}`,
    paletteOpen && /combobox|INPUT/.test(paletteFocus));

  await key(send, { key: "Escape", code: "Escape", vk: 27, native: 53 });
  await sleep(400);
  const restored = await evalJson(describeFocus);
  check("Escape closes palette and restores invoker focus", `before=${invoker} after=${restored}`,
    restored === invoker && !restored.startsWith("BODY"));

  // -- 4. Keyboard-driven view nav via palette (ArrowDown + Enter) ---------
  await key(send, { key: "k", code: "KeyK", vk: 75, native: 40, modifiers: 4 });
  await sleep(400);
  await send("Input.insertText", { text: ">security" });
  await sleep(300);
  await key(send, { key: "Enter", code: "Enter", vk: 13, native: 36 });
  await sleep(500);
  const afterNav = await evalJson(`({ url: location.search, title: document.title, h1: (document.querySelector("h1,h2")||{}).textContent || "" })`);
  evidence.paletteNav = afterNav;
  check("Palette Enter navigates + URL/title update", JSON.stringify(afterNav),
    /view=/.test(afterNav.url) && /^Keelway — /.test(afterNav.title));

  // -- 5. Offline/online emulation -> diagnostics + rehydrate --------------
  await send("Network.enable");
  await send("Network.emulateNetworkConditions", {
    offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
  });
  await sleep(600);
  await send("Network.emulateNetworkConditions", {
    offline: false, latency: 40, downloadThroughput: 5 * 1024 * 1024, uploadThroughput: 1024 * 1024,
  });
  await sleep(2500);
  const diagRaw = await evalJson(`localStorage.getItem("keelway.diagnostics")`);
  const diags = diagRaw ? JSON.parse(diagRaw) : [];
  evidence.diagnosticsAfterReconnect = diags.map((d) => ({ type: d.type, scope: d.scope }));
  const hasOffline = diags.some((d) => d.type === "api-failure" && d.scope === "connectivity");
  const hasReconnect = diags.some((d) => d.type === "reconnect");
  check("offline/online emulation records diagnostics",
    JSON.stringify(evidence.diagnosticsAfterReconnect),
    hasOffline && hasReconnect);

  const hydra = await evalJson(`fetch("/v1/platform/overview", { headers: { Authorization: "Bearer ${inst.token}" } }).then(r => r.status).catch(e => "ERR:" + e.message)`);
  check("API reachable after reconnect (rehydrated live state)", `GET /v1/platform/overview -> ${hydra}`, hydra === 200);
});

evidence.finishedAt = new Date().toISOString();
fs.writeFileSync(`${OUT}/keyboard-focus-connectivity.json`, JSON.stringify(evidence, null, 2));
const failures = evidence.checks.filter((c) => !c.pass);
console.log(`\n${evidence.checks.length - failures.length}/${evidence.checks.length} checks passed → ${OUT}/keyboard-focus-connectivity.json`);
process.exit(failures.length ? 1 : 0);
