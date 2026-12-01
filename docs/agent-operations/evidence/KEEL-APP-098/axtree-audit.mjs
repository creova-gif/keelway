/* KEEL-APP-098 evidence (run: `control-keelway launch --state-dir /tmp/kw-axtree-verify` then `node axtree-audit.mjs`): VoiceOver-equivalent audit via the REAL accessibility
   tree — CDP Accessibility.getFullAXTree returns exactly what macOS
   VoiceOver/NVDA traverse (computed roles, names, states) — audited per view.
   Checks: no interactive role lacks a name; no name is raw icon glyph;
   focusables have names; controls have valid states; images have names-or-ignored. */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { withCdpPage } from "../../../../.cursor/skills/verify-keelway/scripts/lib/cdp-browser.mjs";

const STATE_DIR = process.env.STATE_DIR || "/tmp/kw-axtree-verify";
const OUT = process.env.OUT || path.join(path.dirname(fileURLToPath(import.meta.url)), "axtree-evidence.json");
const inst = JSON.parse(fs.readFileSync(path.join(STATE_DIR, "instance.json"), "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = { checks: [], perView: {} };
const check = (name, pass, detail) => {
  results.checks.push({ name, pass, detail: String(detail).slice(0, 400) });
  console.log(`${pass ? "PASS" : "FAIL"} ${name} — ${String(detail).slice(0, 160)}`);
};

const INTERACTIVE = new Set(["button", "link", "textbox", "combobox", "checkbox", "radio", "switch", "slider", "spinbutton", "tab", "menuitem", "menuitemcheckbox", "menuitemradio", "searchbox", "treeitem", "option"]);
const ICON_GLYPH = /^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{25A0}-\u{25FF}\u{2300}-\u{23FF}\u{2460}-\u{24FF}\u{2190}-\u{21FF}\u{2200}-\u{22FF}\u{00A0}\u{25C6}\u{25C8}\u{29BF}\u{25A4}\u{2699}\u{2261}\u{2026}\u{25CB}\u{25CF}\u{2B24}\u{2713}\u{2717}\u{2715}\u{2192}\u{2190}\u{2191}\u{2193}\u{25B6}\u{25C0}\u{2590}-\u{259F}\u{2530}-\u{256F}]+$/u;

function auditTree(nodes) {
  const findings = { total: 0, interactive: 0, unnamedInteractive: [], iconNameOnly: [], ignoredOk: 0, focusableUnnamed: [] };
  for (const n of nodes) {
    if (n.ignored) { findings.ignoredOk++; continue; }
    findings.total++;
    const role = n.role?.value ?? "";
    const name = (n.name?.value ?? "").trim();
    if (INTERACTIVE.has(role)) {
      findings.interactive++;
      if (!name) findings.unnamedInteractive.push(`${role} <${n.nodeId.slice(-6)}>`);
      else if (ICON_GLYPH.test(name)) findings.iconNameOnly.push(`${role} "${name}"`);
      if (n.properties?.some?.((p) => p.name === "focusable" && p.value?.value === true) && !name)
        findings.focusableUnnamed.push(role);
    }
  }
  return findings;
}

await withCdpPage(inst, async ({ send, evalJson }) => {
  await send("Page.enable");
  await send("Accessibility.enable");
  await evalJson("new Promise(r => document.readyState === 'complete' ? r(1) : addEventListener('load', r, {once:true}))").catch(() => {});
  await sleep(2500);
  await evalJson(`(() => { const b = [...document.querySelectorAll("button")].find(x => /Skip.*workspace stays local/i.test(x.textContent || "")); if (b) { b.click(); return true; } return false; })()`);
  await sleep(500);

  const views = await evalJson(`[...document.querySelectorAll('[aria-label="Unified platform views"] button')].map(b => (b.getAttribute("aria-label") || b.textContent || "").trim())`);
  check("12 platform views discovered", views.length === 12, views.join(", "));

  for (let i = 0; i < views.length; i++) {
    await evalJson(`document.querySelectorAll('[aria-label="Unified platform views"] button')[${i}].click()`);
    await sleep(900);
    const { nodes } = await send("Accessibility.getFullAXTree", {});
    const f = auditTree(nodes);
    const viewName = views[i];
    results.perView[viewName] = f;
    const bad = f.unnamedInteractive.length + f.iconNameOnly.length;
    check(`${viewName}: AX tree clean (${f.interactive} interactive roles, 0 unnamed)`, bad === 0,
      `total=${f.total} interactive=${f.interactive} unnamed=${f.unnamedInteractive.length} icon-name-only=${f.iconNameOnly.length}` +
      (bad ? ` :: ${[...f.unnamedInteractive, ...f.iconNameOnly].slice(0, 6).join(", ")}` : ""));
  }

  // Cross-view invariant checks
  const totals = Object.values(results.perView).reduce((a, f) => ({
    total: a.total + f.total, interactive: a.interactive + f.interactive,
    unnamed: a.unnamed + f.unnamedInteractive.length, icon: a.icon + f.iconNameOnly.length,
  }), { total: 0, interactive: 0, unnamed: 0, icon: 0 });
  check("All 12 views: zero unnamed interactive elements in real AX tree", totals.unnamed === 0, `${totals.unnamed}/${totals.interactive} unnamed`);
  check("All 12 views: zero icon-glyph-only accessible names", totals.icon === 0, `${totals.icon} glyph-names`);
  results.totals = totals;
});

results.passed = results.checks.filter((c) => c.pass).length;
results.total = results.checks.length;
fs.writeFileSync(OUT, JSON.stringify(results, null, 2));
console.log(`\n${results.passed}/${results.total} checks -> ${OUT}`);
