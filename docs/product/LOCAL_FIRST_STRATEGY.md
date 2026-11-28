# Keelway Local-First Strategy

> Canonical definition of "local-first" for Keelway — the vocabulary and the
> principles, each checked against verified implementation.

## 1. Vocabulary (these are not interchangeable)

| Term | Definition | Keelway today |
|---|---|---|
| **Local execution** | Agent/tool work happens in the local runtime process | [VERIFIED] — `core/runner`, sandboxed |
| **Local inference** | The model itself runs on the user's machine (Ollama/vLLM local) | [VERIFIED] — open-weight path, `docs/architecture/OPEN_WEIGHT_DEPLOYMENT.md` |
| **Hosted inference** | Model runs on someone else's GPU — either the user's own API key to a provider, or (future) Keelway-hosted | BYOM path [VERIFIED]; Keelway-hosted [MISSING] |
| **Remote execution** | The agent itself runs on cloud compute, not the local runtime | [MISSING] — Mode C, not built |
| **Offline operation** | Works with zero WAN | [VERIFIED] for community core + local inference; NOT for frontier-provider calls |
| **Self-hosted** | Keelway infra the customer operates (cluster, tenant budgets) | [VERIFIED] — `deploy/` helm/k8s |
| **Hybrid operation** | Local execution + user-chosen inference location | [VERIFIED] — `HYBRID_AI_ARCHITECTURE.md` |

**Rule**: an open-weight model is *not* automatically local. It is local
only when the endpoint is on the user's machine or their self-hosted
cluster. Remotely-hosted open-weight (e.g. a rented vLLM box) is hosted
inference and must be labeled as such in the model config UI.

## 2. The eight principles, scored

| # | Principle | Status | Evidence |
|---|---|---|---|
| 1 | Core workflows execute locally by default | ✅ | Runtime is the only engine; no remote path exists |
| 2 | Local projects accessible without Keelway cloud | ✅ | No cloud dependency anywhere in the runtime |
| 3 | User retains control of source & config | ✅ | All state in local SQLite + user FS |
| 4 | Local vs external providers explicitly distinguishable | ✅ | `open_weight` vs frontier tiers; air-gap flag on providers (`docs/architecture/MODEL_PROVIDER_CONTRACT.md`) |
| 5 | Cloud optional unless a capability requires it | ✅ | Everything verified works offline except provider calls |
| 6 | User informed before data leaves the machine | ⚠️ | Air-gap classes fail closed on cloud egress (`airgap.py` → 403); BYOM requests go to the user's configured endpoint — UI must keep the endpoint visible (model config shows provider + location) |
| 7 | Never call it "private/offline" when an external provider processes the payload | ⚠️ | Copy rule adopted; website claims "tapes never leave the machine" for Community — accurate for air-gapped routing only; keep honest |
| 8 | Account requirements need technical/commercial justification | ✅ | No account exists for local function; cloud account justified only by Mode B/C/D capabilities |

## 3. Data-leaves-machine points (single source of truth)

1. **Frontier/BYOM inference** — prompts+context to the configured provider endpoint.
2. **Third-party agent CLIs** (claude/codex via ENG-042→051) — under the
   user's own vendor account.
3. **Website early-access form** — email to private intake webhook.
4. **Future cloud features** — sync, remote exec, billing, telemetry.
Nothing else egresses. Telemetry is opt-in (`core/security/telemetry.py`);
verify per `docs/engineering/BETA_RELEASE_CHECKLIST.md` §network.

## 4. Non-goals

- No mandatory cloud subscription for local function — that would violate
  principle 8 and the positioning.
- No silent telemetry. No phoning home in Mode A.
- No "local-first-washed" claims — every privacy statement maps to a data
  point in §3 or `docs/security/DATA_OWNERSHIP.md`.
