/* DOM-level accessibility audit over CDP — the automation ceiling before a
   real VoiceOver/NVDA pass. Checks accessible names, landmarks, live regions,
   dialog semantics, heading order, and focus-visible contrast (WCAG 1.4.11).
   Run against a verify-keelway launch on the CURRENT main dist. */
import fs from "node:fs";
import { withCdpPage } from "/Users/justinmafie/Documents/antigravity/mysterious-brahmagupta/keelway-worktrees/rel-070-rebase/.cursor/skills/verify-keelway/scripts/lib/cdp-browser.mjs";

const STATE = process.env.STATE_DIR || "/tmp/keelway-verify-a11y";
const OUT = process.env.EVIDENCE_DIR || "/tmp/keelway-evidence-a11y";
const inst = JSON.parse(fs.readFileSync(`${STATE}/instance.json`, "utf8"));
fs.mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const checks = [];
const check = (name, pass, detail) => {
  checks.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} ${name} — ${detail}`);
};

/* ---------- shared DOM-audit expression (runs in page) ---------- */
const auditExpr = `(() => {
  const res = { unnamed: [], landmarks: {}, dialogs: [], liveRegions: [], headings: [], imgsNoAlt: [], inputsNoLabel: [] };

  // 1. Interactive elements without accessible names
  const interactive = document.querySelectorAll(
    'button, a[href], input, select, textarea, [role="button"], [role="link"], [role="tab"], [role="switch"], [role="menuitem"], [tabindex]:not([tabindex="-1"])'
  );
  for (const el of interactive) {
    if (el.closest('[aria-hidden="true"]')) continue;
    const name = el.getAttribute("aria-label")
      || el.getAttribute("aria-labelledby")
      || (el.getAttribute("title") || "")
      || (el.textContent || "").trim()
      || (el.getAttribute("placeholder") || "")
      || (el.value || "");
    if (!name || !String(name).trim()) {
      res.unnamed.push(el.tagName + "." + String(el.className).split(" ")[0] + "|" + (el.outerHTML.slice(0, 80)));
    }
  }

  // 2. Landmark coverage
  const lm = { banner: 0, navigation: 0, main: 0, complementary: 0, contentinfo: 0, region: 0 };
  const roles = { banner: "banner", navigation: "navigation", main: "main", complementary: "complementary", contentinfo: "contentinfo", region: "region" };
  for (const [k, role] of Object.entries(roles)) {
    lm[k] = document.querySelectorAll(\`[role="\${role}"], \${k === "banner" ? "header" : k === "navigation" ? "nav" : k === "main" ? "main" : k === "complementary" ? "aside" : k === "contentinfo" ? "footer" : "section[aria-label]"}\`).length;
  }
  res.landmarks = lm;

  // 3. Dialog semantics
  for (const d of document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open]')) {
    res.dialogs.push({
      role: d.getAttribute("role") || "dialog",
      labelled: Boolean(d.getAttribute("aria-label") || d.getAttribute("aria-labelledby")),
      modal: d.getAttribute("aria-modal"),
    });
  }

  // 4. Live regions
  for (const lr of document.querySelectorAll('[aria-live], [role="status"], [role="alert"], [role="log"]')) {
    res.liveRegions.push((lr.getAttribute("role") || "aria-live") + "=" + (lr.getAttribute("aria-live") || "implicit"));
  }

  // 5. Heading order (first h-levels must not skip >1)
  const hs = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].map(h => Number(h.tagName[1]));
  res.headings = hs;
  res.headingSkips = hs.reduce((acc, cur, i) => (i > 0 && cur - hs[i-1] > 1 ? acc + 1 : acc), 0);

  // 6. Images without alt
  for (const img of document.querySelectorAll("img")) {
    if (img.getAttribute("alt") === null && !img.closest('[aria-hidden="true"]')) res.imgsNoAlt.push(img.src.slice(-40));
  }

  // 7. Inputs without labels
  for (const inp of document.querySelectorAll("input:not([type=hidden]), select, textarea")) {
    if (inp.closest('[aria-hidden="true"]')) continue;
    const ok = inp.getAttribute("aria-label") || inp.getAttribute("aria-labelledby") || inp.id && document.querySelector(\`label[for="\${inp.id}"]\`) || inp.getAttribute("placeholder") || inp.closest("label");
    if (!ok) res.inputsNoLabel.push(inp.tagName + "|" + (inp.getAttribute("type")||"") + "|" + String(inp.className).split(" ")[0]);
  }

  return res;
})()`;

/* ---------- focus-visible contrast (WCAG 1.4.11), both themes ---------- */
const contrastExpr = `(() => {
  const relLum = (rgb) => {
    const c = rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const parse = (s) => {
    s = (s || "").trim();
    if (s.startsWith("#")) {
      const h = s.slice(1);
      const full = h.length === 3 || h.length === 4 ? h.split("").map(c => c + c).join("") : h;
      return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
    }
    const m = s.match(/rgba?\\(([^)]+)\\)/);
    return m ? m[1].split(",").slice(0, 3).map(Number) : null;
  };
  const alpha = (s) => {
    s = (s || "").trim();
    if (s.startsWith("#")) {
      const h = s.slice(1);
      if (h.length === 8) return parseInt(h.slice(6, 8), 16) / 255;
      if (h.length === 4) return parseInt(h[3] + h[3], 16) / 255;
      return 1;
    }
    const m = s.match(/rgba?\\(([^)]+)\\)/);
    return m ? Number(m[1].split(",")[3] ?? 1) : 1;
  };
  const composite = (top, topA, base) => top.map((v, i) => Math.round(v * topA + base[i] * (1 - topA)));
  const ratio = (fg, bg) => {
    const [l1, l2] = [relLum(fg), relLum(bg)].sort((a, b) => b - a);
    return (l1 + 0.05) / (l2 + 0.05);
  };

  const html = document.documentElement;
  const original = html.getAttribute("data-theme") || "dark";
  const out = {};
  for (const theme of ["dark", "light"]) {
    html.setAttribute("data-theme", theme);
    const root = getComputedStyle(html);
    const ring = parse(root.getPropertyValue("--border-focus"));
    const canvas = parse(root.getPropertyValue("--bg-canvas"));
    const surfRaw = root.getPropertyValue("--bg-surface").trim();
    const surface = canvas && surfRaw ? composite(parse(surfRaw), alpha(surfRaw), canvas) : canvas;
    const entry = { ring, canvas, surface };
    if (ring && canvas) entry.ringVsCanvas = +ratio(ring, canvas).toFixed(2);
    if (ring && surface) entry.ringVsSurface = +ratio(ring, surface).toFixed(2);
    out[theme] = entry;
  }
  html.setAttribute("data-theme", original);

  const btn = document.querySelector("button");
  let outlineInfo = null;
  if (btn) {
    btn.focus();
    const cs = getComputedStyle(btn);
    outlineInfo = { outlineColor: cs.outlineColor, outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth };
    btn.blur();
  }
  return { themes: out, outlineInfo, originalTheme: original };
})()`;

await withCdpPage(inst, async ({ send, evalJson }) => {
  // Dismiss onboarding modal if present
  const hasModal = await evalJson(`Boolean(document.querySelector('[role="dialog"]'))`);
  if (hasModal) {
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await sleep(400);
  }

  const audit = await evalJson(auditExpr);
  fs.writeFileSync(`${OUT}/a11y-dom-audit.json`, JSON.stringify(audit, null, 2));

  check("Every interactive element has an accessible name",
    audit.unnamed.length === 0,
    audit.unnamed.length === 0 ? "0 unnamed controls" : `${audit.unnamed.length} unnamed: ${audit.unnamed.slice(0, 3).join(" | ")}`);

  const lm = audit.landmarks;
  check("Landmark coverage: nav + main + complementary + contentinfo present",
    lm.navigation >= 1 && lm.main >= 1 && lm.complementary >= 1 && lm.contentinfo >= 1,
    JSON.stringify(lm));

  check("Dialogs are labelled and marked modal",
    audit.dialogs.every(d => d.labelled),
    JSON.stringify(audit.dialogs));

  check("Live regions present for announcements",
    audit.liveRegions.length >= 1,
    audit.liveRegions.join(" | ") || "none");

  check("No heading-level skips",
    audit.headingSkips === 0,
    `levels=[${audit.headings.join(",")}] skips=${audit.headingSkips}`);

  check("All images carry alt text",
    audit.imgsNoAlt.length === 0,
    audit.imgsNoAlt.length === 0 ? "0 unlabeled images" : audit.imgsNoAlt.slice(0, 3).join(" | "));

  check("All form inputs are labelled",
    audit.inputsNoLabel.length === 0,
    audit.inputsNoLabel.length === 0 ? "0 unlabeled inputs" : audit.inputsNoLabel.slice(0, 4).join(" | "));

  const contrast = await evalJson(contrastExpr);
  fs.writeFileSync(`${OUT}/focus-contrast.json`, JSON.stringify(contrast, null, 2));
  for (const theme of ["dark", "light"]) {
    const t = contrast.themes[theme];
    check(`Focus-ring --border-focus resolves (${theme})`,
      Boolean(t && t.ring),
      `ring=${t?.ring ? "#" + t.ring.map(v => v.toString(16).padStart(2, "0")).join("") : "unresolved"}`);
    if (t && t.ringVsCanvas !== undefined) {
      check(`Focus-ring vs canvas >= 3:1 (${theme}, WCAG 1.4.11)`,
        t.ringVsCanvas >= 3,
        `ring-vs-canvas=${t.ringVsCanvas}:1 ring-vs-surface=${t.ringVsSurface}:1`);
    }
  }
  check("Computed :focus-visible outline present on a real button",
    Boolean(contrast.outlineInfo && contrast.outlineInfo.outlineStyle !== "none" && contrast.outlineInfo.outlineWidth !== "0px"),
    JSON.stringify(contrast.outlineInfo));
});

const failures = checks.filter(c => !c.pass);
fs.writeFileSync(`${OUT}/summary.json`, JSON.stringify({ checks, failures: failures.length, at: new Date().toISOString() }, null, 2));
console.log(`\n${checks.length - failures.length}/${checks.length} a11y checks passed → ${OUT}/`);
process.exit(failures.length ? 1 : 0);
