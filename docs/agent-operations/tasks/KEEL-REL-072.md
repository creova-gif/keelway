# KEEL-REL-072 — Wheel package-data completeness (KStack catalog + builtin agent specs)

**Status**: READY_FOR_REVIEW
**Agent**: Devin
**Date**: 2026-12-01

## Objective
Master-directive commercial-readiness workstream: verify installation and
first-run setup end-to-end. A clean wheel install (the artifact
`scripts/install.sh` and the PyPI release produce) must reach
`keelway doctor` = HEALTHY.

## Defect found
`[tool.setuptools.package-data]` in `pyproject.toml` shipped only
`core/studio/*` and `core/dev_app_dist/*`. Wheel installs therefore dropped:

- `core/kstack/manifest.json` — `keelway doctor` section "KStack Skills
  Catalog" reported `manifest_found: false`, `skills_verified: 0/14`,
  `overall_status: DEGRADED` on every real install.
- `core/kstack/skills/**/SKILL.md` — the 14+ builtin skill definitions
  (`BUILTIN_SKILLS_DIR` glob in `core/kstack/registry.py`).
- `core/agents/builtin/*.agent.json` — 12 builtin agent specs loaded via
  glob in `core/agents/builtin/__init__.py`.

Editable installs (`verify_install.sh`, `pip install -e`) masked the defect
because they resolve files straight from the repo tree.

## Fix
- `pyproject.toml`: package-data gains `kstack/manifest.json`,
  `kstack/skills/**/*`, `agents/builtin/*.agent.json`.
- `MANIFEST.in` (new): grafts for `core/kstack`, `core/agents/builtin`,
  `core/studio`, `core/dev_app_dist` so sdists rebuild complete wheels.
- `tests/test_package_data.py` (new, 5 tests): asserts the package-data
  entries exist, the referenced files exist, MANIFEST.in covers the same
  trees, and every manifest entry resolves to a shipped SKILL.md.

## Evidence
- Before: wheel install → `keelway doctor --json` → `DEGRADED`,
  KStack Skills Catalog `NOT_FOUND`.
- After: `pip wheel` → unzip check confirms manifest/skills/agent specs
  present (397 files) → fresh venv wheel install → `doctor` = **HEALTHY**,
  `keelway skill list` shows kstack skills, `harness agents detect` = 6.
- `pytest tests/test_package_data.py` — 5/5 pass.

## Notes / non-defects verified
- `keelway init` sandbox self-test "secret contents leaked" was an artifact
  of running under a redirected `HOME` outside `/Users` (the seatbelt
  profile denies reads under `/Users`, `/Volumes`, `/private/var/root`;
  probe tempdir landed outside the denied roots). With a real `HOME`,
  `confinement_verified: true`, `isolation_mode: ENFORCED`.
- `research/datasets/seed/*` and `evaluations/results` are runtime output
  paths, not shipped data — correctly absent from the wheel.
