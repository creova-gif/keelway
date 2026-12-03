"""KEEL-COMP-001 WS-C — compute dispatch tests."""

from pathlib import Path

from core.runner.dispatch import DockerEnvironmentRunner, environment_command_runner
from core.runner.environments import EnvExecResult, RunnerEnvironment


class _FakeBackend:
    """Stand-in for DockerRunnerBackend — no docker daemon needed."""

    name = "docker"

    def __init__(self):
        self.created = []
        self.exec_calls = []
        self.destroyed = []

    def available(self):
        return True

    def diagnostic_reason(self):
        return "ok"

    def create(self, workspace, image=None, **kwargs):
        env = RunnerEnvironment(
            env_id="keelway-env-test123", backend="docker",
            image=image or "alpine:latest", workspace=str(workspace),
            network="none", created_at=0.0,
        )
        self.created.append(env)
        return env

    def exec(self, env_id, argv, *, timeout=30, max_output=200_000, workdir=None):
        self.exec_calls.append((env_id, argv, timeout))
        return EnvExecResult(exit_code=0, stdout="hello\n", stderr="",
                             timed_out=False, duration_ms=1.0)

    def destroy(self, env_id, *, remove_snapshots=True):
        self.destroyed.append(env_id)
        return {"destroyed": env_id}


def test_runner_wraps_exec_result(tmp_path, monkeypatch):
    import core.runner.dispatch as dispatch
    backend = _FakeBackend()
    monkeypatch.setattr(dispatch, "DockerRunnerBackend", lambda: backend)
    monkeypatch.setattr(
        dispatch, "select_compute_provider",
        lambda *a, **k: {"provider_id": "docker_runner", "display_name": "Docker Runner"},
    )
    runner, detail = environment_command_runner(tmp_path)
    assert runner is not None
    assert "keelway-env-test123" in detail
    out = runner("echo hi", 30)
    assert out["command"] == "echo hi"
    assert out["exit_code"] == 0
    assert out["stdout"] == "hello\n"
    assert out["sandbox"] == "docker_runner"
    assert out["env_id"] == "keelway-env-test123"
    assert out["network"] == "none"
    assert backend.exec_calls[0][1] == ["sh", "-c", "echo hi"]
    runner.close()
    assert backend.destroyed == ["keelway-env-test123"]


def test_runner_fails_closed_without_provider(tmp_path, monkeypatch):
    import core.runner.dispatch as dispatch
    monkeypatch.setattr(dispatch, "select_compute_provider", lambda *a, **k: None)
    runner, detail = environment_command_runner(tmp_path)
    assert runner is None
    assert "no environment compute provider" in detail


def test_runner_rejects_non_docker_selection(tmp_path, monkeypatch):
    import core.runner.dispatch as dispatch
    monkeypatch.setattr(
        dispatch, "select_compute_provider",
        lambda *a, **k: {"provider_id": "seatbelt_sandbox"},
    )
    runner, _ = environment_command_runner(tmp_path)
    assert runner is None


def test_runner_timeout_capped(tmp_path, monkeypatch):
    import core.runner.dispatch as dispatch
    backend = _FakeBackend()
    monkeypatch.setattr(dispatch, "DockerRunnerBackend", lambda: backend)
    monkeypatch.setattr(
        dispatch, "select_compute_provider",
        lambda *a, **k: {"provider_id": "docker_runner"},
    )
    runner, _ = environment_command_runner(tmp_path)
    runner("sleep 999", 500)
    assert backend.exec_calls[0][2] == 120


class TestResolveAgentCommandRunner:
    def test_default_is_sandbox(self, tmp_path, monkeypatch):
        import core.runner.dispatch as dispatch
        monkeypatch.delenv("KEELWAY_AGENT_COMPUTE", raising=False)
        called = {}

        def _fake_sandbox(root):
            called["sandbox"] = True
            return (lambda c, t: {"ok": True}, "sandbox detail")

        monkeypatch.setattr(
            "core.agents.sandbox.verified_command_runner", _fake_sandbox)
        runner, detail = dispatch.resolve_agent_command_runner(tmp_path)
        assert called.get("sandbox") is True
        assert detail == "sandbox detail"
        assert runner("x", 1) == {"ok": True}

    def test_environment_preference(self, tmp_path, monkeypatch):
        import core.runner.dispatch as dispatch
        backend = _FakeBackend()
        monkeypatch.setattr(dispatch, "DockerRunnerBackend", lambda: backend)
        monkeypatch.setattr(
            dispatch, "select_compute_provider",
            lambda *a, **k: {"provider_id": "docker_runner"},
        )
        runner, detail = dispatch.resolve_agent_command_runner(
            tmp_path, prefer="environment")
        assert isinstance(runner, DockerEnvironmentRunner)
        assert "docker env" in detail

    def test_environment_fails_closed(self, tmp_path, monkeypatch):
        import core.runner.dispatch as dispatch
        monkeypatch.setattr(dispatch, "select_compute_provider", lambda *a, **k: None)
        runner, detail = dispatch.resolve_agent_command_runner(
            tmp_path, prefer="environment")
        assert runner is None

    def test_auto_falls_back_to_sandbox(self, tmp_path, monkeypatch):
        import core.runner.dispatch as dispatch
        monkeypatch.setattr(dispatch, "select_compute_provider", lambda *a, **k: None)
        monkeypatch.setattr(
            "core.agents.sandbox.verified_command_runner",
            lambda root: ((lambda c, t: {"via": "sandbox"}, "sb")))
        runner, detail = dispatch.resolve_agent_command_runner(tmp_path, prefer="auto")
        assert runner is not None
        assert runner("x", 1) == {"via": "sandbox"}

    def test_unknown_preference_fails_closed(self, tmp_path):
        import core.runner.dispatch as dispatch
        runner, detail = dispatch.resolve_agent_command_runner(
            tmp_path, prefer="bogus")
        assert runner is None
        assert "unknown" in detail
