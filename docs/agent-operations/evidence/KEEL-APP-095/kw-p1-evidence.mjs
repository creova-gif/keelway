/* P1 evidence bundle on the packaged dist (verify-keelway live stack):
   A) per-view DOM a11y sweep across all 12 platform views
   B) real perf metrics via CDP Performance domain + resource timing
   C) backend-kill resilience drill: SIGTERM uvicorn mid-session, prove the
      SPA stays interactive and records failures honestly. */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { withCdpPage } from "../../../../.cursor/skills/verify-keelway/scripts/lib/cdp-browser.mjs";

// Usage: launch a stack first —
//   ./.cursor/skills/verify-keelway/scripts/control-keelway launch --state-dir /tmp/keelway-verify-p1
// then: KW_STATE=/tmp/keelway-verify-p1 KW_OUT=/tmp/keelway-evidence-p1 node kw-p1-evidence.mjs
const EVDIR = fileURLToPath(new URL(".", import.meta.url));
const STATE = process.env.KW_STATE || "/tmp/keelway-verify-p1";
const OUT = process.env.KW_OUT || `${EVDIR}/out`;
const inst = JSON.parse(fs.readFileSync(`${STATE}/instance.json`, "utf8"));
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = { a11yPerView: {}, perf: {}, resilience: {}, checks: [] };
const check = (name, pass, detail) => {
  results.checks.push({ name, pass, detail: String(detail).slice(0, 300) });
  console.log(`${pass ? "PASS" : "FAIL"} ${name} — ${String(detail).slice(0, 140)}`);
};

const auditExpr = `(() => {
  const res = { unnamed: 0, unnamedSample: [], landmarks: {}, liveRegions: 0, headingSkips: 0, inputsNoLabel: 0, imgsNoAlt: 0 };
  const interactive = document.querySelectorAll('button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="switch"], [tabindex]:not([tabindex="-1"])');
  for (const el of interactive) {
    if (el.closest('[aria-hidden="true"]')) continue;
    const name = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || (el.textContent || "").trim() || (el.getAttribute("placeholder") || "") || (el.value || "");
    if (!name || !String(name).trim()) { res.unnamed++; if (res.unnamedSample.length < 4) res.unnamedSample.push(el.tagName + "|" + el.outerHTML.slice(0, 60)); }
  }
  for (const [k, sel] of Object.entries({ banner: "header,[role=banner]", navigation: "nav,[role=navigation]", main: "main,[role=main]", complementary: "aside,[role=complementary]", contentinfo: "footer,[role=contentinfo]" })) {
    res.landmarks[k] = document.querySelectorAll(sel).length;
  }
  res.liveRegions = document.querySelectorAll('[aria-live],[role=status],[role=alert]').length;
  const hs = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map(h => +h.tagName[1]);
  res.headingSkips = hs.reduce((a, c, i) => (i > 0 && c - hs[i - 1] > 1 ? a + 1 : a), 0);
  for (const img of document.querySelectorAll("img")) if (img.getAttribute("alt") === null && !img.closest('[aria-hidden="true"]')) res.imgsNoAlt++;
  for (const inp of document.querySelectorAll("input:not([type=hidden]),select,textarea")) {
    if (inp.closest('[aria-hidden="true"]')) continue;
    const ok = inp.getAttribute("aria-label") || inp.getAttribute("aria-labelledby") || inp.getAttribute("placeholder") || (inp.id && document.querySelector('label[for="' + inp.id + '"]')) || inp.closest("label");
    if (!ok) res.inputsNoLabel++;
  }
  return res;
})()`;

await withCdpPage(inst, async ({ send, evalJson }) => {
  // ---- B-first: reload and capture load-time LCP before any input ---
  await send("Page.reload", { ignoreCache: true });
  await sleep(2500);
  const perf = await evalJson(`(async () => {
    const navEntry = performance.getEntriesByType("navigation")[0] || {};
    const paints = Object.fromEntries(performance.getEntriesByType("paint").map(p => [p.name, Math.round(p.startTime)]));
    let lcp = null;
    try {
      lcp = await new Promise((resolve) => {
        new PerformanceObserver((list) => {
          const entries = list.getEntries();
          resolve(entries.length ? Math.round(entries.at(-1).startTime) : null);
        }).observe({ type: "largest-contentful-paint", buffered: true });
        setTimeout(() => resolve(null), 1200);
      });
    } catch { lcp = null; }
    const resources = performance.getEntriesByType("resource")
      .filter(r => r.name.includes("/assets/"))
      .map(r => ({ name: r.name.split("/").pop(), bytes: r.transferSize || r.encodedBodySize, dur: Math.round(r.duration) }));
    return {
      ttfb: Math.round(navEntry.responseStart ?? -1),
      domInteractive: Math.round(navEntry.domInteractive ?? -1),
      domComplete: Math.round(navEntry.domComplete ?? -1),
      fcp: paints["first-contentful-paint"] ?? null,
      lcp,
      jsHeapMB: +(performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) : -1),
      domNodes: document.getElementsByTagName("*").length,
      assets: resources,
      totalAssetKB: Math.round(resources.reduce((a, r) => a + r.bytes, 0) / 1024),
    };
  })()`);
  results.perf = perf;
  check("FCP < 1.8s (packaged SPA on loopback)", perf.fcp !== null && perf.fcp < 1800, `fcp=${perf.fcp}ms ttfb=${perf.ttfb}ms domComplete=${perf.domComplete}ms`);
  check("LCP < 2.5s (Core Web Vitals 'good')", perf.lcp !== null && perf.lcp < 2500, `lcp=${perf.lcp}ms`);
  check("Transfer size sane (<1.5MB on wire for main+chunks)", perf.totalAssetKB < 1536, `assets=${perf.totalAssetKB}KB across ${perf.assets.length} files`);

  // ---- A. Per-view a11y sweep --------------------------------------
  // Dismiss onboarding modal first — it confounds everything below.
  await evalJson(`(() => {
    const b = [...document.querySelectorAll("button")].find(x => /Skip.*workspace stays local/i.test(x.textContent || ""));
    if (b) b.click();
    return true;
  })()`);
  await sleep(500);

  // Get the view nav's accessible names first.
  const navButtons = await evalJson(`(() => {
    const nav = document.querySelector('[aria-label="Unified platform views"]') || document.querySelector("nav");
    return nav ? [...nav.querySelectorAll("button")].map(b => (b.getAttribute("aria-label") || b.textContent || "").trim()).filter(Boolean) : [];
  })()`);
  check("View nav exposes 12 view buttons", navButtons.length === 12, navButtons.join(", "));

  for (const label of navButtons) {
    await evalJson(`(() => {
      const nav = document.querySelector('[aria-label="Unified platform views"]');
      const b = [...nav.querySelectorAll("button")].find(x => (x.getAttribute("aria-label") || x.textContent || "").trim() === ${JSON.stringify(label)});
      if (!b) throw new Error("no button for " + ${JSON.stringify(label)});
      b.click();
      return true;
    })()`);
    await sleep(650);
    const view = await evalJson(`({ view: new URLSearchParams(location.search).get("view"), title: document.title })`);
    const audit = await evalJson(auditExpr);
    results.a11yPerView[label] = { ...view, ...audit };
    check(`a11y sweep: ${label}`,
      audit.unnamed === 0 && audit.inputsNoLabel === 0 && audit.imgsNoAlt === 0 && audit.headingSkips === 0,
      `view=${view.view} unnamed=${audit.unnamed} noLabel=${audit.inputsNoLabel} noAlt=${audit.imgsNoAlt} hSkips=${audit.headingSkips} lm=${JSON.stringify(audit.landmarks)}`);
  }

  // JS heap after the full 12-view sweep (memory growth evidence)
  const heapAfter = await evalJson(`+(performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) : -1)`);
  results.perf.jsHeapAfterSweepMB = heapAfter;
  check("JS heap < 100MB after all-views sweep", heapAfter > 0 && heapAfter < 100, `heap=${heapAfter}MB`);

  // ---- C. Backend-kill resilience drill ------------------------------
  process.kill(inst.serverPid, "SIGTERM");
  await sleep(1500);

  const apiResult = await evalJson(`fetch("/v1/platform/overview", { headers: { Authorization: "Bearer ${inst.token}" } }).then(r => "status:" + r.status).catch(() => "network-fail")`);
  check("API unreachable after backend SIGTERM", apiResult === "network-fail", `GET /v1/platform/overview -> ${apiResult}`);

  // UI must stay interactive: palette opens via real Cmd+K, views still render.
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "k", code: "KeyK", modifiers: 4, windowsVirtualKeyCode: 75 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "k", code: "KeyK", modifiers: 4, windowsVirtualKeyCode: 75 });
  await sleep(500);
  const paletteUp = await evalJson(`Boolean(document.querySelector('[role="dialog"] input[role="combobox"]'))`);
  check("Palette still opens with backend dead (SPA interactive)", paletteUp, `combobox=${paletteUp}`);
  // Close the palette — global shortcuts are suppressed while a dialog is open.
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(400);

  const navWorks = await evalJson(`(() => {
    const nav = document.querySelector('[aria-label="Unified platform views"]');
    if (!nav) return "no-nav";
    const b = [...nav.querySelectorAll("button")].find(x => /IDE/.test(x.textContent || ""));
    if (!b) return "no-ide-button";
    b.click();
    return new URLSearchParams(location.search).get("view") || "pending";
  })()`);
  await sleep(500);
  const viewAfter = await evalJson(`new URLSearchParams(location.search).get("view")`);
  check("View navigation works with backend dead", viewAfter === "ide" || navWorks === "ide", `nav=${navWorks} view=${viewAfter}`);

  // Drive a REAL api.ts path: Alt+A toggles Air Gap -> toggleAirGap POST ->
  // requestSameOriginDecoded -> network fail -> api-failure diagnostic +
  // honest revert to previous state.
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "a", code: "KeyA", modifiers: 1, windowsVirtualKeyCode: 65 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "a", code: "KeyA", modifiers: 1, windowsVirtualKeyCode: 65 });
  await sleep(1500);
  const diags = await evalJson(`(JSON.parse(localStorage.getItem("keelway.diagnostics") || "[]")).map(d => d.type + "/" + d.scope)`);
  const agentsRendered = await evalJson(`Boolean(document.querySelector("main")) && document.body.textContent.length > 500`);
  results.resilience = { apiResult, paletteUp, viewAfter, diags, agentsRendered };
  check("api-failure diagnostic recorded via real api path post-kill",
    diags.some(d => d.startsWith("api-failure")),
    diags.slice(-6).join(" | ") || "empty buffer");
  check("Agents view renders honestly with backend dead", agentsRendered, `rendered=${agentsRendered}`);
});

fs.writeFileSync(`${OUT}/p1-evidence.json`, JSON.stringify(results, null, 2));
const fails = results.checks.filter(c => !c.pass);
console.log(`\n${results.checks.length - fails.length}/${results.checks.length} checks passed → ${OUT}/p1-evidence.json`);
process.exit(fails.length ? 1 : 0);
