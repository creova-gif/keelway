// Visual baseline capture — 12 routable views at 1440x900 on the packaged dist.
// Usage: KEELWAY_INSTANCE=/tmp/<state>/instance.json node capture.mjs
import fs from "node:fs";
import path from "node:path";
import url from "node:url";
import { withCdpPage } from "../../../../.cursor/skills/verify-keelway/scripts/lib/cdp-browser.mjs";

const inst = JSON.parse(fs.readFileSync(process.env.KEELWAY_INSTANCE || "/tmp/keel-vis/instance.json", "utf8"));
const OUT = path.dirname(url.fileURLToPath(import.meta.url));
const views = ["home","ide","agents","chat","pm","product","automation","marketplace","security","docs","operations","nocode"];

await withCdpPage(inst, async ({ evalJson, send }) => {
  await send("Emulation.setDeviceMetricsOverride", { width:1440, height:900, deviceScaleFactor:1, mobile:false });
  await evalJson(`localStorage.setItem("keelway.onboarded","1"), 1`);
  for (const v of views) {
    await evalJson(`location.href = "${inst.apiBaseUrl}/app?token=${inst.token}&view=${v}", 1`);
    await new Promise(r => setTimeout(r, 2600));
    const shot = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT, `${v}.png`), Buffer.from(shot.data, "base64"));
    console.log(`captured ${v}.png`);
  }
});
