"""KEEL-COMP-001 WS-C — compute provider capability spec tests."""

from core.platform.compute_spec import (
    CAPABILITY_DIMENSIONS,
    COMPUTE_SPEC_SCHEMA,
    PLANNED_PROVIDERS,
    build_compute_spec,
    select_compute_provider,
)


class TestComputeSpecShape:
    def test_schema_and_dimensions(self):
        spec = build_compute_spec()
        assert spec["schema"] == COMPUTE_SPEC_SCHEMA
        assert spec["capability_dimensions"] == list(CAPABILITY_DIMENSIONS)
        assert spec["detection"] == "static"
        assert spec["provider_count"] == len(spec["providers"])

    def test_implemented_and_planned_providers(self):
        spec = build_compute_spec()
        by_id = {p["provider_id"]: p for p in spec["providers"]}
        for pid in ("docker_runner", "seatbelt_sandbox", "bubblewrap_sandbox", "local_process"):
            assert by_id[pid]["status"] == "implemented"
            assert by_id[pid]["selectable"] is True
        for planned in PLANNED_PROVIDERS:
            assert by_id[planned["provider_id"]]["status"] == "not_implemented"
            assert by_id[planned["provider_id"]]["selectable"] is False

    def test_every_implemented_provider_fully_scored(self):
        spec = build_compute_spec()
        for p in spec["providers"]:
            if p["status"] != "implemented":
                continue
            assert set(p["dimensions"].keys()) == set(CAPABILITY_DIMENSIONS)
            for cell in p["dimensions"].values():
                assert cell["status"] in {"supported", "partial", "unsupported"}
                assert cell["evidence"]

    def test_docker_runner_is_strongest_isolation(self):
        spec = build_compute_spec()
        by_id = {p["provider_id"]: p for p in spec["providers"]}
        docker = by_id["docker_runner"]["dimensions"]
        assert docker["isolation"]["status"] == "supported"
        assert docker["network_policy"]["status"] == "supported"
        assert docker["persistence"]["status"] == "supported"

    def test_local_process_honestly_unsandboxed(self):
        spec = build_compute_spec()
        by_id = {p["provider_id"]: p for p in spec["providers"]}
        local = by_id["local_process"]["dimensions"]
        assert local["isolation"]["status"] == "unsupported"
        assert local["resource_limits"]["status"] == "unsupported"

    def test_deterministic(self):
        assert build_compute_spec() == build_compute_spec()


class TestComputeSelection:
    def test_default_exec_selects_docker_first(self):
        sel = select_compute_provider(kind="exec")
        assert sel is not None
        assert sel["provider_id"] == "docker_runner"

    def test_environment_kind_requires_provisioning(self):
        sel = select_compute_provider(kind="environment")
        assert sel is not None
        assert sel["provider_id"] == "docker_runner"

    def test_requirements_filter(self):
        # Only docker_runner supports provisioning+persistence together.
        sel = select_compute_provider(["provisioning", "persistence"], kind="exec")
        assert sel is not None and sel["provider_id"] == "docker_runner"
        # Impossible requirement → None, never a fabricated provider.
        assert select_compute_provider(["remote_execution"], kind="exec") is None
        assert select_compute_provider(["usage_metering"], kind="exec") is None

    def test_unknown_kind_returns_none(self):
        assert select_compute_provider(kind="teleport") is None

    def test_never_selects_planned_provider(self):
        sel = select_compute_provider([], kind="exec")
        assert sel["provider_id"] in {
            "docker_runner", "seatbelt_sandbox", "bubblewrap_sandbox", "local_process"}

    def test_execution_model_filter(self):
        sel = select_compute_provider(
            ("isolation", "resource_limits"), kind="exec",
            execution_model="wrap_exec")
        assert sel is not None
        assert sel["execution_model"] == "wrap_exec"
        assert sel["provider_id"] in {"bubblewrap_sandbox", "seatbelt_sandbox"}
        # container_env filter excludes wrap providers entirely.
        sel_env = select_compute_provider(kind="exec", execution_model="container_env")
        assert sel_env["provider_id"] == "docker_runner"
        # No wrap_exec provider satisfies provisioning+persistence.
        assert select_compute_provider(
            ("provisioning",), kind="exec", execution_model="wrap_exec") is None

    def test_probe_skips_unavailable(self, monkeypatch):
        from core.agents.sandbox import BubblewrapBackend, SeatbeltBackend

        monkeypatch.setattr(BubblewrapBackend, "available", classmethod(lambda cls: False))
        monkeypatch.setattr(SeatbeltBackend, "available", classmethod(lambda cls: True))
        sel = select_compute_provider(
            ("isolation", "resource_limits"), kind="exec",
            execution_model="wrap_exec", probe=True)
        assert sel is not None and sel["provider_id"] == "seatbelt_sandbox"


class TestSandboxWiring:
    def test_sandbox_uses_compute_selection(self, tmp_path):
        """WS-C: Sandbox.__init__ resolves backend via compute-spec selection."""
        from core.agents.sandbox import Sandbox
        sb = Sandbox(tmp_path)
        # On any dev machine the selected provider id must be a real spec id
        # and consistent with the resolved backend name.
        assert sb.compute_provider_id in {
            "seatbelt_sandbox", "bubblewrap_sandbox", ""}
        provider_to_backend = {"seatbelt_sandbox": "seatbelt",
                               "bubblewrap_sandbox": "bubblewrap"}
        if sb.compute_provider_id:
            assert sb.backend_name == provider_to_backend[sb.compute_provider_id]
        diag = sb.diagnose()
        assert diag["compute_provider"] == sb.compute_provider_id

    def test_explicit_backend_still_wins(self, tmp_path):
        from core.agents.sandbox import Sandbox
        sb = Sandbox(tmp_path, backend="seatbelt")
        assert sb.backend_name == "seatbelt"
        assert sb.compute_provider_id == "seatbelt_sandbox"


class TestComputeSpecProbe:
    def test_probe_attaches_detection(self):
        spec = build_compute_spec(probe=True)
        assert spec["detection"] == "live"
        docker = next(p for p in spec["providers"] if p["provider_id"] == "docker_runner")
        assert "detection" in docker
        assert "available" in docker["detection"]
