/* KEEL-APP-096 evidence: live view-crash fault injection + TBT instrumentation.
   A) arm __KEELWAY_FAULT_VIEW__ on the live stack -> navigate -> prove the
      ViewErrorBoundary catches, shell survives, diagnostic records, recovery works
   B) PerformanceObserver longtask capture across a 12-view sweep -> real TBT */
import fs from "node:fs";
import { withCdpPage } from "/Users/justinmafie/Documents/antigravity/mysterious-brahmagupta/keelway-worktrees/rel-070-rebase/.cursor/skills/verify-keelway/scripts/lib/cdp-browser.mjs";

const inst = JSON.parse(fs.readFileSync("/tmp/keelway-verify-p1/instance.json", "utf8"));
fs.mkdirSync("/tmp/keelway-evidence-p2", { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = { checks: [], faultDrill: {}, tbt: {} };
const check = (name, pass, detail) => {
  results.checks.push({ name, pass, detail: String(detail).slice(0, 300) });
  console.log(`${pass ? "PASS" : "FAIL"} ${name} — ${String(detail).slice(0, 140)}`);
};

await withCdpPage(inst, async ({ send, evalJson }) => {
  await send("Page.enable");
  await evalJson("new Promise(r => document.readyState === 'complete' ? r(1) : addEventListener('load', r, {once:true}))").catch(() => {});
  await sleep(2500);
  await evalJson(`(() => { const b = [...document.querySelectorAll("button")].find(x => /Skip.*workspace stays local/i.test(x.textContent || "")); if (b) b.click(); return true; })()`);
  await sleep(500);

  // Install longtask observer BEFORE the sweep.
  await evalJson(`(() => {
    window.__longtasks = [];
    try {
      const po = new PerformanceObserver(list => {
        for (const e of list.getEntries()) window.__longtasks.push({ dur: e.duration, name: e.name, start: e.startTime });
      });
      po.observe({ type: "longtask", buffered: true });
      return "armed";
    } catch (e) { return "unsupported:" + e.message; }
  })()`);

  // ---- A. 12-view sweep while the observer records ----------------------
  const views = await evalJson(`[...document.querySelectorAll('[aria-label="Unified platform views"] button')].map(b => (b.getAttribute("aria-label") || b.textContent || "").trim())`);
  for (const v of views) {
    await evalJson(`(() => {
      const b = [...document.querySelectorAll('[aria-label="Unified platform views"] button')].find(x => (x.getAttribute("aria-label") || x.textContent || "").trim() === ${JSON.stringify("${v}")}.replace("${v}", ${JSON.stringify("")}) || x.textContent.trim() === ${"v"});
      return true; })()`).catch(() => {});
    // simpler: click by index below
  }
  // Click each nav button by index (robust).
  for (let i = 0; i < views.length; i++) {
    await evalJson(`document.querySelectorAll('[aria-label="Unified platform views"] button')[${i}].click()`);
    await sleep(700);
  }
  await sleep(800);
  const lt = await evalJson(`window.__longtasks || []`);
  const tbt = lt.reduce((acc, e) => acc + Math.max(0, e.dur - 50), 0);
  const sweepMs = await evalJson(`performance.now()`);
  results.tbt = { longtaskCount: lt.length, totalBlockingMs: Math.round(tbt), tasks: lt.slice(0, 10), sweepClockMs: Math.round(sweepMs) };
  check("TBT across 12-view sweep < 600ms (prod dist, idle-bound UI)", tbt < 600, `tbt=${Math.round(tbt)}ms longtasks=${lt.length}`);

  // ---- B. Live fault injection ------------------------------------------
  // Arm fault on Agents view, navigate there -> boundary must catch.
  await evalJson(`window.__KEELWAY_FAULT_VIEW__ = "agents"; true`);
  const agentsIdx = views.findIndex(v => /Agents/.test(v));
  await evalJson(`document.querySelectorAll('[aria-label="Unified platform views"] button')[${agentsIdx}].click()`);
  await sleep(900);

  const fallbackShown = await evalJson(`document.body.textContent.includes("This view hit a rendering error")`);
  check("View crash -> boundary fallback renders (live dist)", fallbackShown, `fallback=${fallbackShown}`);

  const shellAlive = await evalJson(`Boolean(document.querySelector('[aria-label="Unified platform views"]')) && document.querySelectorAll("nav").length >= 1`);
  check("Shell survives a view crash (nav + chrome intact)", shellAlive, `navIntact=${shellAlive}`);

  await sleep(400);
  const diags = await evalJson(`(JSON.parse(localStorage.getItem("keelway.diagnostics") || "[]")).map(d => d.type + "/" + d.scope)`);
  const hasRenderErr = diags.some(d => d.startsWith("render-error"));
  check("render-error diagnostic recorded (sanitized, local-only)", hasRenderErr, diags.slice(-5).join(" | ") || "empty");

  // Recovery: "Return to IDE" -> navigates, boundary resets.
  await evalJson(`(() => { const b = [...document.querySelectorAll("button")].find(x => /Return to IDE/.test(x.textContent || "")); if (b) b.click(); return true; })()`);
  await sleep(700);
  const viewAfterRecovery = await evalJson(`new URLSearchParams(location.search).get("view")`);
  const recoveredNoFallback = await evalJson(`!document.body.textContent.includes("This view hit a rendering error")`);
  check("Recovery action navigates to IDE", viewAfterRecovery === "ide", `view=${viewAfterRecovery}`);
  check("Boundary resets after recovery navigation", recoveredNoFallback, `fallbackGone=${recoveredNoFallback}`);

  // Unarm, go back to Agents -> real view renders (no crash loop).
  await evalJson(`delete window.__KEELWAY_FAULT_VIEW__; true`);
  await evalJson(`document.querySelectorAll('[aria-label="Unified platform views"] button')[${agentsIdx}].click()`);
  await sleep(900);
  const agentsOk = await evalJson(`new URLSearchParams(location.search).get("view") === "agents" && !document.body.textContent.includes("This view hit a rendering error")`);
  check("View renders normally after fault disarmed", agentsOk, `ok=${agentsOk}`);
});

fs.writeFileSync("/tmp/keelway-evidence-p2/fault-tbt-evidence.json", JSON.stringify(results, null, 2));
const pass = results.checks.filter(c => c.pass).length;
console.log(`\n${pass}/${results.checks.length} checks passed → /tmp/keelway-evidence-p2/fault-tbt-evidence.json`);
process.exit(pass === results.checks.length ? 0 : 1);
