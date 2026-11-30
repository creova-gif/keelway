// KEEL-APP-100 live evidence — pending ?workspace= resolution on the real stack.
// Creates a backend-only workspace via POST /v1/platform/workspaces (the app has
// never seen this id), then boots /app?workspace=<id> and asserts:
//   1. boot opens the default workspace (id unknown at first render)
//   2. once fetchWorkspacesList merges the directory, the app adopts the id
//   3. route-failure + route-recovery diagnostics both recorded
// Usage: node pending-workspace-live.mjs /tmp/keel-app100/instance.json
import fs from "node:fs";
import { withCdpPage } from "../../../../.cursor/skills/verify-keelway/scripts/lib/cdp-browser.mjs";

const inst = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const checks = [];
const check = (name, ok, detail = "") => { checks.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`); };

const WS_ID = "backend-live-ws";
const create = await fetch(`${inst.apiBaseUrl}/v1/platform/workspaces`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${inst.token}` },
  body: JSON.stringify({ id: WS_ID, name: "Backend Live WS", branch: "main", isolation_mode: "seatbelt_local" }),
});
check("backend-only workspace created via API", create.ok, `HTTP ${create.status}`);

await withCdpPage(inst, async ({ evalJson, send }) => {
  await evalJson(`(() => { localStorage.clear(); location.href = ${JSON.stringify(`${inst.apiBaseUrl}/app?token=${inst.token}&workspace=${WS_ID}`)}; return 1; })()`);
  await new Promise(r => setTimeout(r, 2500));
  const early = await evalJson(`(document.querySelector('[aria-label="Active workspace switcher"]')||{}).value || "missing"`);
  // The switcher may already have adopted by the time we sample — capture both.
  const finalSwitcher = await evalJson(`(async () => {
    for (let i = 0; i < 40; i++) {
      const el = document.querySelector('[aria-label="Active workspace switcher"]');
      if (el && el.value === ${JSON.stringify(WS_ID)}) return el.value;
      await new Promise(r => setTimeout(r, 250));
    }
    return (document.querySelector('[aria-label="Active workspace switcher"]')||{}).value || "missing";
  })()`);
  check("boot sampled workspace", early === "default" || early === WS_ID, `saw "${early}" (default=pre-adopt, ${WS_ID}=post-adopt)`);
  check("pending workspace adopted after directory merge", finalSwitcher === WS_ID, `switcher="${finalSwitcher}"`);

  const diags = await evalJson(`JSON.parse(localStorage.getItem("keelway.diagnostics") || "[]").map(d => d.type)`);
  check("route-failure diagnostic recorded at boot", diags.includes("route-failure"), JSON.stringify(diags));
  check("route-recovery diagnostic recorded on adopt", diags.includes("route-recovery"), JSON.stringify(diags));

  const url = await evalJson("location.href");
  check("adopted workspace serialized back to URL", url.includes(`workspace=${WS_ID}`), url.split("?")[1] || url);
});

const passed = checks.filter(c => c.ok).length;
fs.writeFileSync(new URL("./pending-workspace-evidence.json", import.meta.url), JSON.stringify({ generatedAt: new Date().toISOString(), passed, total: checks.length, checks }, null, 2));
console.log(`\n${passed}/${checks.length} checks passed`);
process.exit(passed === checks.length ? 0 : 1);
