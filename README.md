<p align="center">
  <a href="https://creova-gif.github.io/keelway/">
    <img src=".github/assets/keelway-banner.webp" alt="Keelway — deterministic runtime for governed AI agents" />
  </a>
</p>

<p align="center">
  <a href="https://creova-gif.github.io/keelway/"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/assets/buttons/docs-dark.svg" /><img src=".github/assets/buttons/docs-light.svg" height="40" alt="Documentation" /></picture></a>
  <a href="https://creova-gif.github.io/keelway/"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/assets/buttons/site-dark.svg" /><img src=".github/assets/buttons/site-light.svg" height="40" alt="Website" /></picture></a>
  <a href="https://github.com/creova-gif/keelway"><picture><source media="(prefers-color-scheme: dark)" srcset=".github/assets/buttons/star-dark.svg" /><img src=".github/assets/buttons/star-light.svg" height="40" alt="Star on GitHub" /></picture></a>
</p>

## Meet keelway-verify

AI agents move fast; audits move slowly. `keelway-verify` closes the gap —
a CLI and CI gate that turns every agent run into a signed, verifiable bundle:
each tool call, each policy decision, every human approval and outcome,
sealed in a record you can replay, diff, and gate a pull request on.

```bash
pip install "git+https://github.com/creova-gif/keelway.git#subdirectory=pkgs/keelway-evidence"

keelway-verify keygen -o org.pem
keelway-verify record --from claude session.jsonl --key org.pem -o run.kev.json
keelway-verify check run.kev.json --key org.pem.pub
```

Gate a pull request with the same check:

```yaml
- uses: creova-gif/keelway@main
```

`keelway-evidence` `v0.1.0` · 71 tests green · the evidence gate
[runs on this repository's own pull requests](https://github.com/creova-gif/keelway/pull/459/checks).

[![Python 3.11+](https://img.shields.io/badge/python-3.11%20%7C%203.12%20%7C%203.14-blue.svg)](https://www.python.org/)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-indigo.svg)](./LICENSE)
[![CI](https://github.com/creova-gif/keelway/actions/workflows/ci.yml/badge.svg)](https://github.com/creova-gif/keelway/actions/workflows/ci.yml)

## Inside Keelway

### Nothing executes without your signature

Every pending gate across every run lands in one approval queue, grouped by
risk. Decisions are per-action — no bulk approve — and each card shows the
exact payload the policy engine evaluated. Approvals and denials write to the
same chain; nothing is silent.

<img src=".github/assets/keelway-approvals.webp" alt="The P-10 approval queue: pending gates grouped by risk with per-action approve, deny and payload inspection" />

### Records, not git

Keelway's version surface is the sealed record ledger: hash-chained entries
you can diff, rewind, and verify. Git stays the code's job — the ledger is
the agent's.

<img src=".github/assets/keelway-ledger.webp" alt="The sealed record ledger: hash-chained run entries with a P-10 gated git push and its diff under review" />

### A deterministic runtime underneath

`keelway-verify` is the extracted wedge of **Keelway** by Sorvex Labs — a
sovereign, local-first agent runtime: an explicit 12-state lifecycle engine,
OS-confined tool sandboxes, human-approval governance, and SHA-256 flight
tapes in one customer-managed stack. The platform powers the evidence layer;
the platform is not the pitch.

<img src=".github/assets/keelway-agents.webp" alt="The Keelway unified app shell: registered agent manifests with p-10 permission scopes and gated status" />

### The verification line

`keelway-verify` is one product in the Sorvex Labs verification line — tools
that make claims about software provable:

- **keelway-verify** — prove what your AI agents *did*: signed run bundles,
  tool calls, approvals, verify outcomes.
- **[attestline](https://github.com/creova-gif/attestline)** — prove the code
  matches *what was specified*: spec↔code verification, every claim cited to
  a `file:line`.

Both are built on the same evidence spine: Merkle-chained, DLP-redacted run
records.

---

<details>
<summary><strong>Implementation status &amp; technical scope matrix</strong></summary>
<br>

To maintain strict claim-to-code parity for engineering and security reviewers, every capability is categorized by its verified runtime mechanism:

| Subsystem | Status | Verified Implementation & Exact Scope |
|---|---|---|
| **Deterministic Lifecycle Engine** | **Implemented & Verified** | Explicit state transition graph (`core/orchestration/state.py`, `keelway_core/engine.py`, `keelway/core/models.py`) covering canonical 12-state agent execution (`CREATED` → `CONTEXT_LOADING` → `PLANNING` → `PLAN_READY` → `AWAITING_APPROVAL` → `EXECUTING` → `VERIFYING` → `COMPLETED`, plus `PAUSED`, `BLOCKED`, `FAILED`, `CANCELLED`) |
| **OS Command Sandbox** | **Implemented & Verified** | Linux `bubblewrap` (`--unshare-net`, masked `/home`/`/root`, read-only `.git`/`.keelway`) & macOS `sandbox-exec` Seatbelt (`(deny network*)`), scrubbed child env (`core/security/env_scrub.py`), and live escape self-test (`Sandbox.verify()` in `core/agents/sandbox.py`) |
| **P-10 Gate & 2-Human Quorum** | **Partial — authz hardening pending** | Role enforcement (`Security Lead` + `Platform Owner`), bot/agent actor rejection, source-default signing key refusal, and HMAC-SHA256 signatures bound to `patch_hash` (`keelway/approvals/quorum.py`, `core/security/approval_rules.py`) — **but** `Principal.actor` is a caller-chosen token name, so the two-distinct-humans guarantee is not yet enforceable, and approvals bind to `active_quorum_id` rather than the request nonce (eng-review D20/D28, fixes designed not yet implemented) |
| **SHA-256 Flight Tapes & Audit Chain** | **Implemented & Verified** | Pre-storage DLP secret redaction, SQLite WAL SHA-256 flight recorder tapes (`core/platform/flight_tape.py`, `core/orchestration/flight_recorder.py`), and append-only hash-chained audit events (`seq:kind:payload_digest:prev_hash` in `keelway/audit/recorder.py`) |
| **Hybrid 4D Gateway & Air-Gap Mode** | **Implemented & Verified** | Drop-in `/v1/chat/completions`, stateful `/v1/responses`, `/v1/routing/explain` (weight license, hosting, inference operator, data boundary), and fail-closed `AirGapViolationError` (`HTTP 403`) blocking cloud egress on `private` / `air_gap` workloads |
| **Speculative Route/Prefix Orchestration** | **Implemented (HTTP-Level)** | Application/HTTP-level draft-and-verify orchestration (`core/models/speculative.py`) pairing a draft `ChatCompletionRequest` adapter with target-model verification prompts or lexical prefix alignment and cost-ledger accounting — **not** low-level GPU token-logit / shared-KV-cache kernel speculative decoding |
| **Tri-Language Zero-Dep SDKs** | **Implemented & Verified** | Python (`core/sdk`), TypeScript (`@keelway/sdk`, zero runtime npm dependencies), and Go (`keelway-go`, pure Go 1.22+ stdlib with `-race` CI verification) |
| **Tier-2 Hardware Security HAL** | **Experimental (Simulated)** | TPM 2.0 PCR quotes, PIV smartcard checks, Dual-WORM receipts, and 2-of-3 Shamir recovery (`keelway/hal/`) are software-modeled specifications requiring physical HSM/TPM hardware certification for field deployment |

</details>

<details>
<summary><strong>Architecture &amp; trust boundaries</strong></summary>
<br>

```mermaid
flowchart TD
    subgraph TB1["Trust Boundary 1: Operator & Client Surfaces"]
        CLI["Sovereign CLI (cli.py / keelway-ops)"]
        DevApp["Unified 12-View Dev Tool (127.0.0.1:7420/app)"]
        Studio["Keelway Studio IDE (/studio)"]
        SDKs["Zero-Dep Tri-SDKs (Python / @keelway/sdk / keelway-go)"]
    end

    subgraph TB2["Trust Boundary 2: Deterministic Runtime & 4D Policy Router"]
        StateEngine["12-State Lifecycle Engine (CREATED -> PLANNING -> AWAITING_APPROVAL -> EXECUTING -> VERIFYING -> COMPLETED)"]
        Router["4D Provenance Router & Air-Gap Gate (AirGapViolationError HTTP 403)"]
        SpecOrch["HTTP Speculative Draft/Verify Orchestrator (core/models/speculative.py)"]
        KFlow["KFlow Topological DAG & KSpaces LWW CRDT"]
    end

    subgraph TB3["Trust Boundary 3: Separation-of-Duty Human Governance (P-10)"]
        Quorum["2-Human Quorum Service (Security Lead + Platform Owner)"]
        PatchBind["HMAC-SHA256 Signature Bound to patch_hash (No Bot/Self-Quorum)"]
    end

    subgraph TB4["Trust Boundary 4: OS Process Confinement Sandbox"]
        EnvScrub["Environment Scrubber (scrub_env strips API keys/tokens)"]
        Bwrap["Linux bubblewrap (--unshare-net, masked /home, RO .git/.keelway)"]
        Seatbelt["macOS Seatbelt (sandbox-exec deny network*, workspace-scoped writes)"]
    end

    subgraph TB5["Trust Boundary 5: Tamper-Evident Audit & Encrypted Persistence"]
        DLP["Pre-Storage DLP Secret Redactor"]
        FlightTape["SHA-256 Flight Recorder Tapes (SQLite WAL)"]
        MerkleAudit["Hash-Chained Merkle/Event Audit Ledger (seq:kind:payload_digest:prev_hash)"]
        Vault["AES-256-GCM + HKDF Secret Vault & CycloneDX 1.5 SBOM"]
    end

    subgraph Providers["Model Inference Backends"]
        LocalModels["Local / Customer-VPC OpenCore (Ollama / vLLM)"]
        FrontierModels["Frontier Cloud APIs (Anthropic / OpenAI / Gemini)"]
    end

    CLI & DevApp & Studio & SDKs --> StateEngine
    StateEngine --> KFlow
    StateEngine --> Router
    Router -->|"private / air_gap = true"| LocalModels
    Router -->|"public / hybrid policy"| SpecOrch
    SpecOrch --> LocalModels
    SpecOrch --> FrontierModels
    StateEngine -->|"Tier 3 / High-Risk Mutation"| Quorum
    Quorum --> PatchBind
    PatchBind -->|"Verified Approval Nonce"| EnvScrub
    EnvScrub --> Bwrap & Seatbelt
    StateEngine & Bwrap & Seatbelt --> DLP
    DLP --> FlightTape & MerkleAudit & Vault
```

</details>

<details>
<summary><strong>Platform surfaces</strong></summary>
<br>

| Surface | Default Bind | Entrypoint / Source | Launch Command |
|---|---|---|---|
| **Unified 12-View Sovereign Dev Tool** | `127.0.0.1:7420/app` | `dev-app/` → `core/dev_app_dist/` (`core.main:app`) | `keelway dev` |
| **Keelway Studio IDE** | `127.0.0.1:7420/studio` | `core/studio/` (`core.main:app`) | `keelway dev` or `keelway desktop` |
| **Governance Control Plane** | `127.0.0.1:8000/` | `keelway/api/app.py` (`keelway-ops`) | `keelway-ops serve` or `make serve` |
| **Next.js 15 Product & Docs Site** | `:3000` (dev/prod) | `web-next/` | `npm --prefix web-next run dev` |

</details>

<details>
<summary><strong>Core v1.2.0 capabilities</strong></summary>
<br>

- **Unified 12-View Sovereign Dev Tool (`/app`)**: Overview, Agent Chat, Coding Workspace (AST symbol index + safe patcher), Agent Teams, PM Issues & Sprints, Product PRDs & Feedback, Diataxis Docs, KFlow Automation & KSpaces CRDT, No-Code Blueprint Studio, Security/Vault/MCP/SBOM, and Subscriptions/Golden Evals — verified against **WCAG 2.2 AA (`axe-core`)**.
- **Hybrid OpenCore + Frontier 4D Gateway**: Drop-in `/v1/chat/completions`, stateful `/v1/responses`, `/v1/routing/explain` (weight license, hosting, inference operator, data residency boundary), `/v1/opencore/*` hardware/LoRA/Modelfile control, HTTP-level speculative draft/prefix routing (`core/models/speculative.py`), and `/v1/eval/swarm` MiroFish multi-agent simulation.
- **Canonical 4-Tier Pricing & BYOM 0% Markup**: Community (`$0`), BYOM Seat (`$15/seat/mo` annual — **0% token markup** on customer API keys or local GPUs), Pro (`$29/seat/mo`), and Enterprise (contact).
- **P-10 Human Approval Gate & Supply Chain Security**: Separation-of-duty P-10 human approval gate (`core/security/approval_rules.py`, `keelway/approvals/quorum.py`), workspace RBAC (`owner`, `admin`, `developer`, `operator`, `viewer`), AES-256-GCM local secret vault, SSRF-hardened HMAC-SHA256 webhooks, OS sandboxing (macOS Seatbelt & Linux Bubblewrap), and CycloneDX 1.5 SBOM provenance (`/v1/platform/security/sbom`).
- **MCP `2025-06-18` Control Plane, KFlow DAGs & KSpaces CRDT**: Built-in + SSE/stdio MCP server registry with automatic DLP secret redaction (`/v1/platform/mcp/*`), cycle-checked topological DAG execution with per-run token budgets and P-10 pause/resume (`/v1/platform/automation/workflows/execute`), and deterministic Lamport LWW CRDT state sync (`/v1/platform/kspaces/*`).
- **16-Probe Deterministic Golden Evaluation Suite**: Zero-egress subsystem verification across `workspace_ast`, `governance_p10`, `security_redteam`, and `routing_pricing` with SHA-256 SQLite WAL receipts (`keelway eval-suite --category all`).

</details>

<details>
<summary><strong>Engineering decisions &amp; security boundaries</strong></summary>
<br>

1. **Explicit State Machine Over Unbounded Agent Loops**: Rather than allowing opaque autonomous retry loops, agent runs traverse validated transitions (`VALID_TRANSITIONS` in `core/orchestration/state.py` and `RunStatus` in `keelway/core/models.py`). Illegal state jumps raise `InvalidStateTransitionError`, and high-risk tool actions halt in `AWAITING_APPROVAL` until a cryptographic approval decision is recorded.
2. **OS Sandbox Confinement & Live Escape Self-Testing (`bubblewrap` & Seatbelt)**: Before executing any agent command, `Sandbox.verify()` (`core/agents/sandbox.py`) creates an ephemeral probe directory and attempts seven live escapes (reading sibling host secrets, writing outside workspace, opening a TCP socket, and reading/writing `.git` or `.keelway`). If any escape succeeds or no OS backend exists, `Sandbox.require_verified()` fails closed (`SandboxUnavailable`) rather than falling back to an unconfined host shell. *Boundary disclosure:* OS process sandboxes share the host kernel and are not hardware microVMs; untrusted multi-tenant SaaS workloads require outer VM/gVisor isolation.
3. **Two-Person Human Quorum & Patch-Hash Binding**: Production approvals in `TwoHumanQuorumService` (`keelway/approvals/quorum.py`) require two distinct human principals holding `Security Lead` and `Platform Owner` roles, reject actor IDs matching automated substrings (`agent`, `bot`, `ci`, `service_account`), refuse source-default signing secrets (`InsecureDefaultConfiguration`), and invalidate the quorum (`ERR_PATCH_HASH_MUTATED_QUORUM_INVALIDATED`) if a single byte of the diff changes after review. *Boundary disclosure:* `Principal.actor` is currently a caller-chosen token name rather than an authenticated identity, so a single operator could mint two principals — the two-distinct-humans guarantee is not yet enforceable. Approvals also bind to `active_quorum_id`, so a delayed approval can sign a superseding request. Auth-derived principals bound to a human-identity table and nonce-bound approval are designed but not yet implemented (eng-review D20/D28).
4. **Tamper-Evident Flight Tapes vs. Keyed Non-Repudiation**: Flight recorder tapes and `AuditRecorder` chains (`seq:kind:payload_digest:prev_hash`) use canonical JSON + SHA-256 chaining in SQLite WAL. As documented in [`SECURITY.md`](./SECURITY.md), unkeyed SHA-256 chains are *tamper-evident* against accidental corruption or partial edits, whereas an attacker with raw disk write access could recompute unkeyed hashes; evidentiary non-repudiation relies on HMAC-signed receipts (`KEELWAY_POLICY_SIGNING_KEY`) and Ed25519 manifest signatures.
5. **HTTP-Level Speculative Orchestration Trade-Offs**: `SpeculativeDecodingEngine` (`core/models/speculative.py`) operates across provider HTTP adapters (draft completion + target verification prompt or prefix check) rather than sharing GPU KV-caches inside a C++/CUDA inference kernel. It reduces frontier output-token spend when a fast local OpenCore model drafts accepted completions, whereas serial remote-API round-trips can increase wall-clock latency if draft acceptance is low.
6. **Fail-Closed Secrets, Container Isolation & Private PII Intake**: Child tool environments are scrubbed via `core/security/env_scrub.py` (tested against every secret variable in [`.env.example`](./.env.example)); the production [`Dockerfile`](./Dockerfile) runs multi-stage `python:3.14-slim` as non-root UID `10001:10001`; and [`api/early-access.js`](./api/early-access.js) enforces strict `Origin` allowlists, `4 KB` payload bounds, per-IP rate limiting, and private HTTPS webhook delivery (`EARLY_ACCESS_WEBHOOK_URL`), failing closed (`503`) rather than ever posting user emails to public GitHub Issues.

</details>

<details>
<summary><strong>Full installation &amp; configuration</strong></summary>
<br>

### 1. Source Checkout or Python Wheel (`pip` / `uv`)

```bash
git clone https://github.com/creova-gif/keelway.git
cd keelway
cp .env.example .env   # Optional: configure model keys or local Ollama URL; never commit .env
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"

# Build & install standalone wheel (bundles /app and /studio SPA assets)
python -m build --wheel --outdir dist/
```

Installed console scripts:
- `keelway` → `cli:main` (Unified Dev Tool, Studio, MCP, Golden Eval Suite, Vault, Workspace, TUI)
- `keelway-ops` → `keelway.cli.main:main` (Governance Control Plane `:8000`, Runner Daemon, Audit Verification)
- `keelway-core` → deprecated alias for `keelway-ops` (emits a warning; will be removed in a future release)

### 2. POSIX Installer & Homebrew Formula

```bash
# Inspect zero-write installation plan first
./scripts/install.sh --dry-run --json
sh web-next/public/install.sh --dry-run

# Homebrew formula (macOS / Linuxbrew)
ruby -c Formula/keelway.rb
```

### 3. Non-Root Docker & Docker Compose

[`Dockerfile`](./Dockerfile) builds a multi-stage `python:3.14-slim` image running as unprivileged UID `10001:10001` with aligned `/usr/local/lib/python3.14/site-packages` artifacts and a persistent `/data` volume (`KEELWAY_STATE_DIR=/data/.keelway`, `KEELWAY_DB_PATH=/data/keelway_audit.db`), exposing both `:8000` (Governance Control Plane) and `:7420` (Unified Platform API & `/app`).

```bash
export KEELWAY_POLICY_SIGNING_KEY="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
docker compose up -d
```

</details>

<details>
<summary><strong>Official tri-language SDKs (100% parity)</strong></summary>
<br>

All three SDKs expose full parity across Inference, 4D Routing, OpenCore, Governance, GPU Cluster Scheduling, MCP Control Plane, Golden Evals, KFlow DAG Execution, KSpaces CRDT Sync, and CycloneDX SBOM verification:

1. **Python (`core.sdk`)** — Sync `KeelwayClient` & Async `AsyncKeelwayClient`:
   ```python
   from core.sdk import KeelwayClient

   with KeelwayClient(base_url="http://127.0.0.1:7420", token="kw_live_...") as client:
       run = client.platform.execute_kflow_dag("WF-01", nodes=[{"id": "lint", "kind": "agent"}])
       sbom = client.platform.get_platform_sbom()
   ```
2. **TypeScript (`@keelway/sdk` in `sdk/typescript/`)** — Zero runtime dependencies, Node 20+ / Bun / Deno / Workers:
   ```ts
   import { KeelwayClient } from "@keelway/sdk";

   const client = new KeelwayClient({ baseUrl: "http://127.0.0.1:7420", apiKey: "kw_live_..." });
   const state = await client.platform.getKspacesState({ workspace_id: "default" });
   ```
3. **Go (`github.com/keelway/keelway-go` in `sdk/go/`)** — Pure Go 1.22+ standard library:
   ```go
   client := keelway.NewClient("http://127.0.0.1:7420", keelway.WithAPIKey("kw_live_..."))
   sbom, err := client.Platform.GetPlatformSbom(ctx, "default")
   ```

</details>

<details>
<summary><strong>Engineering verification &amp; release gates</strong></summary>
<br>

```bash
# 1. Universal 8-stage engineering quality gate (Python, Tri-SDKs, Website drift, Sandbox, E2E)
./scripts/verify_engineering_gates.sh

# 2. Deterministic 16-probe Golden Evaluation Suite
keelway eval-suite --category all --json

# 3. Official TypeScript & Go SDK suites + Unified Dev Tool WCAG 2.2 AA suite
./sdk/typescript/node_modules/.bin/tsc -p sdk/typescript/tsconfig.json && npm --prefix sdk/typescript test
(cd sdk/go && go vet ./... && go test ./... -race)
npm --prefix dev-app test

# 4. Fail-closed macOS Seatbelt + live Ollama release gate (.github/workflows/release-gate-macos.yml)
python -m tests.release_live_gate
```

</details>

---

## Contributing

Found a bug you can fix? Open an issue first, then send a pull request.
Tests and documentation improvements are welcome too.

[Security](./SECURITY.md) · [Docs](https://creova-gif.github.io/keelway/) · [Sorvex Labs](https://github.com/creova-gif)
