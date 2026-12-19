/**
 * Brand motion kit generator — Keelway + Sorvex Labs.
 *
 * Emits into docs/design/assets/brand/motion/:
 *   <brand>-mark-assemble.svg  — squares pop in staggered (plays once; splash/onboarding)
 *   <brand>-mark-idle.svg      — subtle infinite breathe (loading/ambient states)
 *   <brand>-mark-loader.json   — Lottie assemble loop (app/native)
 *   <brand>-mark-idle.json     — Lottie breathe loop (app/native)
 *
 * Run from web-next/:  node scripts/render-brand-motion.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "..", "..");
const OUT = join(REPO, "docs/design/assets/brand/motion");
mkdirSync(OUT, { recursive: true });

const BRANDS = {
  keelway: { accent: "#C9A45C", neutral: "#1C1F24", neutralStroke: "#33383E" },
  sorvex: { accent: "#6F87A3", neutral: "#1C1F24", neutralStroke: "#33383E" },
};

// Square layout in 28×28 mark space: [x, y, isAccent]
const SQ = [
  [1.5, 1.5, true],
  [15, 1.5, false],
  [1.5, 15, false],
  [15, 15, true],
];

const written = [];
function emit(name, content) {
  const p = join(OUT, name);
  writeFileSync(p, content);
  written.push(p);
}

/* ---------------- animated SVGs ---------------- */

function assembleSVG(b) {
  const rects = SQ.map(([x, y, acc], i) => {
    const fill = acc ? b.accent : b.neutral;
    const stroke = acc ? "" : ` stroke="${b.neutralStroke}" stroke-width="0.75"`;
    const delay = i * 0.14;
    return `<rect class="sq sq${i}" x="${x}" y="${y}" width="11" height="11" rx="2.5" fill="${fill}"${stroke}/>`;
  }).join("\n    ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28">
  <style>
    .sq { transform-box: fill-box; transform-origin: center; opacity: 0; animation: assemble 1.6s cubic-bezier(.22,1,.36,1) both; }
    .sq0 { animation-delay: 0s; } .sq1 { animation-delay: 0.14s; }
    .sq2 { animation-delay: 0.28s; } .sq3 { animation-delay: 0.42s; }
    @keyframes assemble { from { opacity: 0; transform: scale(.4); } to { opacity: 1; transform: scale(1); } }
    @media (prefers-reduced-motion: reduce) { .sq { animation: none; opacity: 1; } }
  </style>
  ${rects}
</svg>`;
}

function idleSVG(b) {
  const rects = SQ.map(([x, y, acc], i) => {
    const fill = acc ? b.accent : b.neutral;
    const stroke = acc ? "" : ` stroke="${b.neutralStroke}" stroke-width="0.75"`;
    const cls = acc ? "acc" : "neu";
    return `<rect class="${cls}" x="${x}" y="${y}" width="11" height="11" rx="2.5" fill="${fill}"${stroke}/>`;
  }).join("\n    ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28">
  <style>
    .acc, .neu { transform-box: fill-box; transform-origin: center; animation: breathe 3.2s ease-in-out infinite; }
    .neu { animation-delay: -1.6s; }
    @keyframes breathe { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .55; transform: scale(.92); } }
    @media (prefers-reduced-motion: reduce) { .acc, .neu { animation: none; } }
  </style>
  ${rects}
</svg>`;
}

/* ---------------- Lottie ---------------- */

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

function lottie(brandKey, mode) {
  const b = BRANDS[brandKey];
  const S = 512 / 28; // mark units → px on 512 canvas
  const OFF = (512 - 28 * S) / 2;
  const op = 60; // frames @30fps = 2s
  const layers = SQ.map(([x, y, acc], i) => {
    const [r, g, bl] = hex(acc ? b.accent : b.neutral);
    const px = OFF + x * S, py = OFF + y * S, size = 11 * S, corner = 2.5 * S;
    const shapes = [
      { ty: "gr", it: [
        { ty: "rc", d: 1, s: { a: 0, k: [size, size] }, p: { a: 0, k: [0, 0] }, r: { a: 0, k: corner } },
        ...(acc ? [] : [{ ty: "st", c: { a: 0, k: [...hex(b.neutralStroke), 1] }, o: { a: 0, k: 100 }, w: { a: 0, k: 0.75 * S }, lc: 2, lj: 2 }]),
        { ty: "fl", c: { a: 0, k: [r, g, bl, 1] }, o: { a: 0, k: 100 } },
        { ty: "tr", p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
      ]},
    ];
    let ks;
    if (mode === "assemble") {
      const t0 = i * 8, t1 = t0 + 14;
      ks = {
        o: { a: 1, k: [
          { t: 0, s: [0] }, { t: t0, s: [0] }, { t: t1, s: [100], e: [100] }, { t: op, s: [100] },
        ]},
        p: { a: 0, k: [px, py, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 1, k: [
          { t: 0, s: [40, 40, 100] }, { t: t0, s: [40, 40, 100] }, { t: t1, s: [100, 100, 100], e: [100, 100, 100] }, { t: op, s: [100, 100, 100] },
        ]},
      };
    } else {
      const phase = acc ? 0 : op / 2;
      ks = {
        o: { a: 1, k: [
          { t: 0, s: [100] }, { t: op / 2, s: [55] }, { t: op, s: [100] },
        ]},
        p: { a: 0, k: [px, py, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 1, k: [
          { t: 0, s: [100, 100, 100] }, { t: op / 2, s: [92, 92, 100] }, { t: op, s: [100, 100, 100] },
        ]},
      };
      // offset neutral squares half a cycle by shifting keyframe times
      if (!acc) {
        for (const prop of ["o", "s"]) {
          ks[prop].k = ks[prop].k.map((k) => ({ ...k, t: (k.t + phase) % op }));
        }
      }
    }
    return {
      ddd: 0, ind: i + 1, ty: 4, nm: `sq${i}`, sr: 1,
      ks, ao: 0, shapes, ip: 0, op, st: 0, bm: 0,
    };
  });
  return JSON.stringify({
    v: "5.7.4", fr: 30, ip: 0, op, w: 512, h: 512,
    nm: `${brandKey}-mark-${mode}`, ddd: 0, assets: [],
    layers,
  });
}

/* ---------------- emit ---------------- */

for (const key of Object.keys(BRANDS)) {
  const b = BRANDS[key];
  emit(`${key}-mark-assemble.svg`, assembleSVG(b));
  emit(`${key}-mark-idle.svg`, idleSVG(b));
  emit(`${key}-mark-loader.json`, lottie(key, "assemble"));
  emit(`${key}-mark-idle.json`, lottie(key, "idle"));
}

console.log(`Wrote ${written.length} motion files to docs/design/assets/brand/motion/`);
