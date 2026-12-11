"""KEEL-COMP-001 WS-K — universal agent builder compile stage.

One compile entrypoint for all three authoring modes, every mode converging
on the same executable platform definition: a validated
``keelway.agent/v1`` manifest.

    no_code    — pick a BUILTIN_TEMPLATES template + parameter overrides
                 → AgentBuilder.create_from_template → AgentSpec → manifest
    low_code   — author a structured ``keelway.spec/v1`` AgentSpec
                 → AgentSpec.from_json → manifest
    developer  — hand-write a ``keelway.agent/v1`` manifest directly
                 → am.validate → manifest (no spec round-trip)

The compiler is a dry-run: it validates and returns the compiled manifest
plus the full error/warning report without scaffolding files, registering
the agent, or running the test harness — those remain
``AgentBuilder.build_and_register``'s job.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from core.agents import manifest as am
from core.agents.builder import AgentBuilder
from core.agents.spec import AgentSpec

BUILDER_MODES = ("no_code", "low_code", "developer")


class CompileError(ValueError):
    """Raised when the payload cannot even reach manifest validation."""


@dataclass
class CompileResult:
    """Outcome of one compile call."""

    mode: str
    manifest: Dict[str, Any]
    spec: Optional[Dict[str, Any]] = None
    errors: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.errors

    def to_dict(self) -> Dict[str, Any]:
        return {
            "mode": self.mode,
            "ok": self.ok,
            "schema": self.manifest.get("schema"),
            "name": self.manifest.get("name"),
            "version": self.manifest.get("version"),
            "manifest": self.manifest,
            "spec": self.spec,
            "errors": list(self.errors),
            "warnings": list(self.warnings),
        }


def _compile_from_spec(spec: AgentSpec, mode: str) -> CompileResult:
    """Compile an AgentSpec to the manifest and surface validation honestly."""
    report = spec.validate_manifest()
    if report.ok and report.manifest is not None:
        manifest_dict = report.manifest.model_dump(mode="json", by_alias=True, exclude_none=True)
    else:
        manifest_dict = spec.to_manifest_dict()
    return CompileResult(
        mode=mode,
        manifest=manifest_dict,
        spec=spec.model_dump(mode="json", by_alias=True),
        errors=list(report.errors),
        warnings=list(report.warnings),
    )


def compile_agent_definition(
    mode: str,
    payload: Dict[str, Any],
    *,
    author: str,
) -> CompileResult:
    """Compile one authoring-mode payload into a validated agent manifest.

    Never raises on invalid content: payload-shape problems raise
    ``CompileError`` (caller maps to 400); manifest problems come back in
    ``CompileResult.errors`` with ``ok=False``.
    """
    if mode not in BUILDER_MODES:
        raise CompileError(f"Unknown builder mode '{mode}'. Expected one of {list(BUILDER_MODES)}.")
    if not isinstance(payload, dict):
        raise CompileError("payload must be a JSON object.")

    if mode == "no_code":
        template_id = payload.get("template_id")
        name = payload.get("name")
        if not template_id or not name:
            raise CompileError("no_code mode requires 'template_id' and 'name'.")
        try:
            spec = AgentBuilder.create_from_template(
                template_id=str(template_id),
                name=str(name),
                author=author,
                overrides=payload.get("overrides"),
            )
        except Exception as exc:
            raise CompileError(str(exc)) from exc
        return _compile_from_spec(spec, mode)

    if mode == "low_code":
        raw_spec = payload.get("spec")
        if raw_spec is None:
            raise CompileError("low_code mode requires a 'spec' object.")
        try:
            spec = AgentSpec.from_json(raw_spec)
        except Exception as exc:
            raise CompileError(f"Invalid agent spec: {exc}") from exc
        return _compile_from_spec(spec, mode)

    # developer mode — validate a hand-written keelway.agent/v1 manifest.
    raw_manifest = payload.get("manifest")
    if raw_manifest is None:
        raise CompileError("developer mode requires a 'manifest' object.")
    report = am.validate(raw_manifest)
    manifest_dict = (
        report.manifest.model_dump(mode="json", by_alias=True, exclude_none=True)
        if report.manifest is not None
        else dict(raw_manifest) if isinstance(raw_manifest, dict) else {}
    )
    return CompileResult(
        mode=mode,
        manifest=manifest_dict,
        errors=list(report.errors),
        warnings=list(report.warnings),
    )
