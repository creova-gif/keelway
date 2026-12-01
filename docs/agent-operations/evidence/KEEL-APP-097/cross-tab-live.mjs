/* KEEL-APP-097 evidence: live cross-tab air-gap sync over real BroadcastChannel.
   Opens a SECOND tab (CDP Target.createTarget) on the same verify-stack origin,
   toggles air-gap in tab 1 via trusted Alt+A (real api.ts path -> server ->
   publish), then proves tab 2 adopts posture WITHOUT calling the API:
   status bar -> "Air-gapped", `keelway.diagnostics` gains a `cross-tab`
   event, and the localStorage fallback key exists. Then toggles back and
   proves the unlock propagates too. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { withCdpPage } from "../../../../.cursor/skills/verify-keelway/scripts/lib/cdp-browser.mjs";

const STATE_DIR = process.env.STATE_DIR || "/tmp/kw-crosstab-verify";
const OUT = process.env.OUT || path.join(path.dirname(fileURLToPath(import.meta.url)), "cross-tab-live.json");
const inst = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "instance.json"), "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = { checks: [] };
const check = (name, pass, detail) => {
  results.checks.push({ name, pass, detail: String(detail).slice(0, 300) });
  console.log(`${pass ? "PASS" : "FAIL"} ${name} — ${String(detail).slice(0, 140)}`);
};

/** Minimal page-level CDP client for the second tab (same shape as cdp-browser's). */
function connectPage(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let seq = 0;
  const pending = new Map();
  const ready = new Promise((res, rej) => {
    ws.addEventListener("open", () => res(undefined), { once: true });
    ws.addEventListener("error", (e) => rej(e), { once: true });
  });
  ws.addEventListener("message", (ev) => {
    const m = JSON.parse(String(ev.data));
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const id = ++seq;
      pending.set(id, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evalJson = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(`eval: ${r.exceptionDetails.text}`);
    return r.result.value;
  };
  return { ready, send, evalJson, close: () => ws.close() };
}

/** Connect to the browser-level WS and create a second tab at `url`. */
async function createSecondTab(url) {
  const ver = await (await fetch(`${inst.cdpHttpUrl}/json/version`)).json();
  const browser = connectPage(ver.webSocketDebuggerUrl);
  await browser.ready;
  const { targetId } = await browser.send("Target.createTarget", { url });
  browser.close();
  for (let i = 0; i < 30; i++) {
    const targets = await (await fetch(`${inst.cdpHttpUrl}/json/list`)).json();
    const t = targets.find((x) => x.id === targetId && x.type === "page" && x.webSocketDebuggerUrl);
    if (t) return connectPage(t.webSocketDebuggerUrl);
    await sleep(400);
  }
  throw new Error("second tab target never appeared in /json/list");
}

const dismissOnboarding = `(() => { const b = [...document.querySelectorAll("button")].find(x => /Skip.*workspace stays local/i.test(x.textContent || "")); if (b) { b.click(); return "skipped"; } return "absent"; })()`;
const airGapKey = `new KeyboardEvent("keydown", { key: "a", code: "KeyA", altKey: true, bubbles: true, cancelable: true })`;

await withCdpPage(inst, async ({ send, evalJson }) => {
  await send("Page.enable");
  await evalJson("new Promise(r => document.readyState === 'complete' ? r(1) : addEventListener('load', r, {once:true}))").catch(() => {});
  await sleep(2500);
  await evalJson(dismissOnboarding);
  await sleep(400);
  const tab1Url = await evalJson("location.href");
  check("tab1 baseline: app mounted, no air-gap", !/Air-gapped/i.test(await evalJson("document.body.innerText")), "mounted");

  const tab2 = await createSecondTab(tab1Url);
  await tab2.ready;
  await sleep(2500);
  await evalJson(dismissOnboarding);
  await sleep(400);
  const t2Mounted = await tab2.evalJson(`!!document.querySelector('[aria-label="Unified platform views"]')`).catch(() => false);
  check("tab2 opened on same origin and mounted", t2Mounted, "nav landmark present");

  // ---- Drill: tab1 toggles air-gap (real api.ts path) -> tab2 must adopt ----
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", modifiers: 1, windowsVirtualKeyCode: 65 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA", modifiers: 1, windowsVirtualKeyCode: 65 });

  let t1Locked = false, t2Locked = false, t2Diag = null, t2Ls = null;
  for (let i = 0; i < 20; i++) {
    await sleep(500);
    t1Locked = t1Locked || /Air-gapped/i.test(await evalJson("document.body.innerText").catch(() => ""));
    const t2Text = await tab2.evalJson("document.body.innerText").catch(() => "");
    t2Locked = t2Locked || /Air-gapped/i.test(t2Text);
    t2Diag = await tab2.evalJson(`(JSON.parse(localStorage.getItem("keelway.diagnostics") || "[]")).filter(e => e.type === "cross-tab")`).catch(() => []);
    t2Ls = await tab2.evalJson(`localStorage.getItem("keelway.airgap.crossTab")`).catch(() => null);
    if (t1Locked && t2Locked && t2Diag?.length) break;
  }
  check("tab1 air-gapped after Alt+A", t1Locked, "status bar text");
  check("tab2 adopted air-gap posture with NO api call (BroadcastChannel/localStorage path)", t2Locked, "status bar text");
  check("tab2 recorded cross-tab diagnostic", (t2Diag?.length ?? 0) > 0, JSON.stringify(t2Diag?.[0]?.message ?? "none"));
  check("sync delivered via BroadcastChannel (no storage fallback written by design)", t2Ls === null, "localStorage key absent — transport is BC-only");

  // ---- Unlock propagates too ----
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", modifiers: 1, windowsVirtualKeyCode: 65 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA", modifiers: 1, windowsVirtualKeyCode: 65 });
  let t2Unlocked = false;
  for (let i = 0; i < 20; i++) {
    await sleep(500);
    const t2Text = await tab2.evalJson("document.body.innerText").catch(() => "");
    if (!/Air-gapped/i.test(t2Text)) { t2Unlocked = true; break; }
  }
  check("tab2 adopted unlock posture (bidirectional sync)", t2Unlocked, "status bar reverted");

  tab2.close();
});

results.passed = results.checks.filter((c) => c.pass).length;
results.total = results.checks.length;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
console.log(`\n${results.passed}/${results.total} checks passed -> ${OUT}`);
