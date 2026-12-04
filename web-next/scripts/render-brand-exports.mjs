/**
 * Brand asset generator — Keelway + Sorvex Labs.
 *
 * Emits SVG sources + PNG renders for:
 *   - canonical brand PNG exports (docs/design/assets/brand/png/)
 *   - export pack: logo / social / promo / carousel per brand
 *     (docs/design/assets/brand/exports/<brand>/<use>/)
 *   - desktop app icons (desktop/src-tauri/icons/)
 *
 * Run from web-next/:  node scripts/render-brand-exports.mjs
 * Requires sharp (already a devDependency of this workspace).
 */
import sharp from "sharp";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB_NEXT = join(HERE, "..");
const REPO = join(WEB_NEXT, "..");
const BRAND_DIR = join(REPO, "docs/design/assets/brand");
const EXPORT_DIR = join(BRAND_DIR, "exports");
const ICONS_DIR = join(REPO, "desktop/src-tauri/icons");

/* ------------------------------------------------------------------ */
/* Brand tokens                                                        */
/* ------------------------------------------------------------------ */

const BRANDS = {
  keelway: {
    key: "keelway",
    name: "Keelway",
    accent: "#C9A45C",
    accentDeep: "#A8854A",
    ink: "#F4F5F5",
    muted: "#8A919C",
    faint: "#5D6268",
    canvas: "#08090A",
    surface: "#14161A",
    rule: "rgba(255,255,255,0.08)",
    wordmarkFile: "keelway-wordmark.svg",
    slides: [
      {
        eyebrow: "KEELWAY — 01 / 05",
        head: "Your agents.\nYour infrastructure.",
        body: "Local inference, governed cloud routing, and a signed receipt for every action.",
      },
      {
        eyebrow: "KEELWAY — 02 / 05",
        head: "Agents on\nyour hardware",
        body: "Open-weight models via local Ollama or private vLLM clusters. Air-gap policy reads egress = 0 bytes.",
      },
      {
        eyebrow: "KEELWAY — 03 / 05",
        head: "A receipt\nfor every action",
        body: "Hash-chained Merkle flight recorder. Every run provable, every gate explicit, every byte accounted.",
      },
      {
        eyebrow: "KEELWAY — 04 / 05",
        head: "Governed,\nnot guessed",
        body: "Cedar policy, P-10 human gates, scoped approvals. Autonomy you can audit — on your terms.",
      },
      {
        eyebrow: "KEELWAY — 05 / 05",
        head: "Apache-2.0\nopen core",
        body: "github.com/creova-gif/keelway — inspect the kernel, run it sovereign, extend it.",
      },
    ],
  },
  sorvex: {
    key: "sorvex",
    name: "Sorvex Labs",
    accent: "#6F87A3",
    accentDeep: "#4A5F78",
    ink: "#F4F5F5",
    muted: "#8A919C",
    faint: "#5D6268",
    canvas: "#08090A",
    surface: "#14161A",
    rule: "rgba(255,255,255,0.08)",
    wordmarkFile: "sorvex-wordmark.svg",
    slides: [
      {
        eyebrow: "SORVEX LABS — 01 / 04",
        head: "The research\ncompany",
        body: "Sorvex Labs builds the instruments engineers trust. Keelway is what it builds.",
      },
      {
        eyebrow: "SORVEX LABS — 02 / 04",
        head: "Small, sovereign,\ndomain-adapted",
        body: "Models evaluated and gated before they ship — domain adaptation with receipts, not benchmark theater.",
      },
      {
        eyebrow: "SORVEX LABS — 03 / 04",
        head: "Proof over\npromises",
        body: "Evaluation harness, gated LoRA adaptation, speculative edge inference — measured, published, reproducible.",
      },
      {
        eyebrow: "SORVEX LABS — 04 / 04",
        head: "Security\nenforced in code",
        body: "Posture is a build artifact, not a policy doc. Keelway — the platform Sorvex Labs ships — is Apache-2.0.",
      },
    ],
  },
};

/* ------------------------------------------------------------------ */
/* SVG builders                                                        */
/* ------------------------------------------------------------------ */

const NEUTRAL_DARK = { fill: "#1C1F24", stroke: "#33383E" };
const NEUTRAL_LIGHT = { fill: "#09090B", stroke: null };

/** 2×2 grid mark. accent pair TL/BR; neutral pair TR/BL. */
function markRects({ accent, neutral = NEUTRAL_DARK }) {
  const sq = (x, y, acc) => {
    const fill = acc ? accent : neutral.fill;
    const stroke = acc || !neutral.stroke ? "" : ` stroke="${neutral.stroke}"`;
    return `<rect x="${x}" y="${y}" width="11" height="11" rx="2.5" fill="${fill}"${stroke}/>`;
  };
  return sq(1.5, 1.5, true) + sq(15, 1.5, false) + sq(1.5, 15, false) + sq(15, 15, true);
}

function markSVG(brand, { neutral = NEUTRAL_DARK, tile = false } = {}) {
  const accent = neutral === NEUTRAL_LIGHT ? brand.accentDeep : brand.accent;
  const inner = markRects({ accent, neutral });
  if (tile) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="11" fill="${brand.canvas}"/><g transform="translate(8 8) scale(1.142857)">${inner}</g></svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28">${inner}</svg>`;
}

function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
}

/** Multi-line text block; lines is array of {text,size,fill,weight,ls,y?} */
function textBlock(lines, x, anchor = "start") {
  return lines
    .map((l, i) => {
      const y = l.y ?? i * 0; // caller passes absolute y per line via `y`
      return `<text x="${x}" y="${l.y}" text-anchor="${anchor}" font-family="Inter, system-ui, sans-serif" font-size="${l.size}" font-weight="${l.weight ?? 400}" letter-spacing="${l.ls ?? "0"}" fill="${l.fill}">${esc(l.text)}</text>`;
    })
    .join("");
}

function headline(text, x, y, size, fill, anchor = "start") {
  return text
    .split("\n")
    .map((line, i) => {
      const w = line.length > 14 ? 600 : 700;
      return `<text x="${x}" y="${y + i * size * 1.04}" text-anchor="${anchor}" font-family="Inter, system-ui, sans-serif" font-size="${size}" font-weight="${w}" letter-spacing="-0.02em" fill="${fill}">${esc(line)}</text>`;
    })
    .join("");
}

/** Faint oversized watermark mark group, positioned by caller via transform. */
function watermarkInner(brand, scale) {
  return `<g opacity="0.05" transform="scale(${scale})">${markRects({
    accent: brand.accent,
    neutral: { fill: "#1C1F24", stroke: "#33383E" },
  })}</g>`;
}

/* ------------------------------------------------------------------ */
/* Material layouts                                                    */
/* ------------------------------------------------------------------ */

function bannerSVG(brand, w, h) {
  const pad = Math.round(h * 0.16);
  const markSize = Math.round(h * 0.42);
  const scale = markSize / 28;
  const ty = (h - markSize) / 2;
  const tx = pad;
  const wordX = tx + markSize + Math.round(h * 0.18);
  const availW = w - wordX - pad;
  // Name and tagline stack vertically so they can never collide.
  const nameSize = Math.min(
    Math.round(h * 0.34),
    Math.floor(availW / (brand.name.length * 0.62)),
  );
  const tagline = brand.key === "keelway" ? "SOVEREIGN AGENT INFRASTRUCTURE" : "RESEARCH · SOVEREIGN MODELS · PROOF";
  const tagSize = Math.min(
    Math.round(h * 0.1),
    Math.floor(availW / (tagline.length * 0.78)),
  );
  const nameY = h * 0.55;
  const tagY = nameY + tagSize * 1.7;
  const inner = markRects({ accent: brand.accent, neutral: NEUTRAL_DARK });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${brand.canvas}"/>
  <rect x="0" y="${h - 2}" width="${w}" height="2" fill="${brand.accent}" opacity="0.85"/>
  <g transform="translate(${tx} ${ty}) scale(${scale})">${inner}</g>
  <text x="${wordX}" y="${nameY}" font-family="Inter, system-ui, sans-serif" font-size="${nameSize}" font-weight="700" letter-spacing="-0.02em" fill="${brand.ink}">${esc(brand.name)}</text>
  <text x="${wordX}" y="${tagY}" font-family="Inter, system-ui, sans-serif" font-size="${tagSize}" font-weight="500" letter-spacing="0.14em" fill="${brand.muted}">${esc(tagline)}</text>
</svg>`;
}

function postSVG(brand, w, h) {
  const pad = Math.round(Math.min(w, h) * 0.09);
  const eyebrowY = pad + Math.round(h * 0.05);
  const headSize = Math.round(Math.min(w * 0.075, h * 0.11));
  const bodySize = Math.round(Math.min(w * 0.024, h * 0.032));
  const head = brand.key === "keelway" ? "Your agents.\nYour infrastructure." : "The research\ncompany behind\nKeelway.";
  const headLines = head.split("\n").length;
  const headTop = h * 0.3;
  const bodyTop = headTop + headLines * headSize * 1.04 + headSize * 0.4;
  const lockY = h - pad - Math.round(h * 0.05);
  const markPx = Math.round(h * 0.07);
  const scale = markPx / 28;
  const inner = markRects({ accent: brand.accent, neutral: NEUTRAL_DARK });
  const wmPx = markPx * 6;
  const wm = `<g transform="translate(${w - wmPx - pad * 0.4} ${h - wmPx - pad * 0.4})">${watermarkInner(brand, wmPx / 28)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${brand.canvas}"/>
  ${wm}
  <text x="${pad}" y="${eyebrowY}" font-family="Inter, system-ui, sans-serif" font-size="${Math.round(bodySize * 0.85)}" font-weight="600" letter-spacing="0.18em" fill="${brand.accent}">${esc(brand.key.toUpperCase())}</text>
  ${headline(head, pad, headTop, headSize, brand.ink)}
  <text x="${pad}" y="${bodyTop}" font-family="Inter, system-ui, sans-serif" font-size="${bodySize}" font-weight="400" fill="${brand.muted}">${esc(brand.key === "keelway" ? "Local inference, governed cloud routing, and a signed receipt for every action." : "The research company behind Keelway — small, sovereign, domain-adapted models, proven in code.")}</text>
  <rect x="${pad}" y="${lockY - markPx - 8}" width="${w - pad * 2}" height="1" fill="${brand.rule}"/>
  <g transform="translate(${pad} ${lockY - markPx}) scale(${scale})">${inner}</g>
  <text x="${pad + markPx + 14}" y="${lockY - markPx * 0.28}" font-family="Inter, system-ui, sans-serif" font-size="${Math.round(markPx * 0.62)}" font-weight="700" letter-spacing="-0.01em" fill="${brand.ink}">${esc(brand.name)}</text>
  <text x="${w - pad}" y="${lockY - markPx * 0.28}" text-anchor="end" font-family="Inter, system-ui, sans-serif" font-size="${Math.round(markPx * 0.5)}" font-weight="500" letter-spacing="0.12em" fill="${brand.muted}">${esc(brand.key === "keelway" ? "APACHE-2.0 OPEN CORE" : "SORVEX LABS")}</text>
</svg>`;
}

function storySVG(brand, w, h) {
  const pad = Math.round(w * 0.09);
  const headSize = Math.round(w * 0.085);
  const bodySize = Math.round(w * 0.032);
  const markPx = Math.round(w * 0.16);
  const scale = markPx / 28;
  const inner = markRects({ accent: brand.accent, neutral: NEUTRAL_DARK });
  const cy = h * 0.42;
  const head = brand.key === "keelway" ? "Your agents.\nYour infrastructure." : "The research\ncompany behind\nKeelway.";
  const headLines = head.split("\n").length;
  const headTop = cy + markPx * 0.9;
  const bodyY = headTop + headLines * headSize * 1.04 + headSize * 0.5;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${brand.canvas}"/>
  <rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="1" fill="${brand.rule}"/>
  <text x="${pad}" y="${pad + Math.round(h * 0.035)}" font-family="Inter, system-ui, sans-serif" font-size="${Math.round(bodySize * 0.9)}" font-weight="600" letter-spacing="0.18em" fill="${brand.accent}">${esc(brand.key.toUpperCase())}</text>
  <g transform="translate(${pad} ${cy - markPx / 2}) scale(${scale})">${inner}</g>
  ${headline(head, pad, headTop, headSize, brand.ink)}
  <text x="${pad}" y="${bodyY}" font-family="Inter, system-ui, sans-serif" font-size="${bodySize}" font-weight="400" fill="${brand.muted}">${esc(brand.key === "keelway" ? "Local inference · governed cloud routing · signed receipts · Apache-2.0 open core" : "Small, sovereign, domain-adapted models — evaluated, gated, proven in code")}</text>
  <rect x="${pad}" y="${h - pad - Math.round(h * 0.09)}" width="${w - pad * 2}" height="1" fill="${brand.rule}"/>
  <text x="${pad}" y="${h - pad - Math.round(h * 0.035)}" font-family="Inter, system-ui, sans-serif" font-size="${Math.round(bodySize * 0.85)}" font-weight="600" letter-spacing="0.14em" fill="${brand.muted}">${esc(brand.key === "keelway" ? "KEELWAY.DEV — GITHUB.COM/CREOVA-GIF/KEELWAY" : "KEELWAY IS WHAT IT BUILDS")}</text>
</svg>`;
}

function slideSVG(brand, slide) {
  const w = 1080, h = 1080;
  const pad = 88;
  const headSize = 76;
  const bodySize = 30;
  const wmSize = 560;
  const scale = wmSize / 28;
  const inner = markRects({ accent: brand.accent, neutral: NEUTRAL_DARK });
  const lines = slide.head.split("\n").length;
  const headTop = h * 0.36 - ((lines - 1) * headSize * 1.04) / 2;
  const bodyY = headTop + lines * headSize * 1.04 + 56;
  // wrap body to ~52 chars
  const words = slide.body.split(" ");
  const wrapped = [];
  let cur = "";
  for (const wd of words) {
    if ((cur + " " + wd).trim().length > 52) { wrapped.push(cur.trim()); cur = wd; }
    else cur += " " + wd;
  }
  wrapped.push(cur.trim());
  const body = wrapped
    .map((l, i) => `<text x="${pad}" y="${bodyY + i * bodySize * 1.5}" font-family="Inter, system-ui, sans-serif" font-size="${bodySize}" font-weight="400" fill="${brand.muted}">${esc(l)}</text>`)
    .join("");
  const lockMark = 44, ls = lockMark / 28;
  const innerS = markRects({ accent: brand.accent, neutral: NEUTRAL_DARK });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${brand.canvas}"/>
  <g opacity="0.05" transform="translate(${w - wmSize - 40} ${h - wmSize - 20}) scale(${scale})">${inner}</g>
  <rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="1" fill="${brand.rule}"/>
  <text x="${pad}" y="${pad + 44}" font-family="Inter, system-ui, sans-serif" font-size="15" font-weight="600" letter-spacing="0.18em" fill="${brand.accent}">${esc(slide.eyebrow)}</text>
  ${headline(slide.head, pad, headTop, headSize, brand.ink)}
  ${body}
  <rect x="${pad}" y="${h - pad - 60}" width="${w - pad * 2}" height="1" fill="${brand.rule}"/>
  <g transform="translate(${pad} ${h - pad - 60 - lockMark}) scale(${ls})">${innerS}</g>
  <text x="${pad + lockMark + 16}" y="${h - pad - 60 - lockMark * 0.3}" font-family="Inter, system-ui, sans-serif" font-size="24" font-weight="700" letter-spacing="-0.01em" fill="${brand.ink}">${esc(brand.name)}</text>
</svg>`;
}

/* ------------------------------------------------------------------ */
/* IO helpers                                                          */
/* ------------------------------------------------------------------ */

const jobs = [];
const written = [];

function emit(relDir, name, svg, pngSize = null) {
  const base = name.replace(/\.(svg|png)$/, "");
  const svgPath = join(relDir, `${base}.svg`);
  writeFileSync(svgPath, svg);
  written.push(svgPath);
  if (pngSize) {
    const pngPath = join(relDir, `${base}.png`);
    jobs.push({ svg, pngPath, w: pngSize[0], h: pngSize[1] });
    written.push(pngPath);
  }
}

async function renderSvgToPng(svg, outPath, w, h) {
  await sharp(Buffer.from(svg), { density: 150 })
    .resize(w, h, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(outPath);
}

async function renderFile(svgPath, outPath, w, h) {
  await sharp(svgPath, { density: 300 })
    .resize(w, h, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(outPath);
}

/* ------------------------------------------------------------------ */
/* 1. Canonical PNG exports (brand/png/)                               */
/* ------------------------------------------------------------------ */

const PNG_DIR = join(BRAND_DIR, "png");
mkdirSync(PNG_DIR, { recursive: true });

const canonical = [
  // [svgFile, pngPrefix, sizes[]]
  ["keelway-app-icon.svg", "keelway-app-icon", [16, 32, 48, 64, 96, 128, 180, 192, 256, 512, 1024]],
  ["keelway-mark.svg", "keelway-mark", [48, 96, 192]],
  ["keelway-mark-inverted.svg", "keelway-mark-inverted", [48, 96, 192]],
  ["keelway-wordmark.svg", "keelway-wordmark", [256, 512]],
  ["keelway-wordmark-inverted.svg", "keelway-wordmark-inverted", [256, 512]],
  ["sorvex-app-icon.svg", "sorvex-app-icon", [16, 32, 48, 64, 96, 128, 180, 192, 256, 512, 1024]],
  ["sorvex-mark.svg", "sorvex-mark", [48, 96, 192]],
  ["sorvex-mark-inverted.svg", "sorvex-mark-inverted", [48, 96, 192]],
  ["sorvex-wordmark.svg", "sorvex-wordmark", [256, 512]],
  ["sorvex-wordmark-inverted.svg", "sorvex-wordmark-inverted", [256, 512]],
];

for (const [svgFile, prefix, sizes] of canonical) {
  const svgPath = join(BRAND_DIR, svgFile);
  const svg = readFileSync(svgPath, "utf8");
  // wordmarks are 220/300 x 48 — preserve aspect by deriving height
  const isWordmark = svgFile.includes("wordmark");
  const vbW = isWordmark ? (svgFile.startsWith("sorvex") ? 300 : 220) : 48;
  for (const s of sizes) {
    const h = isWordmark ? Math.round((s * 48) / vbW) : s;
    const out = join(PNG_DIR, `${prefix}-${s}.png`);
    await renderFile(svgPath, out, s, h);
    written.push(out);
  }
}

/* ------------------------------------------------------------------ */
/* 2. Export pack per brand                                            */
/* ------------------------------------------------------------------ */

for (const brand of Object.values(BRANDS)) {
  const b = brand;
  const dir = join(EXPORT_DIR, b.key);

  /* --- logo/ --- */
  const logo = join(dir, "logo");
  mkdirSync(logo, { recursive: true });
  const logoAssets = [
    ["mark", markSVG(b, { neutral: NEUTRAL_DARK }), [512, 1024]],
    ["mark-inverted", markSVG(b, { neutral: NEUTRAL_LIGHT }), [512, 1024]],
    ["mark-mono", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28">${markRects({ accent: "#F4F5F5", neutral: { fill: "#F4F5F5", stroke: null } })}</svg>`, null],
    ["app-icon", markSVG(b, { neutral: NEUTRAL_DARK, tile: true }), [512, 1024]],
    ["wordmark", readFileSync(join(BRAND_DIR, b.wordmarkFile), "utf8"), [512, 1024]],
    [
      "wordmark-inverted",
      readFileSync(join(BRAND_DIR, b.wordmarkFile.replace("wordmark", "wordmark-inverted")), "utf8"),
      [512, 1024],
    ],
  ];
  for (const [name, svg, pngSizes] of logoAssets) {
    emit(logo, `${name}.svg`, svg);
    if (pngSizes) {
      const isWm = name.startsWith("wordmark");
      for (const s of pngSizes) {
        const vbW = b.key === "sorvex" ? 300 : 220;
        const h = isWm ? Math.round((s * 48) / vbW) : s;
        const pngPath = join(logo, `${name}-${s}.png`);
        jobs.push({ svg, pngPath, w: s, h });
        written.push(pngPath);
      }
    }
  }

  /* --- social/ --- */
  const social = join(dir, "social");
  mkdirSync(social, { recursive: true });
  const iconSVG = markSVG(b, { neutral: NEUTRAL_DARK, tile: true });
  const invSVG = markSVG(b, { neutral: NEUTRAL_LIGHT });
  const socialAssets = [
    ["linkedin-logo-300", iconSVG, [300, 300]],
    ["linkedin-logo-mark-300", invSVG, [300, 300]],
    ["linkedin-banner-1128x191", bannerSVG(b, 1128, 191), [1128, 191]],
    ["x-avatar-400", iconSVG, [400, 400]],
    ["x-header-1500x500", bannerSVG(b, 1500, 500), [1500, 500]],
    ["instagram-avatar-320", iconSVG, [320, 320]],
    ["instagram-post-1080", postSVG(b, 1080, 1080), [1080, 1080]],
    ["instagram-story-1080x1920", storySVG(b, 1080, 1920), [1080, 1920]],
  ];
  for (const [name, svg, [w, h]] of socialAssets) {
    emit(social, `${name}.svg`, svg, [w, h]);
  }

  /* --- promo/ --- */
  const promo = join(dir, "promo");
  mkdirSync(promo, { recursive: true });
  const promoAssets = [
    ["linkedin-post-1200x627", postSVG(b, 1200, 627), [1200, 627]],
    ["x-post-1600x900", postSVG(b, 1600, 900), [1600, 900]],
    ["instagram-post-1080x1080", postSVG(b, 1080, 1080), [1080, 1080]],
    ["instagram-story-1080x1920", storySVG(b, 1080, 1920), [1080, 1920]],
  ];
  for (const [name, svg, size] of promoAssets) {
    emit(promo, `${name}.svg`, svg, size);
  }

  /* --- carousel/ --- */
  const carousel = join(dir, "carousel");
  mkdirSync(carousel, { recursive: true });
  b.slides.forEach((slide, i) => {
    const name = `${b.key}-carousel-${String(i + 1).padStart(2, "0")}`;
    emit(carousel, `${name}.svg`, slideSVG(b, slide), [1080, 1080]);
  });
}

/* ------------------------------------------------------------------ */
/* 3. Desktop icons                                                    */
/* ------------------------------------------------------------------ */

const iconSVG = markSVG(BRANDS.keelway, { neutral: NEUTRAL_DARK, tile: true });
const iconSizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024];
const iconPNGs = {};
for (const s of iconSizes) {
  const buf = await sharp(Buffer.from(iconSVG), { density: 300 })
    .resize(s, s)
    .png()
    .toBuffer();
  iconPNGs[s] = buf;
  if ([32, 128, 256, 512].includes(s)) {
    const fname = s === 512 ? "icon.png" : s === 256 ? "128x128@2x.png" : `${s}x${s}.png`;
    writeFileSync(join(ICONS_DIR, fname), buf);
    written.push(join(ICONS_DIR, fname));
  }
}

/* .ico — PNG-compressed frames (Vista+); width/height byte 0 = 256 */
function buildICO(frames) {
  // frames: [{size, buf}]
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(frames.length, 4);
  let offset = 6 + frames.length * 16;
  const entries = [];
  const blobs = [];
  for (const f of frames) {
    const e = Buffer.alloc(16);
    e.writeUInt8(f.size >= 256 ? 0 : f.size, 0);
    e.writeUInt8(f.size >= 256 ? 0 : f.size, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(f.buf.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += f.buf.length;
    entries.push(e);
    blobs.push(f.buf);
  }
  return Buffer.concat([header, ...entries, ...blobs]);
}
writeFileSync(
  join(ICONS_DIR, "icon.ico"),
  buildICO([16, 24, 32, 48, 64, 128, 256].map((s) => ({ size: s, buf: iconPNGs[s] }))),
);
written.push(join(ICONS_DIR, "icon.ico"));

/* .icns — PNG payloads (ic07=128, ic08=256, ic09=512, ic10=1024) */
function buildICNS(frames) {
  const parts = [Buffer.from("icns"), Buffer.alloc(4)];
  let total = 8;
  const chunks = [];
  for (const [type, size] of frames) {
    const data = iconPNGs[size];
    const len = 8 + data.length;
    const head = Buffer.alloc(8);
    head.write(type, 0, "ascii");
    head.writeUInt32BE(len, 4);
    chunks.push(head, data);
    total += len;
  }
  parts[1].writeUInt32BE(total, 0);
  return Buffer.concat([...parts, ...chunks]);
}
writeFileSync(
  join(ICONS_DIR, "icon.icns"),
  buildICNS([
    ["ic07", 128],
    ["ic08", 256],
    ["ic09", 512],
    ["ic10", 1024],
  ]),
);
written.push(join(ICONS_DIR, "icon.icns"));

/* ------------------------------------------------------------------ */
/* 4. OG image (web-next/public/og-image.jpg, declared 1200x630)       */
/* ------------------------------------------------------------------ */

{
  const svg = postSVG(BRANDS.keelway, 1200, 630);
  await sharp(Buffer.from(svg), { density: 150 })
    .resize(1200, 630)
    .jpeg({ quality: 88 })
    .toFile(join(WEB_NEXT, "public/og-image.jpg"));
  written.push(join(WEB_NEXT, "public/og-image.jpg"));
}

/* ------------------------------------------------------------------ */
/* Render all queued PNG jobs                                          */
/* ------------------------------------------------------------------ */

let done = 0;
for (const job of jobs) {
  mkdirSync(dirname(job.pngPath), { recursive: true });
  await renderSvgToPng(job.svg, job.pngPath, job.w, job.h);
  done++;
}

console.log(`Wrote ${written.length} files (${jobs.length + canonical.length * 3} PNG renders).`);
