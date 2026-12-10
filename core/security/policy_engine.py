"""KEEL-COMP-001 WS-M — unified policy engine.

One evaluation entrypoint composing the four previously parallel
enforcement systems into a single auditable decision:

1. Action registry (fail-closed: unknown actions deny)
2. RBAC — ``AccessControlManager.can_perform`` (role -> permission)
3. Scoped API keys — required action scope must be granted
4. Standing approvals — ``ApprovalRuleStore`` remembered P-10 grants
   for scopable tool invocations
5. Governed pre-flight — ``TenantGovernanceEngine.evaluate_request``
   (residency, rate limits, spend caps, emergency stop) for
   execution-class actions

Every evaluation appends to the hash-chained
``HashChainedGovernanceAuditLog`` shared with the governance engine, so
allow, deny, and pending-approval decisions land on the same
tamper-evident ledger. Reachable by every surface through
``POST /v1/governance/authorize`` (API/SDK/mobile/desktop webview) and
importable in-process (CLI).

Distinct from the legacy ``keelway.policy.engine.PolicyEngine``, which
decides per-tool authorization requests (deny-by-default rules +
signed decisions). This engine answers the governance question —
"may this principal perform this governed action" — by composing the
enterprise stores; the legacy engine stays the per-call tool gate.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field

from core.security.approval_rules import SCOPABLE_TOOLS, ApprovalRuleStore
from core.security.auth import Principal
from core.security.rbac import Permission
from core.security.tenant_governance import (
    AuditOutcome,
    GovernanceAuditEntry,
    TenantGovernanceEngine,
)

POLICY_ENGINE_SCHEMA = "keelway.policy-decision/v1"


@dataclass(frozen=True)
class PolicyCheck:
    """Outcome of one evaluation layer, recorded in evaluation order."""

    layer: str  # registry | rbac | key_scope | standing_approval | preflight
    outcome: str  # pass | deny | pending_approval | skipped
    detail: str


class UnifiedPolicyDecision(BaseModel):
    """Single composed authorization decision (``keelway.policy-decision/v1``)."""

    model_config = ConfigDict(populate_by_name=True)

    schema_id: str = Field(default=POLICY_ENGINE_SCHEMA, alias="schema")
    action: str
    actor: str
    allowed: bool
    requires_approval: bool = False
    approval_rule_id: Optional[str] = None
    checks: List[Dict[str, str]] = Field(default_factory=list)
    reason: str = ""
    status_code: int = 403
    tenant_id: Optional[str] = None
    audit_event_id: Optional[str] = None


# action -> permission required (+ flags). Fail-closed: anything not
# listed here cannot be authorized through the engine.
_ACTION_REGISTRY: Dict[str, Dict[str, Any]] = {
    "agent.execute": {"permission": Permission.EXECUTE_AGENT, "preflight": True},
    "agent.step.approve": {"permission": Permission.APPROVE_AGENT_STEPS},
    "tier3.approve": {"permission": Permission.APPROVE_TIER3},
    "memory.manage": {"permission": Permission.MANAGE_MEMORIES},
    "dataset.export": {"permission": Permission.EXPORT_DATASETS},
    "key.manage": {"permission": Permission.MANAGE_KEYS},
    "audit.view": {"permission": Permission.VIEW_AUDIT_LOGS},
    "tool.invoke": {"permission": Permission.EXECUTE_AGENT, "tool_scoped": True},
}


def registered_actions() -> List[str]:
    """The actions the unified engine knows how to evaluate."""
    return sorted(_ACTION_REGISTRY)


class UnifiedPolicyEngine:
    """Composes RBAC + scoped keys + standing approvals + governed
    pre-flight into one decision. Does not replace the underlying
    stores — it is the shared evaluation entrypoint over them."""

    def __init__(
        self,
        governance: TenantGovernanceEngine,
        approval_rules: Optional[ApprovalRuleStore] = None,
    ) -> None:
        self._governance = governance
        self._rules = approval_rules

    def authorize(
        self,
        principal: Principal,
        action: str,
        *,
        tenant_id: Optional[str] = None,
        key_scopes: Optional[List[str]] = None,
        tool_name: Optional[str] = None,
        tool_arguments: Optional[Dict[str, Any]] = None,
        model: Optional[str] = None,
        provider: Optional[str] = None,
        category: Optional[str] = None,
        estimated_cost_usd: float = 0.0,
        prompt_version: Optional[str] = None,
    ) -> UnifiedPolicyDecision:
        """Evaluate ``action`` for ``principal`` through every layer.

        Layer outcomes are recorded in order; the first deny short-
        circuits later layers (they are recorded ``skipped``). A
        scopable tool action with no standing approval resolves
        ``allowed=False, requires_approval=True`` — the P-10 gate is a
        pending state, not a permission grant.
        """
        checks: List[PolicyCheck] = []
        reason = ""
        status_code = 403
        allowed = False
        requires_approval = False
        approval_rule_id: Optional[str] = None

        entry = _ACTION_REGISTRY.get(action)
        if entry is None:
            checks.append(
                PolicyCheck("registry", "deny", f"unregistered action '{action}' (fail-closed)")
            )
            reason = f"Action '{action}' is not a registered governed action."
            return self._finish(
                principal, action, checks, reason, status_code, tenant_id, model, provider,
            )
        checks.append(PolicyCheck("registry", "pass", "registered governed action"))

        # 2. RBAC
        perm: Permission = entry["permission"]
        if principal.can(perm):
            checks.append(PolicyCheck("rbac", "pass", f"role '{principal.role.value}' holds {perm.value}"))
        else:
            reason = f"Role '{principal.role.value}' lacks permission '{perm.value}'."
            checks.append(PolicyCheck("rbac", "deny", reason))
            return self._finish(
                principal, action, checks, reason, status_code, tenant_id, model, provider,
            )

        # 3. Scoped-key scope gate (only when the principal authenticated
        # via scoped key — callers pass the key's granted scopes).
        if key_scopes is not None:
            granted = "*" in key_scopes or action in key_scopes
            if granted:
                checks.append(PolicyCheck("key_scope", "pass", f"scope '{action}' granted"))
            else:
                reason = f"Scoped key does not grant '{action}'."
                checks.append(PolicyCheck("key_scope", "deny", reason))
                return self._finish(
                    principal, action, checks, reason, status_code, tenant_id, model, provider,
                )
        else:
            checks.append(PolicyCheck("key_scope", "skipped", "not a scoped-key principal"))

        # 4. Standing approval (tool-scoped actions only)
        if entry.get("tool_scoped"):
            name = tool_name or ""
            args = tool_arguments or {}
            if self._rules is None:
                checks.append(PolicyCheck("standing_approval", "skipped", "no approval-rule store bound"))
            else:
                rule = self._rules.match(
                    name, args, model_id=model, prompt_version=prompt_version
                )
                if rule is not None:
                    approval_rule_id = rule.id
                    checks.append(
                        PolicyCheck("standing_approval", "pass", f"covered by rule {rule.id}")
                    )
                elif name in SCOPABLE_TOOLS:
                    requires_approval = True
                    checks.append(
                        PolicyCheck(
                            "standing_approval",
                            "pending_approval",
                            f"'{name}' is P-10 scopable with no standing grant",
                        )
                    )
                else:
                    checks.append(
                        PolicyCheck(
                            "standing_approval",
                            "skipped",
                            f"'{name}' is not a scopable tool",
                        )
                    )
        else:
            checks.append(PolicyCheck("standing_approval", "skipped", "action is not tool-scoped"))

        # 5. Governed pre-flight for execution-class actions
        if entry.get("preflight"):
            decision = self._governance.evaluate_request(
                tenant_id or "default",
                model or "",
                provider or "",
                category or "",
                estimated_cost_usd=estimated_cost_usd,
            )
            if not decision.allowed:
                checks.append(PolicyCheck("preflight", "deny", decision.reason))
                reason = f"Governed pre-flight denied: {decision.reason}"
                status_code = decision.status_code
                return self._finish(
                    principal, action, checks, reason, status_code, tenant_id, model, provider,
                )
            checks.append(
                PolicyCheck("preflight", "pass", f"governance action={decision.action}: {decision.reason}")
            )
        else:
            checks.append(PolicyCheck("preflight", "skipped", "action carries no governed pre-flight"))

        if requires_approval:
            reason = f"'{action}' requires a P-10 human approval; no standing grant covers it."
            status_code = 403
        else:
            allowed = True
            reason = f"'{action}' authorized for role '{principal.role.value}'."
            status_code = 200
        return self._finish(
            principal, action, checks, reason, status_code, tenant_id, model, provider,
            allowed=allowed, requires_approval=requires_approval,
            approval_rule_id=approval_rule_id,
        )

    # -- internals -------------------------------------------------------

    def _decision(
        self,
        principal: Principal,
        action: str,
        checks: List[PolicyCheck],
        allowed: bool,
        requires_approval: bool,
        approval_rule_id: Optional[str],
        reason: str,
        status_code: int,
        tenant_id: Optional[str],
        audit_event_id: Optional[str] = None,
    ) -> UnifiedPolicyDecision:
        return UnifiedPolicyDecision(
            action=action,
            actor=principal.actor,
            allowed=allowed,
            requires_approval=requires_approval,
            approval_rule_id=approval_rule_id,
            checks=[{"layer": c.layer, "outcome": c.outcome, "detail": c.detail} for c in checks],
            reason=reason,
            status_code=status_code,
            tenant_id=tenant_id,
            audit_event_id=audit_event_id,
        )

    def _finish(
        self,
        principal: Principal,
        action: str,
        checks: List[PolicyCheck],
        reason: str,
        status_code: int,
        tenant_id: Optional[str],
        model: Optional[str],
        provider: Optional[str],
        *,
        allowed: bool = False,
        requires_approval: bool = False,
        approval_rule_id: Optional[str] = None,
    ) -> UnifiedPolicyDecision:
        entry = self._audit(
            tenant_id,
            action,
            "allow" if allowed else "deny",
            reason,
            model,
            provider,
        )
        return self._decision(
            principal, action, checks, allowed, requires_approval,
            approval_rule_id, reason, status_code, tenant_id,
            audit_event_id=entry.event_id,
        )

    def _audit(
        self,
        tenant_id: Optional[str],
        action: str,
        outcome: AuditOutcome,
        reason: str,
        model: Optional[str],
        provider: Optional[str],
    ) -> GovernanceAuditEntry:
        return self._governance.audit_log.append(
            tenant_id or "default",
            f"policy.authorize.{action}",
            outcome,
            reason,
            model_id=model or None,
            provider=(provider or "").strip().lower() or None,
        )
