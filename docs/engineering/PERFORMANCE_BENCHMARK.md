# Performance Benchmark — Local-First Runtime

> KEEL-PROD-044. Method: isolated `KEELWAY_STATE_DIR`, `uvicorn
> core.main:app` on 127.0.0.1:8641, macOS arm64 (M-series), Python 3.11.
> One run, 2026-11-28 — directional numbers, not a CI gate.

## Boot

| Metric | Result |
|---|---|
| Cold boot → `/health` 200 (spawn→ready, 250ms poll) | **1.52s** |

## Endpoint latency (authed `auditor` token, n≥5, ms)

| Endpoint | p50 | max | Note |
|---|---|---|---|
| `GET /health` (unauth) | 34.1 | 196.6 | warm-up included in loop |
| `GET /v1/auth/whoami` | 2.3 | 18.0 | |
| `GET /v1/agent/runs` | 2.0 | 3.1 | |
| `GET /v1/audit/merkle/root` | 72.4 | 1057.3 | first call reads/warms the chain; later calls <100ms |
| `GET /v1/doctor` | 777.2 | 2271.1 | full diagnostics sweep — expect slow |
| `GET /v1/entitlements/status` | 8.5 | 32.1 | |
| `GET /app` (dev-app shell) | 2.2 | 85.5 | static dist serve |
| **401 on unauthenticated request** | 2.3–4.0 | — | auth gate cost is negligible |

## Interpretation

- Interactive endpoints land at single-digit ms — the local runtime is
  comfortably inside UI responsiveness budgets.
- `doctor` (~0.8s p50) is a diagnostic sweep, not an interactive path;
  fine for a "check health" action, should not run per-keystroke.
- `merkle/root` first-call cost is chain verification over the tape;
  acceptable at interactive frequency, and the amplitude (1s) only
  appears on cold first read.

## Clean-container install (python:3.11-slim, measured 2026-11-28)

| Metric | Value |
|---|---|
| `scripts/install.sh` wall time (venv + pip deps, cold cache) | **11.6s** |
| Steps | 1 command (`install.sh`); binary at `~/.local/bin/keelway` |
| `keelway doctor --json` | 300ms — `DEGRADED` only on model providers absent (bare box, expected); DB/WAL, air-gap 5/5, entitlements COMMUNITY, SBOM provenance all OK |

## Not yet measured (follow-ups)

- Install→first-workspace and install→first-receipt wall time on a clean
  machine (install itself now benched above; workspace/receipt steps pending).
- Agent run latency (model-dependent; needs BYOM/Ollama bench pass).
- Tape write throughput under sustained agent load.
- Memory footprint trend over a long session.

## Reproduce

```bash
KEELWAY_STATE_DIR=/tmp/bench/state python3 -m uvicorn core.main:app \
  --host 127.0.0.1 --port 8641 &
# poll /health for ready time; curl -w '%{time_total}' per endpoint
```

## Local inference (Ollama, measured 2026-11-28)

| Call | Latency |
|---|---|
| `POST /v1/chat/completions` medgemma:4b cold (first call) | 2745ms |
| same, warm | 390ms |

Provider `local` → `OpenWeightProviderAdapter` → Ollama `/api/chat`
(127.0.0.1:11434). Token usage tracked in `keelway_metadata`.
