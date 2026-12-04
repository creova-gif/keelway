# Compute Provider Specification — `keelway.compute-spec/v1`

KEEL-COMP-001 WS-C. Provider-neutral capability contract and selection
interface for every compute backend Keelway can run agent work on —
exposed at `GET /v1/platform/compute/spec`, built by
`core.platform.compute_spec.build_compute_spec`, with deterministic
capability-based selection via `select_compute_provider`.

## Scope

| provider_id | display_name | status |
|---|---|---|
| `docker_runner` | Docker Runner | implemented |
| `seatbelt_sandbox` | macOS Seatbelt Sandbox | implemented |
| `bubblewrap_sandbox` | Linux Bubblewrap Sandbox | implemented |
| `local_process` | Local Process (env-scrubbed, unsandboxed) | implemented |
| `self_hosted_worker` | Self-Hosted Worker | not_implemented |
| `remote_dev_machine` | Remote Dev Machine | not_implemented |
| `managed_cloud` | Managed Cloud Compute | not_implemented |
| `enterprise_infra` | Enterprise Infrastructure | not_implemented |

## Capability dimensions

`capability_probe`, `provisioning`, `isolation`, `network_policy`,
`resource_limits`, `persistence`, `remote_execution`, `health_checks`,
`usage_metering`. Statuses: `supported` (committed code), `partial`,
`unsupported`, `not_implemented` — every cell carries `evidence`.

## Key facts the spec exposes

- **`docker_runner` is the only full environment provider**: provisioning
  (`create`/`destroy`/`list`), container isolation, `network` policy
  (default `none` — no egress), cgroup limits, and snapshot/restore.
- **Seatbelt/Bubblewrap are wrap-executors**, not environments: strong
  per-command isolation and rlimits, but no provisioning or persistence.
- **`local_process` is honestly unsandboxed** — env-scrubbed launch only
  (`core.security.env_scrub`); `isolation`, `network_policy`,
  `resource_limits` all `unsupported`. Selection prefers it last.
- **Nothing remote exists yet** — `remote_execution` is `unsupported`
  on every implemented provider; self-hosted workers, remote dev
  machines, managed cloud, and enterprise infra are `not_implemented`.
- **`usage_metering` is `partial` everywhere implemented** —
  `core/platform/usage_meter.py` records per-exec samples to
  `.keelway/usage/exec-usage.jsonl`: rusage child CPU/wall deltas for
  wrap-exec providers (`seatbelt_sandbox`, `bubblewrap_sandbox`,
  `local_process` via `run_agent_process`) and instantaneous
  `docker stats` snapshots for `docker_runner` execs. Surfaced in tool
  results as `usage` and aggregated at `GET /v1/platform/compute/usage`.
  It is best-effort observability, not billing-grade accounting
  (`ru_maxrss` is the largest child's peak; docker stats is a point-in-
  time sample, not per-exec attribution).

## Selection contract

`select_compute_provider(requirements, kind="exec"|"environment",
execution_model=..., probe=...)` returns the first provider in
deterministic preference order (docker → bubblewrap → seatbelt → local)
satisfying all `supported` requirements. `kind="environment"` requires
provisioning+persistence (docker_runner only). `execution_model` filters
to `container_env` / `wrap_exec` / `process`; `probe=True` skips
providers whose live availability check fails. Returns `None` when
nothing qualifies — it never fabricates a node and never selects a
planned provider.

**Wired**: `core.agents.sandbox.Sandbox` resolves its backend through
this selector (`execution_model="wrap_exec"`, `probe=True`,
requirements `isolation`+`resource_limits`) when no explicit backend is
given, and records `compute_provider_id` (surfaced in `diagnose()`).

**Environment dispatch**: `core.runner.dispatch.environment_command_runner`
provisions a `DockerEnvironmentRunner` via
`select_compute_provider(kind="environment", probe=True)` — the only
provider satisfying provisioning+persistence today. It adapts
`DockerRunnerBackend.exec` to the agent `command_runner` contract
(`(command, timeout) -> tool result`), runs commands as
`sh -c` inside the `--network none` container with timeout capped at
120s, tags results `sandbox="docker_runner"` + `env_id`, and fails
closed `(None, reason)` when no provider qualifies. `resolve_agent_command_runner`
is the unified dispatch point (`KEELWAY_AGENT_COMPUTE=sandbox|environment|auto`,
default `sandbox`) wired into guard/chat/route call sites.

**Usage metering**: `Sandbox.run`, `DockerRunnerBackend.exec`, and
`run_agent_process` all record usage samples (see `usage_metering`
above); `GET /v1/platform/compute/usage` aggregates the log.

## WS-C follow-ups this spec exposes

- Wire `select_compute_provider` into agent task dispatch so model /
  harness / compute selection is truly independent (currently sandbox
  choice is ad hoc at call sites).
- `network_policy` on seatbelt/bubblewrap is `partial` — expose
  explicit allow/deny knobs.
- `usage_metering` is `partial` — samples are recorded and aggregated,
  but docker stats is container-wide point-in-time (not per-exec) and
  rusage `ru_maxrss` is cumulative-max, not per-process. Billing-grade
  per-exec accounting needs cgroup `cpu.stat`/`memory.peak` reads or a
  stats sidecar before managed-cloud economics are honest.
