/**
 * Release history — mirrors the repository CHANGELOG.md
 * (Keep a Changelog + SemVer). Update alongside each release.
 */
export interface ReleaseEntry {
  version: string;
  date: string;
  tag: "latest" | "stable";
  highlights: string[];
}

export const RELEASES: ReleaseEntry[] = [
  {
    version: "1.2.0",
    date: "2026-12-21",
    tag: "latest",
    highlights: [
      "keelway-evidence — new standalone distribution: signed, exportable evidence bundles for AI agent runs (35KB wheel; pydantic + cryptography only)",
      "keelway-verify CLI: codex + claude-code transcript adapters, ed25519 org keypairs, hash-chained event spine, DLP-scrubbed previews",
      "keelway-verify wrap: commands execute inside self-verified Seatbelt/Bubblewrap confinement — confinement proof signed into the bundle, unverifiable confinement yields a signed refusal",
      "Composite GitHub Action gates PRs on evidence verification; pinned-signer check fails forged bundles re-signed under attacker keys",
      "keelway-evidence-serve: stateless POST /v1/evidence/verify with server-side org-key pinning",
      "Supply-chain tool pinning via keelway-verify lock pin/verify",
    ],
  },
  {
    version: "1.1.0",
    date: "2026-11-15",
    tag: "stable",
    highlights: [
      "Zero-install Golden-Thread Studio showcase — browser-native LangGraph → KFlow conversion with bidirectional Python/TypeScript codegen and Flight-Tape waterfall scrubbing",
      "Golden-Thread 4-Stage Journey Bar, bidirectional KFlow ↔ Code Split Studio, and Seatbelt/Bubblewrap blast-radius probe radar",
      "Flight-Tape time-travel debugger: OTel GenAI trace wedge, $0 cached counterfactual forks, and 1-click trace-to-eval promotion",
      "KBrain hybrid BM25/3-gram memory graph and KHub air-gapped .tar.gz skill mirror with Ed25519/SHA-256 verification",
      "Enterprise OIDC federation, SCIM 2.0 provisioning, 2-of-2 dual-human P-10 quorum, and DLP-redacted OCSF/CEF SIEM audit export",
      "OpenTelemetry OTLP + Prometheus metrics and CycloneDX 1.5 SBOM release attestation",
    ],
  },
  {
    version: "1.0.0",
    date: "2026-11-15",
    tag: "stable",
    highlights: [
      "Unified 10-view Sovereign Dev Tool (/app) with axe-core WCAG 2.2 AA verified workspace",
      "KFlow deterministic DAG engine with Kahn topological sorting, per-run token budgets, and P-10 pause/resume gates",
      "KSpaces CRDT state sync with Lamport-clock LWW persistence in SQLite WAL",
      "MCP 2025-06-18 control plane with SSRF guards and automatic DLP secret redaction",
      "16-probe Golden Evaluation suite with signed SHA-256 receipts",
      "Official tri-language SDK parity: Python, TypeScript (@keelway/sdk), and Go",
      "Calibrated pricing: four seat tiers — Community $0, BYOM $15/seat, Pro $29/seat, Enterprise custom — plus Marketplace 85/15 revenue share, all at 0% token markup",
      "Zero-friction packaging: Python wheel, Homebrew formula, hardened multi-stage Docker image",
    ],
  },
];
