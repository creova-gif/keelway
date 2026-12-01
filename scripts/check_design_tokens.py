#!/usr/bin/env python3
"""Design-token registry parity gate (KEELWAY DESIGN_PROGRAM Phase 5).

Verifies docs/design/tokens.json (the ratified token registry) against the
canonical stylesheet dev-app/src/styles/tokens.css:

1. Every ``--custom-property`` referenced by a registry entry's ``devApp``
   field must be declared in tokens.css.
2. For entries in a clean ``match``/``synced`` state whose ``devApp`` field is
   a single ``--name value`` pair, the declared value must equal the entry's
   ``canonical`` value (normalized). Recorded exceptions
   (``exception-recorded``, ``value-match-name-debt``, ``code-missing``,
   ``resolved*``) are existence-checked only — they are deliberate registry
   decisions, not drift.

Usage: python3 scripts/check_design_tokens.py
Exit 0 = parity holds; exit 1 = drift detected (prints violations).
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
REGISTRY = REPO_ROOT / "docs/design/tokens.json"
STYLESHEET = REPO_ROOT / "dev-app/src/styles/tokens.css"

CSS_VAR_DECL = re.compile(r"--([A-Za-z0-9_-]+)\s*:\s*([^;]+);")
CSS_VAR_REF = re.compile(r"--[A-Za-z0-9_-]+")
CSS_VAR_ALIAS = re.compile(r"^var\(--([A-Za-z0-9_-]+)\)$")
SINGLE_PAIR = re.compile(r"^(--[A-Za-z0-9_-]+)\s+(.+?)\s*$")
VALUE_CHECKED_STATUSES = {"match", "synced"}


def normalize(value: str) -> str:
    """Case/space-insensitive value comparison."""
    return re.sub(r"\s+", "", value).lower()


def load_css_vars(path: Path) -> dict[str, list[str]]:
    """Map custom-property name -> all declared values (dark + light themes)."""
    text = path.read_text(encoding="utf-8")
    # Strip comments so prose '--foo' mentions are not parsed as declarations.
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.DOTALL)
    vars_: dict[str, list[str]] = {}
    for name, raw_value in CSS_VAR_DECL.findall(text):
        value = raw_value.strip()
        vars_.setdefault(name, []).append(value)
    return vars_


def resolve_aliases(
    name: str, css_vars: dict[str, list[str]], seen: frozenset[str] = frozenset()
) -> list[str]:
    """Resolve ``var(--other)`` alias chains to concrete values (cycle-safe)."""
    resolved: list[str] = []
    for value in css_vars.get(name, []):
        alias = CSS_VAR_ALIAS.match(value.strip())
        if alias and alias.group(1) not in seen:
            resolved.extend(
                resolve_aliases(alias.group(1), css_vars, seen | {name})
            )
        else:
            resolved.append(value)
    return resolved


def iter_registry_entries(registry: dict):
    for section, content in registry.items():
        if not isinstance(content, dict):
            continue
        for token_name, entry in content.items():
            if isinstance(entry, dict) and "devApp" in entry:
                yield f"{section}.{token_name}", entry


def main() -> int:
    registry = json.loads(REGISTRY.read_text(encoding="utf-8"))
    css_vars = load_css_vars(STYLESHEET)

    violations: list[str] = []
    checked_values = 0
    checked_existence = 0
    skipped_prose = 0

    for token_id, entry in iter_registry_entries(registry):
        dev_app = entry.get("devApp")
        if not isinstance(dev_app, str):
            skipped_prose += 1
            continue

        status = entry.get("status", "")
        canonical = entry.get("canonical")

        single = SINGLE_PAIR.match(dev_app.strip())
        referenced = CSS_VAR_REF.findall(dev_app)

        if not referenced:
            skipped_prose += 1
            continue

        # 1. Existence: every --var named in the devApp field must be declared.
        for ref in referenced:
            name = ref.lstrip("-")
            checked_existence += 1
            if name not in css_vars:
                violations.append(
                    f"{token_id}: '{dev_app}' references --{name} which is not "
                    f"declared in {STYLESHEET.relative_to(REPO_ROOT)}"
                )

        # 2. Value parity: only clean single-pair entries in match/synced
        #    states with a canonical value get an equality assertion.
        if (
            single
            and status in VALUE_CHECKED_STATUSES
            and isinstance(canonical, str)
            and canonical.strip()
        ):
            var_name = single.group(1).lstrip("-")
            declared = resolve_aliases(var_name, css_vars)
            canon = normalize(canonical)
            if declared and not any(normalize(v) == canon for v in declared):
                violations.append(
                    f"{token_id}: canonical {canonical!r} != tokens.css "
                    f"--{var_name}: {' | '.join(declared)}"
                )
            checked_values += 1

    print(
        f"design-token registry parity: {checked_existence} var references, "
        f"{checked_values} canonical value checks, {skipped_prose} prose entries skipped"
    )
    if violations:
        print("DRIFT DETECTED:")
        for v in violations:
            print(f"  - {v}")
        return 1
    print("parity holds — tokens.json and tokens.css are consistent")
    return 0


if __name__ == "__main__":
    sys.exit(main())
