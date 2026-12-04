"""Tests for KEEL-COMP-001 WS-C usage metering."""

import json
import subprocess

import pytest
from fastapi.testclient import TestClient

from core.agents.sandbox import SandboxResult
from core.main import app
from core.platform import usage_meter
from core.platform.compute_spec import build_compute_spec


@pytest.fixture
def usage_log(tmp_path, monkeypatch):
    log = tmp_path / "exec-usage.jsonl"
    monkeypatch.setattr(usage_meter, "USAGE_DIR", tmp_path)
    monkeypatch.setattr(usage_meter, "USAGE_LOG", log)
    return log


def test_usage_begin_end_delta():
    begin = usage_meter.usage_begin()
    # burn a little CPU so deltas are non-negative and wall time positive
    sum(i * i for i in range(20000))
    usage = usage_meter.usage_end(begin)
    assert usage["meter"] == "rusage_children"
    for key in ("wall_ms", "cpu_user_ms", "cpu_sys_ms", "cpu_ms",
                "peak_child_rss_bytes"):
        assert key in usage
        assert usage[key] >= 0
    assert usage["cpu_ms"] == pytest.approx(
        usage["cpu_user_ms"] + usage["cpu_sys_ms"])
    assert usage["wall_ms"] > 0


def test_record_and_summary(usage_log):
    usage_meter.record_exec_usage("seatbelt_sandbox", "seatbelt",
                                  {"wall_ms": 10.0, "cpu_ms": 4.0,
                                   "meter": "rusage_children"})
    usage_meter.record_exec_usage("docker_runner", "env_abc",
                                  {"cpu_percent": 12.5,
                                   "memory_used_bytes": 1024,
                                   "meter": "docker_stats"})
    usage_meter.record_exec_usage("docker_runner", "env_abc", None)  # no-op
    summary = usage_meter.usage_summary()
    assert summary["schema"] == "keelway.compute-usage/v1"
    assert summary["total_samples"] == 2
    seat = summary["providers"]["seatbelt_sandbox"]
    assert seat["execs"] == 1 and seat["cpu_ms"] == 4.0
    dock = summary["providers"]["docker_runner"]
    assert dock["execs"] == 1 and dock["meters"] == ["docker_stats"]
    # malformed lines are skipped, not fatal
    usage_log.open("a").write("not-json\n")
    assert usage_meter.usage_summary()["total_samples"] == 2


def test_parse_mem_bytes():
    assert usage_meter._parse_mem_bytes("512B") == 512
    assert usage_meter._parse_mem_bytes("1.5GiB") == int(1.5 * 1024**3)
    assert usage_meter._parse_mem_bytes("256MiB") == 256 * 1024**2
    assert usage_meter._parse_mem_bytes("2GB") == 2 * 1000**3
    assert usage_meter._parse_mem_bytes("garbage") is None


def test_docker_env_stats_parses(monkeypatch):
    class FakeProc:
        returncode = 0
        stdout = "12.50%|34.5MiB / 2GiB\n"
        stderr = ""
    monkeypatch.setattr(usage_meter.subprocess, "run",
                        lambda *a, **k: FakeProc())
    stats = usage_meter.docker_env_stats("kw-env-x")
    assert stats["meter"] == "docker_stats"
    assert stats["cpu_percent"] == pytest.approx(12.5)
    assert stats["memory_used_bytes"] == int(34.5 * 1024**2)
    assert stats["memory_limit_bytes"] == 2 * 1024**3


def test_docker_env_stats_fail_closed(monkeypatch):
    class FakeProc:
        returncode = 1
        stdout = ""
        stderr = "No such container"
    monkeypatch.setattr(usage_meter.subprocess, "run",
                        lambda *a, **k: FakeProc())
    assert usage_meter.docker_env_stats("missing") is None

    def boom(*a, **k):
        raise subprocess.TimeoutExpired(cmd="docker", timeout=10)
    monkeypatch.setattr(usage_meter.subprocess, "run", boom)
    assert usage_meter.docker_env_stats("x") is None


def test_sandbox_result_carries_usage():
    res = SandboxResult(0, "ok", "", False, 12.0, "seatbelt",
                        usage={"wall_ms": 12.0, "meter": "rusage_children"})
    out = res.to_tool_result("echo hi")
    assert out["usage"]["meter"] == "rusage_children"
    plain = SandboxResult(0, "ok", "", False, 1.0, "seatbelt")
    assert "usage" not in plain.to_tool_result("echo hi")


def test_spec_marks_metering_partial():
    spec = build_compute_spec(probe=False)
    for prov in spec["providers"]:
        if prov["status"] == "implemented":
            assert prov["dimensions"]["usage_metering"]["status"] == "partial", prov["provider_id"]


def test_usage_endpoint(usage_log):
    usage_meter.record_exec_usage("local_process", "claude_code",
                                  {"wall_ms": 5.0, "cpu_ms": 2.0,
                                   "meter": "rusage_children"})
    with TestClient(app) as client:
        resp = client.get("/v1/platform/compute/usage")
        assert resp.status_code == 200
        body = resp.json()
        assert body["schema"] == "keelway.compute-usage/v1"
        assert body["providers"]["local_process"]["execs"] == 1
