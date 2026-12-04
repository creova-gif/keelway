import assert from "node:assert/strict";
import http from "node:http";
import { after, before, describe, it } from "node:test";

import { KeelwayClient } from "../dist/index.js";

async function startComp001MockServer() {
  const recorded = [];

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks).toString("utf8");
    const parsedBody = rawBody ? JSON.parse(rawBody) : null;
    const reqUrl = new URL(req.url ?? "/", "http://127.0.0.1");
    const searchParams = Object.fromEntries(reqUrl.searchParams.entries());
    recorded.push({
      method: req.method,
      pathname: reqUrl.pathname,
      searchParams,
      headers: req.headers,
      body: parsedBody,
    });

    const sendJson = (status, payload) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(payload));
    };

    if (req.method === "GET" && reqUrl.pathname === "/v1/agent/builder/templates/catalog") {
      sendJson(200, {
        schema: "keelway.template-catalog/v1",
        template_count: 1,
        all_security_verified: true,
        templates: [
          {
            template_id: "test-fixer",
            name: "Test Fixer",
            description: "Fixes failing tests",
            bundle_schema: "keelway.agent-bundle/v1",
            security: { passed: true, risk_grade: "A" },
          },
        ],
      });
      return;
    }
    if (req.method === "POST" && reqUrl.pathname === "/v1/agent/builder/templates/export") {
      sendJson(200, {
        status: "exported",
        output_dir: parsedBody.output_dir ?? "marketplace/template-catalog",
        catalog_file: "marketplace/template-catalog/catalog.json",
        template_count: 6,
        all_security_verified: true,
        catalog: { schema: "keelway.template-catalog/v1", template_count: 6, all_security_verified: true, templates: [] },
      });
      return;
    }
    if (req.method === "POST" && reqUrl.pathname === "/v1/agent/builder/templates/install") {
      if (!parsedBody.template_id && !parsedBody.package_id) {
        sendJson(400, { detail: "Either 'template_id' or 'package_id' must be provided." });
        return;
      }
      sendJson(200, {
        status: "installed",
        template_id: parsedBody.template_id ?? "test-fixer",
        package_id: parsedBody.package_id ?? null,
        target_dir: parsedBody.target_dir ?? "agents/test-fixer",
        signature: "VERIFIED_ED25519",
        signer_key_id: "keelway-first-party",
        files_written: ["test-fixer.agent.json", "README.md"],
        agent_name: parsedBody.name ?? "test-fixer",
      });
      return;
    }
    if (req.method === "GET" && reqUrl.pathname === "/v1/platform/integrations/catalog") {
      sendJson(200, {
        schema: "keelway.integration-catalog/v1",
        integration_count: 2,
        by_kind: { harness_adapter: 1, mcp_integration: 1 },
        integrations: [
          { kind: "harness_adapter", id: "claude_code", name: "Claude Code", status: "implemented" },
          { kind: "mcp_integration", id: "keelway-core-mcp", name: "Keelway Core Workspace MCP", status: "implemented" },
        ],
      });
      return;
    }
    sendJson(404, { detail: "not found" });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  return { server, recorded, baseUrl: `http://127.0.0.1:${address.port}` };
}

describe("KEEL-COMP-001 §8: agent template bundles + integration catalog SDK parity", () => {
  let server;
  let recorded;
  let client;

  before(async () => {
    ({ server, recorded } = await startComp001MockServer());
    client = new KeelwayClient({ baseUrl: `http://127.0.0.1:${server.address().port}`, token: "kw_live_ts_comp001" });
  });

  after(() => server.close());

  it("agents.templateCatalog reads the security-screened seed catalog", async () => {
    const res = await client.agents.templateCatalog();
    assert.equal(res.schema, "keelway.template-catalog/v1");
    assert.equal(res.all_security_verified, true);
    assert.equal(res.templates[0].template_id, "test-fixer");
    assert.equal(res.templates[0].security.risk_grade, "A");

    const call = recorded.at(-1);
    assert.equal(call.method, "GET");
    assert.equal(call.pathname, "/v1/agent/builder/templates/catalog");
  });

  it("agents.exportTemplates posts output_dir/author and returns catalog_file", async () => {
    const res = await client.agents.exportTemplates({ output_dir: "dist/catalog", author: "sdk-test" });
    assert.equal(res.status, "exported");
    assert.equal(res.output_dir, "dist/catalog");
    assert.equal(res.catalog_file, "marketplace/template-catalog/catalog.json");
    assert.equal(res.template_count, 6);

    const call = recorded.at(-1);
    assert.equal(call.method, "POST");
    assert.equal(call.pathname, "/v1/agent/builder/templates/export");
    assert.equal(call.body.author, "sdk-test");
  });

  it("agents.installTemplate posts template_id and returns verified install", async () => {
    const res = await client.agents.installTemplate({ template_id: "test-fixer", target_dir: "agents/tf", name: "my-fixer" });
    assert.equal(res.status, "installed");
    assert.equal(res.signature, "VERIFIED_ED25519");
    assert.equal(res.agent_name, "my-fixer");
    assert.deepEqual(res.files_written, ["test-fixer.agent.json", "README.md"]);

    const call = recorded.at(-1);
    assert.equal(call.pathname, "/v1/agent/builder/templates/install");
    assert.equal(call.body.template_id, "test-fixer");
  });

  it("agents.installTemplate accepts marketplace package_id", async () => {
    const res = await client.agents.installTemplate({ package_id: "keelway-template-doc-writer" });
    assert.equal(res.status, "installed");

    const call = recorded.at(-1);
    assert.equal(call.body.package_id, "keelway-template-doc-writer");
    assert.equal(call.body.template_id, undefined);
  });

  it("platform.listIntegrations reads the unified catalog with opt-in flags", async () => {
    const res = await client.platform.listIntegrations({ detect: true, probe: true });
    assert.equal(res.schema, "keelway.integration-catalog/v1");
    assert.equal(res.integration_count, 2);
    assert.equal(res.integrations[1].id, "keelway-core-mcp");

    const call = recorded.at(-1);
    assert.equal(call.method, "GET");
    assert.equal(call.pathname, "/v1/platform/integrations/catalog");
    assert.equal(call.searchParams.detect, "true");
    assert.equal(call.searchParams.probe, "true");
  });
});
