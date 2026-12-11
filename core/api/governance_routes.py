"""
FastAPI Control-Plane Routes for Enterprise Tenant Governance (Layer 6).

Exposes multi-tenant policy CRUD, one-time scoped API key lifecycle (`kw_live_...`),
pre-flight governance evaluation (residency, rate limits, spend caps, OpenCore fallback),
spend metering, persistence telemetry, and SHA-256 hash-chained audit verification under `/v1/governance`.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError

from core.security.approval_rules import ApprovalRuleStore
from core.security.auth import Permission, Principal, current_principal, require
from core.security.device_registry import DeviceRegistry
from core.security.learning_governance import GovernedLearningPipeline
from core.storage.workspace_fs import WorkspaceFilesystem
from core.security.policy_engine import (
    UnifiedPolicyDecision,
    UnifiedPolicyEngine,
    registered_actions,
)
from core.security.tenant_governance import (
    DataResidencyZone,
    GovernanceAuditEntry,
    GovernanceDecision,
    GovernanceError,
    KeyAuthenticationResult,
    ScopedAPIKeyMetadata,
    SpendSnapshot,
    TenantGovernanceController,
    TenantGovernanceEngine,
    TenantPolicy,
    get_governance_controller,
)


def get_governance_engine() -> TenantGovernanceEngine:
    """Dependency returning the active governance controller (overridable in isolated tests)."""
    return get_governance_controller()


# Approval-rule store bound to the current workspace root; tests may
# inject an isolated store via set_approval_rules_store.
_approval_rules_store: ApprovalRuleStore = ApprovalRuleStore(WorkspaceFilesystem().root)


def set_approval_rules_store(store: ApprovalRuleStore) -> None:
    """Bind the standing-approval store used by the unified engine (tests)."""
    global _approval_rules_store
    _approval_rules_store = store


def get_policy_engine(
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> UnifiedPolicyEngine:
    """Dependency composing the unified policy engine over live stores."""
    return UnifiedPolicyEngine(engine, approval_rules=_approval_rules_store)


router = APIRouter(
    prefix="/v1/governance",
    tags=["Governance"],
    dependencies=[Depends(current_principal)],
)


class TenantPolicyUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    allowed_categories: Optional[List[str]] = None
    allowed_providers: Optional[List[str]] = None
    residency_zone: Optional[DataResidencyZone] = None
    daily_spend_limit_usd: Optional[float] = Field(default=None, ge=0.0)
    monthly_spend_limit_usd: Optional[float] = Field(default=None, ge=0.0)
    fallback_to_opencore_on_budget_exceeded: Optional[bool] = None
    requests_per_minute: Optional[int] = Field(default=None, ge=1)
    tokens_per_minute: Optional[int] = Field(default=None, ge=1)
    log_redacted_prompts: Optional[bool] = None
    retention_days: Optional[int] = Field(default=None, ge=1, le=3650)


class ScopedKeyIssueRequest(BaseModel):
    tenant_id: str = Field(..., min_length=1, max_length=128)
    name: str = Field(..., min_length=1, max_length=255)
    scopes: List[str] = Field(..., min_length=1)
    expires_at: Optional[datetime] = None


class ScopedKeyIssuedResponse(ScopedAPIKeyMetadata):
    api_key: str = Field(..., description="One-time raw key (`kw_live_...`). Never persisted or shown again.")


class ScopedKeyVerifyRequest(BaseModel):
    api_key: str = Field(..., min_length=1, max_length=256)
    required_scope: Optional[str] = Field(default=None, max_length=128)


class GovernanceEvaluateRequest(BaseModel):
    tenant_id: str = Field(..., min_length=1, max_length=128)
    requested_model: str = Field(..., min_length=1, max_length=255)
    provider: str = Field(..., min_length=1, max_length=128)
    category: str = Field(..., min_length=1, max_length=128)
    estimated_cost_usd: float = Field(default=0.0, ge=0.0)
    estimated_tokens: int = Field(default=0, ge=0)
    prompt_preview: Optional[str] = None
    forbid_open_weight: bool = False


class PolicyAuthorizeRequest(BaseModel):
    """Advisory authorization query evaluated by the unified policy engine.

    ``key_scopes`` models the scopes a scoped API key would hold — it is
    an evaluation input, never a grant. No credential is created or
    stored by this endpoint.
    """

    action: str = Field(..., min_length=1, max_length=128)
    tenant_id: Optional[str] = Field(default=None, max_length=128)
    key_scopes: Optional[List[str]] = None
    tool_name: Optional[str] = Field(default=None, max_length=128)
    tool_arguments: Optional[Dict[str, Any]] = None
    model: Optional[str] = Field(default=None, max_length=255)
    provider: Optional[str] = Field(default=None, max_length=128)
    category: Optional[str] = Field(default=None, max_length=128)
    estimated_cost_usd: float = Field(default=0.0, ge=0.0)
    prompt_version: Optional[str] = Field(default=None, max_length=255)


class PolicyActionsResponse(BaseModel):
    actions: List[str]
    total: int


class SpendRecordRequest(BaseModel):
    tenant_id: str = Field(..., min_length=1, max_length=128)
    cost_usd: float = Field(..., ge=0.0)
    tokens: int = Field(default=0, ge=0)
    model_id: str = Field(default="unspecified", min_length=1, max_length=255)
    provider: str = Field(default="unspecified", min_length=1, max_length=128)


class GovernanceAuditResponse(BaseModel):
    entries: List[GovernanceAuditEntry]
    total: int
    chain_valid: bool
    broken_at_seq: Optional[int] = None


class GovernancePersistenceResponse(BaseModel):
    persistent: bool
    backend: Literal["sqlite_wal", "memory"]
    tenants_count: int
    keys_count: int
    audit_events_count: int
    chain_verified: bool
    chain_head: str
    emergency_stop_engaged: bool = False


class EmergencyStopRequest(BaseModel):
    reason: str = Field(..., min_length=1, max_length=1024)


class EmergencyStopStatusResponse(BaseModel):
    engaged: bool
    reason: Optional[str] = None
    actor: Optional[str] = None
    engaged_at: Optional[str] = None
    released_at: Optional[str] = None
    release_reason: Optional[str] = None


@router.get("/persistence", response_model=GovernancePersistenceResponse)
async def get_governance_persistence(
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceController = Depends(get_governance_engine),
) -> GovernancePersistenceResponse:
    return GovernancePersistenceResponse(**engine.get_persistence_telemetry())


@router.post("/tenants", response_model=TenantPolicy, status_code=status.HTTP_201_CREATED)
async def create_tenant(
    policy: TenantPolicy,
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> TenantPolicy:
    try:
        return engine.create_tenant(policy)
    except GovernanceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.reason) from exc


@router.get("/tenants", response_model=List[TenantPolicy])
async def list_tenants(
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> List[TenantPolicy]:
    return engine.list_tenants()


@router.get("/tenants/{tenant_id}", response_model=TenantPolicy)
async def get_tenant(
    tenant_id: str,
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> TenantPolicy:
    policy = engine.get_tenant(tenant_id)
    if policy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Tenant '{tenant_id}' not found.")
    return policy


@router.patch("/tenants/{tenant_id}", response_model=TenantPolicy)
async def patch_tenant(
    tenant_id: str,
    patch: TenantPolicyUpdateRequest,
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> TenantPolicy:
    try:
        return engine.update_tenant(tenant_id, patch.model_dump(exclude_unset=True))
    except GovernanceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.reason) from exc
    except ValidationError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc


@router.post("/keys", response_model=ScopedKeyIssuedResponse, status_code=status.HTTP_201_CREATED)
async def issue_scoped_key(
    req: ScopedKeyIssueRequest,
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> ScopedKeyIssuedResponse:
    try:
        meta, raw_key = engine.issue_key(
            tenant_id=req.tenant_id,
            name=req.name,
            scopes=req.scopes,
            expires_at=req.expires_at,
        )
        return ScopedKeyIssuedResponse(**meta.model_dump(), api_key=raw_key)
    except GovernanceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.reason) from exc


@router.get("/keys", response_model=List[ScopedAPIKeyMetadata])
async def list_scoped_keys(
    tenant_id: Optional[str] = Query(default=None),
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> List[ScopedAPIKeyMetadata]:
    return engine.key_manager.list_keys(tenant_id=tenant_id)


@router.delete("/keys/{key_id}", response_model=ScopedAPIKeyMetadata)
async def revoke_scoped_key(
    key_id: str,
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> ScopedAPIKeyMetadata:
    try:
        return engine.revoke_key(key_id)
    except GovernanceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.reason) from exc


@router.post("/keys/verify", response_model=KeyAuthenticationResult)
async def verify_scoped_key(
    req: ScopedKeyVerifyRequest,
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> JSONResponse:
    result = engine.verify_key(req.api_key, required_scope=req.required_scope)
    return JSONResponse(status_code=result.status_code, content=result.model_dump(mode="json"))


@router.post("/evaluate", response_model=GovernanceDecision)
async def evaluate_governance_request(
    req: GovernanceEvaluateRequest,
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> JSONResponse:
    decision = engine.evaluate_request(
        tenant_id=req.tenant_id,
        requested_model=req.requested_model,
        provider=req.provider,
        category=req.category,
        estimated_cost_usd=req.estimated_cost_usd,
        estimated_tokens=req.estimated_tokens,
        prompt_preview=req.prompt_preview,
        forbid_open_weight=req.forbid_open_weight,
    )
    headers: Optional[Dict[str, str]] = None
    if decision.status_code == 429:
        headers = {"Retry-After": str(max(1, int(decision.retry_after_seconds + 0.999)))}
    return JSONResponse(status_code=decision.status_code, content=decision.model_dump(mode="json"), headers=headers)


@router.post("/spend/record", response_model=SpendSnapshot)
async def record_tenant_spend(
    req: SpendRecordRequest,
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> SpendSnapshot:
    try:
        return engine.record_spend(
            tenant_id=req.tenant_id,
            cost_usd=req.cost_usd,
            tokens=req.tokens,
            model_id=req.model_id,
            provider=req.provider,
        )
    except GovernanceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.reason) from exc


@router.get("/emergency-stop", response_model=EmergencyStopStatusResponse)
async def get_emergency_stop_status(
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> EmergencyStopStatusResponse:
    return EmergencyStopStatusResponse(**engine.emergency_stop_status())


@router.post("/emergency-stop/engage", response_model=EmergencyStopStatusResponse)
async def engage_emergency_stop(
    req: EmergencyStopRequest,
    principal: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> EmergencyStopStatusResponse:
    return EmergencyStopStatusResponse(
        **engine.engage_emergency_stop(reason=req.reason, actor=principal.actor)
    )


@router.post("/emergency-stop/release", response_model=EmergencyStopStatusResponse)
async def release_emergency_stop(
    req: EmergencyStopRequest,
    principal: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> EmergencyStopStatusResponse:
    return EmergencyStopStatusResponse(
        **engine.release_emergency_stop(reason=req.reason, actor=principal.actor)
    )


@router.get("/actions", response_model=PolicyActionsResponse)
async def list_governed_actions(
    _: Principal = Depends(current_principal),
) -> PolicyActionsResponse:
    """Actions the unified policy engine can evaluate (WS-M discovery surface)."""
    actions = registered_actions()
    return PolicyActionsResponse(actions=actions, total=len(actions))


@router.post("/authorize", response_model=UnifiedPolicyDecision)
async def authorize_action(
    req: PolicyAuthorizeRequest,
    principal: Principal = Depends(current_principal),
    policy: UnifiedPolicyEngine = Depends(get_policy_engine),
) -> UnifiedPolicyDecision:
    """Unified authorization query (KEEL-COMP-001 WS-M).

    Composes action registration, RBAC, scoped-key scope, standing
    approvals, and governed pre-flight into one decision and lands it on
    the hash-chained governance audit ledger. Advisory only — nothing is
    granted or persisted besides the audit entry.
    """
    decision = policy.authorize(
        principal,
        req.action,
        tenant_id=req.tenant_id,
        key_scopes=req.key_scopes,
        tool_name=req.tool_name,
        tool_arguments=req.tool_arguments,
        model=req.model,
        provider=req.provider,
        category=req.category,
        estimated_cost_usd=req.estimated_cost_usd,
        prompt_version=req.prompt_version,
    )
    return decision


@router.get("/audit", response_model=GovernanceAuditResponse)
async def get_governance_audit(
    tenant_id: Optional[str] = Query(default=None),
    limit: int = Query(default=200, ge=1, le=1000),
    _: Principal = Depends(current_principal),
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> GovernanceAuditResponse:
    entries = engine.audit_log.list_entries(tenant_id=tenant_id, limit=limit)
    chain_valid, broken_at_seq = engine.verify_audit_chain()
    return GovernanceAuditResponse(
        entries=entries,
        total=len(entries),
        chain_valid=chain_valid,
        broken_at_seq=broken_at_seq,
    )


# --- KEEL-COMP-001 WS-I: local<->cloud device pairing ---

_device_registry: "DeviceRegistry | None" = None


def get_device_registry(
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> "DeviceRegistry":
    """Device registry bound to the current workspace root; tests inject an isolated one via set_device_registry."""
    global _device_registry
    if _device_registry is None:
        _device_registry = DeviceRegistry(WorkspaceFilesystem().root, engine)
    return _device_registry


def set_device_registry(registry: Optional["DeviceRegistry"]) -> None:
    """Bind the device registry used by the pairing endpoints (tests)."""
    global _device_registry
    _device_registry = registry


class DeviceRegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    scopes: List[str] = Field(min_length=1)
    endpoint: Optional[str] = Field(default=None, max_length=2048)
    fingerprint: Optional[str] = Field(default=None, max_length=255)
    tenant_id: Optional[str] = None
    expires_at: Optional[datetime] = None


class DeviceAuthorizeRequest(BaseModel):
    action: str = Field(min_length=1)
    tool_name: Optional[str] = None
    tool_arguments: Optional[Dict[str, Any]] = None
    model: Optional[str] = Field(default=None, max_length=255)
    provider: Optional[str] = Field(default=None, max_length=128)
    category: Optional[str] = Field(default=None, max_length=128)
    estimated_cost_usd: float = Field(default=0.0, ge=0.0)


class DeviceRegisterResponse(BaseModel):
    device: Dict[str, Any]
    credential: str
    reveal_once: bool = True


class DeviceListResponse(BaseModel):
    devices: List[Dict[str, Any]]
    total: int


@router.post("/devices", response_model=DeviceRegisterResponse, status_code=status.HTTP_201_CREATED)
async def register_device(
    req: DeviceRegisterRequest,
    _: Principal = Depends(current_principal),
    registry: "DeviceRegistry" = Depends(get_device_registry),
) -> DeviceRegisterResponse:
    """Outbound-initiated device pairing (KEEL-COMP-001 WS-I).

    Registers a remote endpoint and mints its scoped `kw_live_...`
    credential — revealed exactly once, stored hashed, revocable at any
    time. No listener is opened and nothing syncs without a subsequent
    authorized call; local-only operation is unaffected.
    """
    rec, raw_key = registry.register(
        req.name,
        req.scopes,
        endpoint=req.endpoint,
        fingerprint=req.fingerprint,
        tenant_id=req.tenant_id or "default",
        expires_at=req.expires_at,
    )
    return DeviceRegisterResponse(device=rec.to_dict(), credential=raw_key)


@router.get("/devices", response_model=DeviceListResponse)
async def list_devices(
    include_revoked: bool = Query(default=False),
    _: Principal = Depends(current_principal),
    registry: "DeviceRegistry" = Depends(get_device_registry),
) -> DeviceListResponse:
    devices = [r.to_dict() for r in registry.list_devices(include_revoked=include_revoked)]
    return DeviceListResponse(devices=devices, total=len(devices))


@router.delete("/devices/{device_id}")
async def revoke_device(
    device_id: str,
    _: Principal = Depends(current_principal),
    registry: "DeviceRegistry" = Depends(get_device_registry),
) -> Dict[str, Any]:
    """Revoke a paired device; its scoped credential fails closed immediately."""
    rec = registry.revoke(device_id)
    return {"device": rec.to_dict(), "revoked": True}


@router.post("/devices/{device_id}/authorize", response_model=UnifiedPolicyDecision)
async def authorize_device_action(
    device_id: str,
    req: DeviceAuthorizeRequest,
    principal: Principal = Depends(current_principal),
    policy: UnifiedPolicyEngine = Depends(get_policy_engine),
    registry: "DeviceRegistry" = Depends(get_device_registry),
) -> UnifiedPolicyDecision:
    """Scoped remote authorization for a paired device (WS-I + WS-M).

    Runs the requested action through the unified policy engine with the
    device's granted scopes as `key_scopes` — the decision lands on the
    same hash-chained audit ledger as every other policy decision.
    """
    device = registry.get(device_id)
    if device.status == "revoked":
        raise HTTPException(status_code=403, detail=f"Device '{device_id}' is revoked.")
    decision = policy.authorize(
        principal,
        req.action,
        tenant_id=device.tenant_id,
        key_scopes=device.scopes,
        tool_name=req.tool_name,
        tool_arguments=req.tool_arguments,
        model=req.model,
        provider=req.provider,
        category=req.category,
        estimated_cost_usd=req.estimated_cost_usd,
    )
    if decision.allowed:
        registry.mark_authorized(device_id)
    return decision


# --- KEEL-COMP-001 WS-E: governed agent learning ---

_learning_pipeline: "GovernedLearningPipeline | None" = None


def get_learning_pipeline(
    engine: TenantGovernanceEngine = Depends(get_governance_engine),
) -> "GovernedLearningPipeline":
    """Learning pipeline bound to the current workspace root; tests inject an isolated one via set_learning_pipeline."""
    global _learning_pipeline
    if _learning_pipeline is None:
        from core.kstack import kstack_registry

        _learning_pipeline = GovernedLearningPipeline(
            WorkspaceFilesystem().root, engine, skills_registry=kstack_registry
        )
    return _learning_pipeline


def set_learning_pipeline(pipeline: Optional["GovernedLearningPipeline"]) -> None:
    """Bind the learning pipeline used by the governance endpoints (tests)."""
    global _learning_pipeline
    _learning_pipeline = pipeline


class LearningProposeRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    skill_markdown: str = Field(min_length=1)
    source_task_class: Optional[str] = "general"
    source_provider: Optional[str] = None
    eval_score: float = Field(default=0.0, ge=0.0, le=1.0)
    eval_evidence: Optional[Dict[str, Any]] = None


class LearningDecisionRequest(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=512)


class LearningCandidateResponse(BaseModel):
    candidate: Dict[str, Any]


class LearningListResponse(BaseModel):
    candidates: List[Dict[str, Any]]
    total: int


@router.post("/learning/candidates", response_model=LearningCandidateResponse, status_code=status.HTTP_201_CREATED)
async def propose_learning_candidate(
    req: LearningProposeRequest,
    principal: Principal = Depends(require(Permission.EXECUTE_AGENT)),
    pipeline: "GovernedLearningPipeline" = Depends(get_learning_pipeline),
) -> LearningCandidateResponse:
    """Propose a skill candidate extracted from outcome evidence (WS-E).

    Agents and operators may propose; promotion is separately gated by
    APPROVE_TIER3, so the proposing principal can never self-approve.
    Candidates with eval_score >= threshold enter `eval_gated`; below
    threshold they stay `proposed` pending more evidence.
    """
    cand = pipeline.propose(
        req.name,
        req.skill_markdown,
        source_task_class=req.source_task_class or "general",
        source_provider=req.source_provider or "",
        eval_score=req.eval_score,
        eval_evidence=req.eval_evidence,
        actor=principal.actor,
        proposer_has_approval=principal.can(Permission.APPROVE_TIER3),
    )
    return LearningCandidateResponse(candidate=cand.to_dict(include_markdown=True))


@router.get("/learning/candidates", response_model=LearningListResponse)
async def list_learning_candidates(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    _: Principal = Depends(current_principal),
    pipeline: "GovernedLearningPipeline" = Depends(get_learning_pipeline),
) -> LearningListResponse:
    cands = [c.to_dict() for c in pipeline.list_candidates(status=status_filter)]
    return LearningListResponse(candidates=cands, total=len(cands))


@router.post("/learning/candidates/{candidate_id}/promote", response_model=LearningCandidateResponse)
async def promote_learning_candidate(
    candidate_id: str,
    principal: Principal = Depends(require(Permission.APPROVE_TIER3)),
    pipeline: "GovernedLearningPipeline" = Depends(get_learning_pipeline),
) -> LearningCandidateResponse:
    """Human-gated promotion (WS-E): eval-gated candidates only, and the
    proposing actor may never be the approver — an agent cannot weaken
    or extend its own policy surface unilaterally. Promotion versions
    the artifact and imports it into the KStack skill registry."""
    cand = pipeline.promote(candidate_id, approver=principal.actor)
    return LearningCandidateResponse(candidate=cand.to_dict())


@router.post("/learning/candidates/{candidate_id}/reject", response_model=LearningCandidateResponse)
async def reject_learning_candidate(
    candidate_id: str,
    req: LearningDecisionRequest,
    principal: Principal = Depends(require(Permission.APPROVE_TIER3)),
    pipeline: "GovernedLearningPipeline" = Depends(get_learning_pipeline),
) -> LearningCandidateResponse:
    cand = pipeline.reject(candidate_id, approver=principal.actor, reason=req.reason or "")
    return LearningCandidateResponse(candidate=cand.to_dict())


@router.post("/learning/candidates/{candidate_id}/rollback", response_model=LearningCandidateResponse)
async def rollback_learning_candidate(
    candidate_id: str,
    req: LearningDecisionRequest,
    principal: Principal = Depends(require(Permission.APPROVE_TIER3)),
    pipeline: "GovernedLearningPipeline" = Depends(get_learning_pipeline),
) -> LearningCandidateResponse:
    """Roll back a promoted skill — revokes it in the KStack registry."""
    cand = pipeline.rollback(candidate_id, approver=principal.actor, reason=req.reason or "")
    return LearningCandidateResponse(candidate=cand.to_dict())
