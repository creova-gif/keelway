"""Regression guard: runtime data files must ship inside the wheel.

KEEL-REL-072 — a wheel install (what scripts/install.sh and the PyPI
release produce) previously dropped core/kstack/manifest.json,
core/kstack/skills/**, and core/agents/builtin/*.agent.json because
[tool.setuptools.package-data] only covered studio/ and dev_app_dist/.
`keelway doctor` then reported DEGRADED (KStack Skills Catalog FAIL)
on every real install while editable installs stayed green.
"""
import json
import tomllib
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent


def _package_data() -> dict[str, list[str]]:
    pyproject = tomllib.loads((REPO_ROOT / "pyproject.toml").read_text(encoding="utf-8"))
    return pyproject["tool"]["setuptools"]["package-data"]


def test_kstack_manifest_is_packaged() -> None:
    data = _package_data()
    assert (REPO_ROOT / "core" / "kstack" / "manifest.json").exists()
    assert "kstack/manifest.json" in data["core"]


def test_kstack_skills_tree_is_packaged() -> None:
    data = _package_data()
    skills_dir = REPO_ROOT / "core" / "kstack" / "skills"
    skill_files = sorted(skills_dir.glob("*/SKILL.md"))
    assert skill_files, "expected builtin kstack skills"
    assert "kstack/skills/**/*" in data["core"]


def test_builtin_agent_specs_are_packaged() -> None:
    data = _package_data()
    agent_files = sorted((REPO_ROOT / "core" / "agents" / "builtin").glob("*.agent.json"))
    assert agent_files, "expected builtin agent specs"
    assert "agents/builtin/*.agent.json" in data["core"]


def test_manifest_in_covers_package_data() -> None:
    """sdist rebuilds must see the same data files the wheel ships."""
    manifest = (REPO_ROOT / "MANIFEST.in").read_text(encoding="utf-8")
    for needle in ("core/kstack", "core/agents/builtin", "core/studio", "core/dev_app_dist"):
        assert needle in manifest, f"MANIFEST.in missing graft for {needle}"


def test_kstack_manifest_digest_entries_resolve() -> None:
    """Every manifest entry must point at a shipped SKILL.md on disk."""
    manifest = json.loads((REPO_ROOT / "core" / "kstack" / "manifest.json").read_text(encoding="utf-8"))
    skills_dir = REPO_ROOT / "core" / "kstack" / "skills"
    entries = manifest.get("skills", [])
    assert entries
    for entry in entries:
        name = entry["name"]
        short = name.split("/", 1)[-1]
        assert (skills_dir / short / "SKILL.md").exists(), f"manifest entry {name} has no SKILL.md"
