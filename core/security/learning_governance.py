"""KEEL-COMP-001 WS-E — governed agent learning pipeline.

Outcome-evaluated skill candidates flow through a governed lifecycle:

    proposed -> eval_gated -> promoted | rejected -> rolled_back

An agent (or any principal) may *propose* a skill extracted from
recorded outcomes — but promotion requires a human-gated caller holding
``APPROVE_TIER3`` at the API layer, so a self-improvement loop can never
weaken its own policies unilaterally. Every transition lands on the
shared hash-chained governance audit ledger, promoted artifacts are
versioned on disk, and rollback revokes the skill in the KStack
registry.
"""

from __future__ import annotations

import json
import secrets
import tempfile
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from core.security.tenant_governance import GovernanceError, TenantGovernanceEngine

LEARNING_STATUSES = ("proposed", "eval_gated", "promoted", "rejected", "rolled_back")
DEFAULT_MIN_EVAL_SCORE = 0.7
LEARNING_RECORD_VERSION = 1


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: Optional[datetime]) -> Optional[str]:
    return dt.isoformat() if dt else None


def _parse_iso(value: Any) -> Optional[datetime]:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value))
    except ValueError:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


@dataclass
class SkillCandidate:
    """A skill artifact extracted from outcome evidence, pending governance."""

    candidate_id: str
    name: str
    skill_markdown: str
    source_task_class: str
    source_provider: str
    eval_score: float
    eval_evidence: Dict[str, Any]
    proposed_by: str
    proposer_has_approval: bool = False
    status: str = "proposed"
    version: int = 1
    created_at: Optional[datetime] = None
    promoted_by: Optional[str] = None
    promoted_at: Optional[datetime] = None
    decided_by: Optional[str] = None
    decided_at: Optional[datetime] = None
    decision_reason: Optional[str] = None
    artifact_path: Optional[str] = None

    def to_dict(self, include_markdown: bool = False) -> Dict[str, Any]:
        out = {
            "candidate_id": self.candidate_id,
            "name": self.name,
            "source_task_class": self.source_task_class,
            "source_provider": self.source_provider,
            "eval_score": self.eval_score,
            "eval_evidence": dict(self.eval_evidence),
            "proposed_by": self.proposed_by,
            "proposer_has_approval": self.proposer_has_approval,
            "status": self.status,
            "version": self.version,
            "created_at": _iso(self.created_at),
            "promoted_by": self.promoted_by,
            "promoted_at": _iso(self.promoted_at),
            "decided_by": self.decided_by,
            "decided_at": _iso(self.decided_at),
            "decision_reason": self.decision_reason,
            "artifact_path": self.artifact_path,
        }
        if include_markdown:
            out["skill_markdown"] = self.skill_markdown
        return out

    @classmethod
    def from_dict(cls, raw: Dict[str, Any]) -> "SkillCandidate":
        return cls(
            candidate_id=str(raw["candidate_id"]),
            name=str(raw["name"]),
            skill_markdown=str(raw.get("skill_markdown") or ""),
            source_task_class=str(raw.get("source_task_class") or "general"),
            source_provider=str(raw.get("source_provider") or ""),
            eval_score=float(raw.get("eval_score") or 0.0),
            eval_evidence=dict(raw.get("eval_evidence") or {}),
            proposed_by=str(raw.get("proposed_by") or "unknown"),
            proposer_has_approval=bool(raw.get("proposer_has_approval")),
            status=str(raw.get("status") or "proposed"),
            version=int(raw.get("version") or 1),
            created_at=_parse_iso(raw.get("created_at")),
            promoted_by=raw.get("promoted_by"),
            promoted_at=_parse_iso(raw.get("promoted_at")),
            decided_by=raw.get("decided_by"),
            decided_at=_parse_iso(raw.get("decided_at")),
            decision_reason=raw.get("decision_reason"),
            artifact_path=raw.get("artifact_path"),
        )


class GovernedLearningPipeline:
    """Eval-gated, human-approved skill promotion with audit + rollback.

    ``skills_registry`` is optional: when bound (the shared
    ``kstack_registry``), promotion imports the artifact into the live
    skill catalog and rollback revokes it there. Without it the
    pipeline still governs and versions artifacts on disk.
    """

    def __init__(
        self,
        workspace_root: Any,
        engine: TenantGovernanceEngine,
        skills_registry: Any = None,
        min_eval_score: float = DEFAULT_MIN_EVAL_SCORE,
    ) -> None:
        self.root = Path(workspace_root)
        self.path = self.root / ".keelway" / "learning_candidates.json"
        self.artifact_dir = self.root / ".keelway" / "kstack" / "promoted"
        self._engine = engine
        self._skills = skills_registry
        self._min_eval_score = min_eval_score
        self._candidates: Dict[str, SkillCandidate] = {}
        self._load()

    def _load(self) -> None:
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
        except (FileNotFoundError, json.JSONDecodeError, OSError):
            return
        for raw in data.get("candidates") or []:
            try:
                c = SkillCandidate.from_dict(raw)
            except (KeyError, TypeError, ValueError):
                continue
            self._candidates[c.candidate_id] = c

    def _save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        payload = {
            "version": LEARNING_RECORD_VERSION,
            "candidates": [
                c.to_dict(include_markdown=True)
                for c in sorted(self._candidates.values(), key=lambda c: c.candidate_id)
            ],
        }
        with tempfile.NamedTemporaryFile(
            "w", dir=self.path.parent, delete=False, encoding="utf-8"
        ) as tmp:
            tmp.write(json.dumps(payload, indent=2))
            Path(tmp.name).replace(self.path)

    def _audit(self, action: str, detail: str) -> None:
        self._engine.audit_log.append("default", action, "allow", detail)

    def propose(
        self,
        name: str,
        skill_markdown: str,
        *,
        source_task_class: str = "general",
        source_provider: str = "",
        eval_score: float = 0.0,
        eval_evidence: Optional[Dict[str, Any]] = None,
        actor: str = "unknown",
        proposer_has_approval: bool = False,
    ) -> SkillCandidate:
        """Propose an extracted skill. Anyone may propose; an actor without
        approval authority may never be its own approver."""
        if not name.strip() or not skill_markdown.strip():
            raise GovernanceError("Skill name and markdown are required.", status_code=400)
        eval_score = max(0.0, min(1.0, float(eval_score)))
        cand = SkillCandidate(
            candidate_id=f"cand_{secrets.token_hex(8)}",
            name=name.strip(),
            skill_markdown=skill_markdown,
            source_task_class=source_task_class or "general",
            source_provider=source_provider,
            eval_score=eval_score,
            eval_evidence=dict(eval_evidence or {}),
            proposed_by=actor,
            proposer_has_approval=proposer_has_approval,
            status="eval_gated" if eval_score >= self._min_eval_score else "proposed",
            created_at=_utc_now(),
        )
        self._candidates[cand.candidate_id] = cand
        self._save()
        self._audit(
            "learning.propose",
            f"Skill candidate '{cand.name}' ({cand.candidate_id}) proposed by {actor}, "
            f"eval={cand.eval_score:.2f}, status={cand.status}.",
        )
        return cand

    def get(self, candidate_id: str) -> SkillCandidate:
        cand = self._candidates.get(candidate_id)
        if cand is None:
            raise GovernanceError(f"Candidate '{candidate_id}' not found.", status_code=404)
        return cand

    def list_candidates(self, status: Optional[str] = None) -> List[SkillCandidate]:
        cands = sorted(self._candidates.values(), key=lambda c: c.created_at or _utc_now())
        if status:
            cands = [c for c in cands if c.status == status]
        return cands

    def promote(self, candidate_id: str, approver: str) -> SkillCandidate:
        """Promote an eval-gated candidate: version artifact, import to registry.

        The caller's role is enforced at the API layer (APPROVE_TIER3);
        this method records *who* approved so promotion authority is
        always attributable — the proposing agent can never be the
        approver.
        """
        cand = self.get(candidate_id)
        if cand.status != "eval_gated":
            raise GovernanceError(
                f"Candidate '{candidate_id}' is '{cand.status}' — only eval-gated "
                f"candidates (eval_score >= {self._min_eval_score}) can promote.",
                status_code=409,
            )
        if approver == cand.proposed_by and not cand.proposer_has_approval:
            raise GovernanceError(
                "The proposing actor cannot approve its own candidate.",
                status_code=403,
            )
        self.artifact_dir.mkdir(parents=True, exist_ok=True)
        existing = [
            p for p in self.artifact_dir.glob(f"{cand.name.replace('/', '_')}.v*.md")
        ]
        cand.version = len(existing) + 1
        artifact = self.artifact_dir / f"{cand.name.replace('/', '_')}.v{cand.version}.md"
        artifact.write_text(cand.skill_markdown, encoding="utf-8")
        cand.artifact_path = str(artifact)
        if self._skills is not None:
            self._skills.import_skill(artifact, pin=True)
        cand.status = "promoted"
        cand.promoted_by = approver
        cand.promoted_at = _utc_now()
        self._save()
        self._audit(
            "learning.promote",
            f"Skill '{cand.name}' v{cand.version} promoted by {approver} "
            f"(proposed by {cand.proposed_by}, eval={cand.eval_score:.2f}).",
        )
        return cand

    def reject(self, candidate_id: str, approver: str, reason: str = "") -> SkillCandidate:
        cand = self.get(candidate_id)
        if cand.status not in ("proposed", "eval_gated"):
            raise GovernanceError(
                f"Candidate '{candidate_id}' is '{cand.status}' — only pending candidates can be rejected.",
                status_code=409,
            )
        cand.status = "rejected"
        cand.decided_by = approver
        cand.decided_at = _utc_now()
        cand.decision_reason = reason or None
        self._save()
        self._audit(
            "learning.reject",
            f"Skill candidate '{cand.name}' rejected by {approver}: {reason or 'no reason given'}.",
        )
        return cand

    def rollback(self, candidate_id: str, approver: str, reason: str = "") -> SkillCandidate:
        """Roll back a promoted skill — revokes it in the live registry."""
        cand = self.get(candidate_id)
        if cand.status != "promoted":
            raise GovernanceError(
                f"Candidate '{candidate_id}' is '{cand.status}' — only promoted candidates can roll back.",
                status_code=409,
            )
        if self._skills is not None:
            self._skills.revoke_skill(cand.name, reason=reason or "learning rollback")
        cand.status = "rolled_back"
        cand.decided_by = approver
        cand.decided_at = _utc_now()
        cand.decision_reason = reason or None
        self._save()
        self._audit(
            "learning.rollback",
            f"Skill '{cand.name}' v{cand.version} rolled back by {approver}: "
            f"{reason or 'no reason given'}.",
        )
        return cand
