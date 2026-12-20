# 08 — Unified Developer Tool Ecosystem
Status: AUDIT-COMPLETE (from 01 audit + verified repo state) · Surface recommendations are PROPOSED
Date: 2026-12-20

## Surface inventory (verified)

| Surface | Exists? | Evidence | State | PROPOSED disposition |
|---------|---------|----------|-------|----------------------|
| CLI (`cli.py`) | YES | Runs; banner+workspace detection verified | Works from clone; never installed via install.sh on this machine | **PRIMARY** — becomes the wedge's `keelway verify` |
| REST API (`core.main:app`) | YES | Imports; 36 route entries; ADR-0045 sole /v1 authority | Real but heavyweight | Extract evidence endpoints → library/hosted verify |
| Second API (`keelway/`) | YES | 4.7k LOC, own FastAPI surface | Duplicates authority | **Remove or freeze** post-decision |
| dev-app (React) | YES | tsc --noEmit green; 10+ views; test-gated fallbacks | Works; ships inside wheel only if built first (F7 defect) | Reduce to evidence viewer or defer |
| web-console / web-next / studio | YES | Separate surfaces on other branches/HEAD | 4 web surfaces for one product | **Consolidate to 1 or 0** |
| MCP integration | YES | `keelway/mcp/` + `core/api/mcp_gateway_routes.py` | Present; user-edited commit path live | Defer until CLI adoption |
| SDKs | PARTIAL | `sdk/typescript` (Apache-2.0); Go mentioned in AGENTS | Zero-dep posture locked | Defer; evidence format first |
| Agent skills (SKILL.md) | YES | `.cursor/skills/verify-keelway` etc. | Repo-local | Useful later as procedure templates |
| CI/GitHub integration | PARTIAL | release-artifacts.yml, ci.yml exist; NO agent-gate Action | Releases work; no product Action | **BUILD post-decision** (wedge G's distribution) |
| Install scripts | YES×3 | scripts/install.sh + bin/ + web-next/public/ | Divergent | Converge to 1 (also W-1 finding) |
| Homebrew formula | YES×2 | Formula/keelway.rb + second copy | Repo-local, no tap | Fix only if CLI becomes primary dist |
| Docker/helm/k8s | YES (manifests) | Present, never smoke-tested | Unverified | Defer until hosted service exists |
| Desktop/mobile | NO | Not present | — | Defer (no demand) |

## Contracts & parity notes
- Three conflicting task-state models (16-member enum / inline strings / README "12-state") → pick ONE as the contract before exposing via SDK/MCP.
- Evidence bundle format = the durable cross-surface contract under wedge G (CLI writes it, Action reads it, API serves it, viewer renders it).
- Shared UI: keep single dev-app if retained; web-console/web-next/studio become dead surfaces to archive, not maintain.

## Distribution per surface (proposed)
CLI → pipx/pip + single install.sh + GitHub release binaries. Action → marketplace listing. API → optional hosted `verify` endpoint (post-demand). Viewer → static export from evidence bundle (no separate app).
