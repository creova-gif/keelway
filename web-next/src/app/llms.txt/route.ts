import { SITE_URL } from "@/lib/utils";

const BODY = `# Keelway

> Sovereign agent platform: local inference, governed cloud routing, and a
> cryptographically verifiable receipt for every agent action. Apache-2.0 open
> core from Sorvex Labs.

Keelway runs AI agents on infrastructure you control. Open-weight models via
Ollama or private vLLM cost $0 marginal tokens; a policy engine decides where
each call runs; every action lands on a hash-chained, offline-verifiable tape.
High-risk actions pause at P-10 human approval gates.

## Product

- [Product overview](${SITE_URL}/product): surfaces, hybrid routing, economics
- [Security & sovereignty](${SITE_URL}/security): air-gap, egress allowlists, P-10 gates, Merkle receipts
- [Pricing](${SITE_URL}/pricing): open-core tiers and BYOK economics
- [Status](${SITE_URL}/status): live service status

## Developers

- [Downloads](${SITE_URL}/downloads): one-line CLI installer, wheel, source
- [Documentation index](${SITE_URL}/docs): quickstart and architecture docs
- [Agent setup prompt](${SITE_URL}/skill.md): SKILL.md for coding agents
- [OpenAPI spec](${SITE_URL}/openapi.json): REST API contract
- [Install script](${SITE_URL}/install.sh): curl installer source
- [Changelog](${SITE_URL}/changelog): release notes

## Repository

- [GitHub](https://github.com/creova-gif/keelway): source, issues, releases
- [Developer quickstart](https://github.com/creova-gif/keelway/blob/main/docs/DEVELOPER_QUICKSTART.md)
- [System overview](https://github.com/creova-gif/keelway/blob/main/docs/architecture/SYSTEM_OVERVIEW.md)
- [Security invariants & audit](https://github.com/creova-gif/keelway/blob/main/docs/SECURITY_INVARIANTS_AND_AUDIT_REPORT.md)

## Sorvex Labs

- [Labs home](${SITE_URL}/labs): the company behind Keelway
- [Research](${SITE_URL}/labs/research): evaluation harness, gated adaptation, edge inference
- [Posture](${SITE_URL}/labs/posture): the security invariant ledger
- [Careers](${SITE_URL}/labs/careers): no open roles — notify me
`;

export function GET() {
  return new Response(BODY, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
