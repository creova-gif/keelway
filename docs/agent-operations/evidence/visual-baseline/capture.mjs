// Visual baseline capture — 12 routable views at 1440x900 on the packaged dist.
// Usage: KEELWAY_INSTANCE=/tmp/<state>/instance.json node capture.mjs [--state-dir /tmp/<state>]
//
// Preflight is enforced in code (KEEL-APP-101, dx CAP4): capture.mjs hard-fails
// before writing any PNG when KEELWAY_INSTANCE is unset, when instance.json is
// missing/malformed, when required fields are absent, when --state-dir does not
// match inst.stateDir, or when serverPid/chromePid are not alive. On any
// failure run `control-keelway.mjs cleanup --state-dir <dir>` before retrying.
import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const OUT = path.dirname(url.fileURLToPath(import.meta.url));
const HERE = import.meta.dirname;
const CDP_LIB = path.resolve(HERE, "../../../../.cursor/skills/verify-keelway/scripts/lib/cdp-browser.mjs");

function die(msg) {
  console.error(`capture.mjs preflight FAILED: ${msg}`);
  console.error("On failure, run: node .cursor/skills/verify-keelway/scripts/control-keelway.mjs cleanup --state-dir <state-dir>");
  process.exit(1);
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// --- Preflight -------------------------------------------------------------

const instancePath = process.env.KEELWAY_INSTANCE;
if (!instancePath) {
  die("KEELWAY_INSTANCE is unset. Point it at the just-launched stack's instance.json " +
    "(control-keelway.mjs launch --state-dir <dir> writes <dir>/instance.json). " +
    "The stale /tmp/keel-vis fallback was removed — never capture against an old stack.");
}
const resolvedInstance = path.resolve(instancePath);
if (!fs.existsSync(resolvedInstance)) {
  die(`instance.json not found at ${resolvedInstance}. Launch the stack first: ` +
    "node .cursor/skills/verify-keelway/scripts/control-keelway.mjs launch --state-dir <dir>");
}

let inst;
try {
  inst = JSON.parse(fs.readFileSync(resolvedInstance, "utf8"));
} catch (err) {
  die(`instance.json at ${resolvedInstance} is not valid JSON: ${err.message}`);
}

const REQUIRED_FIELDS = ["stateDir", "apiBaseUrl", "cdpHttpUrl", "token", "serverPid", "chromePid"];
const missing = REQUIRED_FIELDS.filter((f) => inst[f] === undefined || inst[f] === null || inst[f] === "");
if (missing.length > 0) {
  die(`instance.json missing required fields: ${missing.join(", ")}. ` +
    `Expected schema from control-keelway.mjs launch: ${REQUIRED_FIELDS.join(", ")}.`);
}

const stateDirArg = (() => {
  const i = process.argv.indexOf("--state-dir");
  if (i !== -1 && process.argv[i + 1]) return process.argv[i + 1];
  const eq = process.argv.find((a) => a.startsWith("--state-dir="));
  return eq ? eq.slice("--state-dir=".length) : null;
})();
if (stateDirArg && path.resolve(inst.stateDir) !== path.resolve(stateDirArg)) {
  die(`instance.json stateDir '${inst.stateDir}' does not match --state-dir '${stateDirArg}'. ` +
    "Refusing to capture against a different stack than the one just launched.");
}

if (!isPidAlive(inst.serverPid)) {
  die(`serverPid ${inst.serverPid} is not alive — the stack is down. Relaunch before capture.`);
}
if (!isPidAlive(inst.chromePid)) {
  die(`chromePid ${inst.chromePid} is not alive — headless Chrome is down. Relaunch before capture.`);
}

if (!fs.existsSync(CDP_LIB)) {
  die(`cdp-browser.mjs not found at ${CDP_LIB} — verify-keelway skill scripts are missing.`);
}

const { withCdpPage } = await import(CDP_LIB);

// --- Capture ---------------------------------------------------------------

const views = ["home","ide","agents","chat","pm","product","automation","marketplace","security","docs","operations","nocode"];
// Scope B acceptance (KEEL-APP-101): no gap > 48px between consecutive content
// sections on Home at 1440x900. jsdom cannot lay out — measured here via CDP.
const MAX_SECTION_GAP_PX = 48;

try {
  await withCdpPage(inst, async ({ evalJson, send }) => {
    await send("Emulation.setDeviceMetricsOverride", { width:1440, height:900, deviceScaleFactor:1, mobile:false });
    await evalJson(`localStorage.setItem("keelway.onboarded","1"), 1`);
    for (const v of views) {
      await evalJson(`location.href = "${inst.apiBaseUrl}/app?token=${inst.token}&view=${v}", 1`);
      await new Promise(r => setTimeout(r, 2600));
      const shot = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(path.join(OUT, `${v}.png`), Buffer.from(shot.data, "base64"));
      console.log(`captured ${v}.png`);

      if (v === "home") {
        // Direct children of the scroll container are, in DOM order: pinned
        // header, stats grid, NEEDS ATTENTION section, posture-grid div.
        // Gap = border-box delta (next.top - prev.bottom); an empty
        // EmptyState (py-12) still counts as its section box.
        const gaps = await evalJson(`(() => {
          const root = document.querySelector('[data-home-view="true"]');
          if (!root) return { error: 'data-home-view root not found' };
          const kids = Array.from(root.children)
            .map((el) => el.getBoundingClientRect())
            .filter((r) => r.height > 0);
          const out = [];
          for (let i = 1; i < kids.length; i++) {
            out.push({
              from: kids[i - 1].top + kids[i - 1].height,
              to: kids[i].top,
              gap: Math.round((kids[i].top - (kids[i - 1].top + kids[i - 1].height)) * 10) / 10,
            });
          }
          return out;
        })()`);
        if (gaps && gaps.error) die(`home gap measurement failed: ${gaps.error}`);
        const over = (gaps || []).filter((g) => g.gap > MAX_SECTION_GAP_PX);
        console.log(`home section gaps (px): ${JSON.stringify(gaps)}`);
        if (over.length > 0) {
          die(`home section gap ${over.map((g) => g.gap).join(", ")}px exceeds ${MAX_SECTION_GAP_PX}px bound (KEEL-APP-101 Scope B). PNGs captured so far are suspect — re-run after fix.`);
        }
      }
    }
  });
} catch (err) {
  console.error(`capture failed: ${err.message}`);
  console.error("On failure, run: node .cursor/skills/verify-keelway/scripts/control-keelway.mjs cleanup --state-dir <state-dir>");
  process.exit(1);
}
