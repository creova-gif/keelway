import { SITE_URL } from "@/lib/utils";

const BODY = `---
name: keelway
description: Set up, operate, and verify Keelway — a sovereign agent platform with local inference, governed routing, P-10 human approval gates, and a Merkle receipt chain. Use when a user asks to install Keelway, run agents locally, audit agent actions, or integrate the Keelway API/CLI.
---

# Keelway

Sovereign agent platform from Sorvex Labs. Agents run on infrastructure the
user controls: open-weight models via Ollama or private vLLM at $0 marginal
token cost, a policy engine that decides where each call runs, and a
hash-chained tape recording every action with cryptographic receipts.
High-risk actions pause at P-10 human approval gates.

## Install

\`\`\`bash
curl -fsSL ${SITE_URL}/install.sh | sh && keelway dev
\`\`\`

The installer creates an isolated venv (no sudo), installs the CLI, and starts
the local runtime. The dev app binds to loopback at \`localhost:8787\` — no
account, no cloud dependency.

Source install: \`git clone https://github.com/creova-gif/keelway && cd keelway && make dev\`
(see docs/DEVELOPER_QUICKSTART.md in the repo).

## Core surfaces

- REST API under \`/v1/*\` — OpenAPI spec at ${SITE_URL}/openapi.json
- Sovereign CLI: \`keelway\` (run, receipts, audit verify, mobile pair)
- Local dev app: \`localhost:8787\` after \`keelway dev\`
- Receipt verification: \`keelway receipts verify\` — offline, against the tape

## Operating rules agents must respect

- Privacy fail-closed: \`private\`/\`air_gap\` payloads route local-only; cloud
  egress attempts are denied by policy, not by convention.
- Never expose or log credentials — BYOK keys live in the AES-256-GCM vault.
- High-risk actions (payments, sends, deletes, prod deploys) require a named
  human approval; do not attempt to bypass P-10 gates.
- Verify before claiming: check \`keelway receipts\` / the tape rather than
  asserting an action succeeded.

## Docs

- Index: ${SITE_URL}/docs — links into the repo's docs/
- Machine-readable index: ${SITE_URL}/llms.txt
- Repo: https://github.com/creova-gif/keelway
`;

export function GET() {
  return new Response(BODY, {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
}
