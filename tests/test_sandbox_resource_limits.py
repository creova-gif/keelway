"""
Unit tests for KEEL-MOAT-001 M1b resource governance:
POSIX rlimits in core/agents/sandbox.py and docker cgroup flags in
core/runner/environments.py.
"""

import os
import sys
import tempfile
import unittest
from pathlib import Path

from core.agents.sandbox import Sandbox
from core.runner.environments import _resource_args


class TestSandboxResourceLimits(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.ws = Path(self._tmp.name)
        self._env_backup = {
            k: os.environ.get(k)
            for k in (
                "KEELWAY_SANDBOX_MAX_MEMORY_MB",
                "KEELWAY_SANDBOX_MAX_CPU_SECONDS",
                "KEELWAY_SANDBOX_MAX_FILESIZE_MB",
                "KEELWAY_SANDBOX_MAX_PROCESSES",
            )
        }
        for k in self._env_backup:
            os.environ.pop(k, None)

    def tearDown(self):
        for k, v in self._env_backup.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        self._tmp.cleanup()

    def test_defaults_request_memory_only(self):
        sb = Sandbox(self.ws)
        report = sb.resource_limits_report()
        self.assertEqual(report["max_memory_mb"], 2048)
        self.assertIsNone(report["max_cpu_seconds"])
        self.assertIsNone(report["max_file_size_mb"])
        self.assertIsNone(report["max_processes"])
        # macOS cannot enforce RLIMIT_AS — the report must say so honestly.
        if sys.platform == "darwin":
            self.assertFalse(report["memory_limit_enforced"])
            self.assertIsNotNone(report["memory_limit_note"])
        else:
            self.assertTrue(report["memory_limit_enforced"])

    def test_constructor_args_override_defaults(self):
        sb = Sandbox(self.ws, max_memory_mb=0, max_cpu_seconds=30, max_file_size_mb=10, max_processes=64)
        report = sb.resource_limits_report()
        self.assertIsNone(report["max_memory_mb"])
        self.assertEqual(report["max_cpu_seconds"], 30)
        self.assertEqual(report["max_file_size_mb"], 10)
        self.assertEqual(report["max_processes"], 64)

    def test_env_vars_configure_limits(self):
        os.environ["KEELWAY_SANDBOX_MAX_MEMORY_MB"] = "512"
        os.environ["KEELWAY_SANDBOX_MAX_CPU_SECONDS"] = "5"
        sb = Sandbox(self.ws)
        report = sb.resource_limits_report()
        self.assertEqual(report["max_memory_mb"], 512)
        self.assertEqual(report["max_cpu_seconds"], 5)

    def test_cpu_limit_kills_runaway_process_faster_than_wall_timeout(self):
        sb = Sandbox(self.ws, max_memory_mb=0, max_cpu_seconds=1)
        res = sb.run(f"{sys.executable} -c \"while True: pass\"", timeout=30)
        # RLIMIT_CPU delivers SIGXCPU ~1s in — must not wait for the 30s wall timeout.
        self.assertNotEqual(res.exit_code, 0)
        self.assertFalse(res.timed_out)
        self.assertLess(res.duration_ms, 20_000)

    def test_file_size_limit_blocks_oversized_writes(self):
        sb = Sandbox(self.ws, max_memory_mb=0, max_file_size_mb=1)
        res = sb.run(
            f"{sys.executable} -c \"open('big.bin','wb').write(b'x'*2*1024*1024)\"",
            timeout=15,
        )
        self.assertNotEqual(res.exit_code, 0)


class TestRunnerEnvResourceArgs(unittest.TestCase):
    def setUp(self):
        self._backup = {
            k: os.environ.get(k)
            for k in ("KEELWAY_RUNNER_ENV_MEMORY_MB", "KEELWAY_RUNNER_ENV_CPUS", "KEELWAY_RUNNER_ENV_PIDS_LIMIT")
        }
        for k in self._backup:
            os.environ.pop(k, None)

    def tearDown(self):
        for k, v in self._backup.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

    def test_defaults_memory_only(self):
        args = _resource_args(None, None, None)
        self.assertEqual(args, ["--memory", "2048m"])

    def test_explicit_args_win(self):
        args = _resource_args(4096, 2.0, 128)
        self.assertEqual(args, ["--memory", "4096m", "--cpus", "2.0", "--pids-limit", "128"])

    def test_env_vars_apply_when_args_none(self):
        os.environ["KEELWAY_RUNNER_ENV_MEMORY_MB"] = "1024"
        os.environ["KEELWAY_RUNNER_ENV_CPUS"] = "1.5"
        os.environ["KEELWAY_RUNNER_ENV_PIDS_LIMIT"] = "64"
        args = _resource_args(None, None, None)
        self.assertEqual(args, ["--memory", "1024m", "--cpus", "1.5", "--pids-limit", "64"])

    def test_zero_disables(self):
        args = _resource_args(0, 0, 0)
        self.assertEqual(args, [])


if __name__ == "__main__":
    unittest.main()
