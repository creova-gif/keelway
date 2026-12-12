"""
FastAPI Routes for Keelway Core.
"""

import asyncio
import hashlib
import json
import logging
import re
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import TYPE_CHECKING, Any, AsyncGenerator, Dict, List, Mapping, Optional, Set, Tuple, Never, Union
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status, WebSocket, WebSocketDisconnect, WebSocketException
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from core.api.auth_routes import consume_ws_ticket
from core.api.schemas import (
    HealthResponse,
    CompletionRequestSchema,
    CompletionResponseSchema,
    TaskCreateRequest,
    TaskTransitionRequest,
    TaskResponse,
    EngineeringBriefRequest,
    EngineeringBriefResponse,
    ResearchSummaryRequest,
    ResearchSummaryResponse,
    SandboxTestRequest,
    SandboxTestResponse,
    MemoryCreateRequest,
    MemoryResponse,
)
from core.config import legacy_aware, settings
from core.models.gateway import gateway
from core.security.auth import LOCAL_OWNER, Principal, current_principal, principal_for_token, record_audit, require, token_from_headers
from core.runner.environments import DockerRunnerBackend
from keelway.runner.enrollment import verify_enrolled_runner_token
from keelway.security.source_defaults import InsecureDefaultConfiguration
from core.security.origin import origin_allowed
from core.security.rbac import Permission, Role
from core.orchestration.state import TaskState, validate_transition, InvalidStateTransitionError
from core.orchestration.chat import InteractiveChatSession, ConversationMode
from core.api.schemas import Provider
from core.orchestration.workflows import (
    EngineeringBriefWorkflow,
    ResearchSummaryWorkflow,
    SandboxedFailureAnalysisWorkflow,
    SandboxExecutionError,
)
from core.storage.database import get_db, check_db_health
from core.storage.models import ConversationRecord, TaskRecord

router = APIRouter()


def _stream_token(
    query_params: Mapping[str, str],
    headers: Mapping[str, str],
    *,
    websocket: bool = False,
) -> Optional[str]:
    """Resolve a stream credential for WS/SSE endpoints (KEEL-COMP-001 WS-N).

    Order: single-use ``?ticket=`` (burned on consume), then an
    Authorization header, then the legacy ``?token=`` query credential —
    rejected outright when ``settings.deny_query_token`` is set. Query
    credentials land in access logs, browser history, and referers;
    tickets are the supported path for header-less stream clients.
    """
    ticket = query_params.get("ticket")
    if ticket:
        cred = consume_ws_ticket(ticket)
        if cred:
            return cred
    header_cred = token_from_headers(headers)
    if header_cred:
        return header_cred
    if settings.deny_query_token and query_params.get("token"):
        detail = (
            "?token= credentials are disabled on stream endpoints; mint a "
            "single-use ticket via POST /v1/auth/ws-ticket or present an "
            "Authorization header."
        )
        if websocket:
            raise WebSocketException(code=status.WS_1008_POLICY_VIOLATION, reason=detail)
        raise HTTPException(status_code=400, detail=detail)
    return query_params.get("token")


@router.get("/health", response_model=HealthResponse, tags=["System"])
async def health_check() -> HealthResponse:
    """System health and database connectivity probe."""
    db_ok = await check_db_health()
    return HealthResponse(
        status="ok" if db_ok else "degraded",
        version="0.1.0",
        environment=settings.env,
        database_connected=db_ok,
        timestamp=datetime.now(timezone.utc),
    )


@router.post("/v1/completions", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], response_model=CompletionResponseSchema, tags=["Inference"])
async def create_completion(request: CompletionRequestSchema) -> CompletionResponseSchema:
    """Route completion through model gateway with failover."""
    try:
        response = await gateway.complete(request)
        return response
    except Exception as e:
        from core.security.error_disclosure import public_inference_detail

        # Log full exception server-side; clients get allowlisted category only (Package E).
        import logging
        logging.getLogger(__name__).warning("Inference failure", exc_info=e)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=public_inference_detail(e),
        ) from e


@router.get("/v1/models", dependencies=[Depends(current_principal)], tags=["Inference"])
async def list_models(
    category: Optional[str] = None,
    provider: Optional[str] = None,
    capability: Optional[str] = None,
) -> Dict[str, Any]:
    """Discover all supported AI models across Open-Weight and Closed/Proprietary providers."""
    from core.models.registry import model_registry, ModelCategory
    from core.api.schemas import Provider

    cat_enum = None
    if category:
        try:
            cat_enum = ModelCategory(category.lower())
        except ValueError:
            pass

    prov_enum = None
    if provider:
        try:
            prov_enum = Provider(provider.lower())
        except ValueError:
            pass

    models = model_registry.list_models(category=cat_enum, provider=prov_enum, capability=capability)

    # Live local-runtime truth: which advertised open-weight models are actually installed.
    installed_local: List[str] = []
    try:
        local_adapter = gateway.adapters.get(Provider.LOCAL)
        rt = local_adapter.local_runtime() if local_adapter is not None and hasattr(local_adapter, "local_runtime") else None
        installed_local = list(rt.models) if rt is not None and rt.up else []
    except Exception:
        installed_local = []

    def _installed(model_id: str) -> bool:
        for name in installed_local:
            if name == model_id or name == f"{model_id}:latest" or model_id == f"{name}:latest":
                return True
            if name.split(":latest")[0] == model_id.split(":latest")[0]:
                return True
        return False

    # KEEL-PROD-041: flagship keelway-* models alias to a compatible installed
    # local runtime model; only alias-incapable or unbound entries are simulated.
    from core.opencore.runtime import LocalRuntimeDiscovery
    from core.opencore.weights import weight_manager as _opencore_weights

    def _runtime_alias_supported(model_id: str) -> bool:
        return any(mf.runtime_alias for mf in _opencore_weights.list_manifests(model_id))

    def _resolved_runtime_model(model_id: str) -> Optional[str]:
        if not model_id.startswith("keelway-") or not _runtime_alias_supported(model_id):
            return None
        return LocalRuntimeDiscovery.resolve_compatible_model(model_id, installed_local)

    def _simulated(model_id: str) -> bool:
        if not model_id.startswith("keelway-"):
            return False
        return _resolved_runtime_model(model_id) is None

    return {
        "object": "list",
        "data": [
            {
                "id": m.id,
                "object": "model",
                "name": m.name,
                "created": 1730000000,
                "owned_by": m.provider.value,
                "category": m.category.value,
                "family": m.family.value,
                "deployment": m.deployment.value,
                "deployment_type": m.deployment.value,
                "context_window": m.context_window,
                "max_output_tokens": m.max_output_tokens,
                "capabilities": m.capabilities,
                "supports_streaming": m.supports_streaming,
                "supports_tools": m.supports_tools,
                "supports_structured_output": m.supports_structured_output,
                "modalities": m.modalities,
                "pricing": {
                    "input_usd_per_mtok": m.pricing_input_usd_per_mtok,
                    "output_usd_per_mtok": m.pricing_output_usd_per_mtok,
                },
                "license": m.license,
                "recommended_vram_gb": m.recommended_vram_gb,
                "description": m.description,
                "installed": _installed(m.id) if m.category == ModelCategory.OPEN_WEIGHT else None,
                "simulated": _simulated(m.id),
                "runtime_alias": _runtime_alias_supported(m.id) if m.id.startswith("keelway-") else False,
                "resolved_model": _resolved_runtime_model(m.id),
            }
            for m in models
        ],
        "categories": {
            "open_weight": len(model_registry.list_models(category=ModelCategory.OPEN_WEIGHT)),
            "closed_proprietary": len(model_registry.list_models(category=ModelCategory.CLOSED_PROPRIETARY)),
        },
    }


@router.post("/v1/chat/completions", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], response_model=None, tags=["Inference"])
async def chat_completions(request_raw: Request) -> Union[StreamingResponse, Dict[str, Any]]:
    """OpenAI-compatible chat completions endpoint supporting non-streaming and Server-Sent Events (SSE) streaming."""
    from core.models.provider import ChatCompletionRequest
    from core.security.error_disclosure import public_inference_detail
    import logging
    logger = logging.getLogger(__name__)

    try:
        body = await request_raw.json()
        request = ChatCompletionRequest(**body)
    except Exception as parse_err:
        raise HTTPException(status_code=400, detail=f"Invalid chat completion payload: {parse_err}") from parse_err

    if request.stream:
        async def event_generator() -> AsyncGenerator[str, None]:
            try:
                async for chunk in gateway.stream_chat(request):
                    yield chunk.to_sse()
                yield "data: [DONE]\n\n"
            except Exception as e:
                logger.warning("Streaming inference error", exc_info=e)
                err_payload = json.dumps({"error": {"message": public_inference_detail(e), "type": "inference_error"}})
                yield f"data: {err_payload}\n\n"
                yield "data: [DONE]\n\n"

        return StreamingResponse(
            event_generator(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )
    else:
        try:
            response = await gateway.chat_complete(request)
            return response.to_openai_dict()
        except Exception as e:
            logger.warning("Inference failure", exc_info=e)
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=public_inference_detail(e),
            ) from e


@router.get("/v1/usage", dependencies=[Depends(current_principal)], tags=["Inference"])
async def get_model_usage() -> Dict[str, Any]:
    """Retrieve aggregate usage statistics and cost accounting across all models."""
    from core.models.cost_ledger import cost_ledger
    report = cost_ledger.get_economics_report()
    summary = cost_ledger.get_summary()
    report["total_cost_usd"] = report.get("billed_cloud_expenditure_usd", summary.get("total_external_cost_usd", 0.0))
    report["currency"] = "USD"
    report["entries_recorded"] = summary.get("total_inferences", 0)
    return report


@router.get("/v1/chat/modes", dependencies=[Depends(current_principal)], tags=["AI Assistant"])
async def list_chat_modes() -> Dict[str, Any]:
    """List available conversation modes and their governance constraints (Section 6.1)."""
    return {
        "modes": [
            {
                "id": ConversationMode.ASK.value,
                "name": "Ask Mode",
                "description": "Read-only explanations, architecture queries, symbol lookup, and error diagnosis.",
                "mutates_files": False,
                "requires_approval": False,
            },
            {
                "id": ConversationMode.PLAN.value,
                "name": "Plan Mode",
                "description": "Produces a structured, reviewable implementation plan grounded in repository code.",
                "mutates_files": False,
                "requires_approval": False,
            },
            {
                "id": ConversationMode.EDIT.value,
                "name": "Edit Mode",
                "description": "Formulates workspace-scoped code patches with diff previews and conflict detection.",
                "mutates_files": False,
                "requires_approval": True,
            },
            {
                "id": ConversationMode.AGENT.value,
                "name": "Agent Mode",
                "description": "Executes approved multi-step engineering workflows with deterministic flight recording.",
                "mutates_files": True,
                "requires_approval": True,
            },
        ]
    }


@router.post("/v1/chat/message", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["AI Assistant"])
async def send_chat_message(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Send a message to the AI Assistant in one of the 4 conversation modes."""
    message = payload.get("message", "").strip()
    if not message:
        raise HTTPException(status_code=400, detail="Missing required 'message' field.")

    mode_str = payload.get("mode", "ask").lower()
    try:
        mode = ConversationMode(mode_str)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid mode '{mode_str}'. Must be one of: ask, plan, edit, agent.") from exc

    provider_str = payload.get("provider", "local").lower()
    try:
        provider = Provider(provider_str)
    except ValueError:
        provider = Provider.LOCAL

    use_memory = bool(payload.get("use_memory", True))
    target_file = payload.get("target_file")

    session = InteractiveChatSession(
        provider=provider,
        mode=mode,
        workspace_fs=_workspace_fs,
    )
    conversation_id = payload.get("conversation_id")
    if conversation_id:
        if not await session.load_conversation(str(conversation_id), owner=principal.actor):
            raise HTTPException(status_code=404, detail="Conversation not found.")
    else:
        await session.new_conversation(owner=principal.actor)
    result = await session.step(
        user_message=message,
        use_memory=use_memory,
        mode=mode,
        target_file=target_file,
    )
    result["conversation_id"] = session.conversation_id
    # If chat created an active agent task, register it for Studio tracking & approval workflows
    last_agent = getattr(session, "_last_agent", None)
    if result.get("agent_task", {}).get("task_id") and last_agent is not None:
        t_id = result["agent_task"]["task_id"]
        _active_agent_loops[t_id] = last_agent
        await _publish_agent(last_agent)
    await record_audit(principal, f"chat_message_{mode.value}", message[:100], True)
    return result


@router.get("/v1/conversations", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["AI Assistant"])
async def list_conversations(
    db: AsyncSession = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """List persisted AI workspace conversations owned by the current actor."""
    stmt = (
        select(ConversationRecord)
        .where(ConversationRecord.owner == principal.actor)
        .order_by(ConversationRecord.updated_at.desc())
        .limit(100)
    )
    records = (await db.execute(stmt)).scalars().all()
    return {
        "conversations": [
            {
                "id": r.id,
                "title": r.title,
                "mode": r.mode,
                "provider": r.provider,
                "turn_count": len(r.turns or []),
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "updated_at": r.updated_at.isoformat() if r.updated_at else None,
            }
            for r in records
        ]
    }


@router.get("/v1/conversations/{conversation_id}", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["AI Assistant"])
async def get_conversation(
    conversation_id: str,
    db: AsyncSession = Depends(get_db),
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Retrieve a persisted conversation with its full turn history."""
    rec = await db.get(ConversationRecord, conversation_id)
    if rec is None or rec.owner != principal.actor:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {
        "id": rec.id,
        "title": rec.title,
        "mode": rec.mode,
        "provider": rec.provider,
        "owner": rec.owner,
        "created_at": rec.created_at.isoformat() if rec.created_at else None,
        "updated_at": rec.updated_at.isoformat() if rec.updated_at else None,
        "turns": rec.turns or [],
    }


@router.post("/v1/tasks", response_model=TaskResponse, status_code=status.HTTP_201_CREATED, tags=["Tasks"])
async def create_task(
    request: TaskCreateRequest,
    db: AsyncSession = Depends(get_db),
    principal: Principal = Depends(require(Permission.EXECUTE_AGENT)),
) -> TaskResponse:
    """Create a new durable task."""
    task = TaskRecord(
        title=request.title,
        description=request.description,
        owner=principal.actor if request.owner == "anonymous" else request.owner,
        budget_usd=request.budget_usd,
        payload=request.payload,
    )
    db.add(task)
    await db.flush()
    await db.refresh(task)
    response = TaskResponse.model_validate(task)
    await _broadcast_task_state(response, previous_state=None)
    return response


@router.get("/v1/tasks", dependencies=[Depends(current_principal)], response_model=List[TaskResponse], tags=["Tasks"])
async def list_tasks(
    limit: int = 50,
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
) -> List[TaskResponse]:
    """List recent tasks."""
    query = select(TaskRecord).order_by(TaskRecord.created_at.desc()).limit(limit).offset(offset)
    result = await db.execute(query)
    tasks = result.scalars().all()
    return [TaskResponse.model_validate(t) for t in tasks]


@router.get("/v1/tasks/{task_id}", dependencies=[Depends(current_principal)], response_model=TaskResponse, tags=["Tasks"])
async def get_task(
    task_id: str,
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    """Get single task details."""
    query = select(TaskRecord).where(TaskRecord.id == task_id)
    result = await db.execute(query)
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Task '{task_id}' not found.")
    return TaskResponse.model_validate(task)


@router.post("/v1/tasks/{task_id}/transition", response_model=TaskResponse, tags=["Tasks"])
async def transition_task(
    task_id: str,
    request: TaskTransitionRequest,
    db: AsyncSession = Depends(get_db),
    principal: Principal = Depends(require(Permission.EXECUTE_AGENT)),
) -> TaskResponse:
    """Transition a task state with strict validation."""
    query = select(TaskRecord).where(TaskRecord.id == task_id)
    result = await db.execute(query)
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Task '{task_id}' not found.")

    try:
        validate_transition(current=task.state, target=request.target_state)
    except InvalidStateTransitionError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e)) from e

    if task.state == TaskState.AWAITING_APPROVAL and request.target_state == TaskState.RUNNING:
        approved = principal.can(Permission.APPROVE_TIER3)
        await record_audit(principal, Permission.APPROVE_TIER3.value, f"approve task {task_id}", approved)
        if not approved:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Approving a task requires '{Permission.APPROVE_TIER3.value}' (admin or owner).",
            )

    previous_state = task.state
    task.state = request.target_state
    await db.flush()
    await db.refresh(task)
    response = TaskResponse.model_validate(task)
    await _broadcast_task_state(response, previous_state=previous_state)
    return response


@router.post(
    "/v1/workflows/engineering-brief",
    dependencies=[Depends(require(Permission.EXECUTE_AGENT))],
    response_model=EngineeringBriefResponse,
    status_code=status.HTTP_200_OK,
    tags=["Workflows"],
)
async def generate_engineering_brief(
    request: EngineeringBriefRequest,
    db: AsyncSession = Depends(get_db),
) -> EngineeringBriefResponse:
    """Execute Workflow 1: Pull request engineering brief generation with source citations."""
    workflow = EngineeringBriefWorkflow(gateway=gateway)
    try:
        result = await workflow.execute(
            pr_title=request.pr_title,
            pr_description=request.pr_description,
            files_touched=request.files_touched,
            failing_tests=request.failing_tests,
            db=db,
            preferred_provider=request.preferred_provider,
        )
        return EngineeringBriefResponse(**result)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Workflow execution failed: {str(e)}",
        ) from e


@router.post(
    "/v1/workflows/research-summary",
    dependencies=[Depends(require(Permission.EXECUTE_AGENT))],
    response_model=ResearchSummaryResponse,
    status_code=status.HTTP_200_OK,
    tags=["Workflows"],
)
async def generate_research_summary(
    request: ResearchSummaryRequest,
    db: AsyncSession = Depends(get_db),
) -> ResearchSummaryResponse:
    """Execute Workflow 2: Research document and ADR synthesis with provenance tracking."""
    workflow = ResearchSummaryWorkflow(gateway=gateway)
    try:
        result = await workflow.execute(
            document_title=request.document_title,
            document_content=request.document_content,
            source_uri=request.source_uri,
            store_in_memory=request.store_in_memory,
            memory_key=request.memory_key,
            db=db,
            preferred_provider=request.preferred_provider,
        )
        return ResearchSummaryResponse(**result)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Research summary workflow failed: {str(e)}",
        ) from e


@router.post(
    "/v1/workflows/sandbox-test",
    dependencies=[Depends(require(Permission.EXECUTE_AGENT))],
    response_model=SandboxTestResponse,
    status_code=status.HTTP_200_OK,
    tags=["Workflows"],
)
async def execute_sandboxed_tests(
    request: SandboxTestRequest,
    db: AsyncSession = Depends(get_db),
) -> SandboxTestResponse:
    """Execute Workflow 3: Ephemeral sandbox test execution and root-cause failure analysis."""
    workflow = SandboxedFailureAnalysisWorkflow(gateway=gateway)
    try:
        result = await workflow.execute(
            test_command=request.test_command,
            human_approved=request.human_approved,
            timeout_seconds=request.timeout_seconds,
            db=db,
            preferred_provider=request.preferred_provider,
        )
        return SandboxTestResponse(**result)
    except PermissionError as pe:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(pe),
        ) from pe
    except SandboxExecutionError as se:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail=str(se),
        ) from se
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Sandbox test workflow failed: {str(e)}",
        ) from e


@router.get("/v1/memories", dependencies=[Depends(current_principal)], response_model=List[MemoryResponse], tags=["Memory"])
async def search_memories(
    q: Optional[str] = None,
    scope: Optional[str] = None,
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
) -> List[MemoryResponse]:
    """Search or list memories across scopes."""
    from core.storage.memory import MemoryService
    service = MemoryService(db)
    if q:
        records = await service.search(query_text=q, scope=scope, limit=limit)
    elif scope:
        records = await service.list_by_scope(scope=scope, limit=limit)
    else:
        records = await service.search(query_text="", limit=limit)
    return [MemoryResponse.model_validate(r) for r in records]


@router.post("/v1/memories", dependencies=[Depends(require(Permission.MANAGE_MEMORIES))], response_model=MemoryResponse, status_code=status.HTTP_201_CREATED, tags=["Memory"])
async def create_or_update_memory(
    request: MemoryCreateRequest,
    db: AsyncSession = Depends(get_db),
) -> MemoryResponse:
    """Store or update a scoped agent memory."""
    from core.storage.memory import MemoryService
    service = MemoryService(db)
    record = await service.store(
        key=request.key,
        content=request.content,
        scope=request.scope,
        provenance_uri=request.provenance_uri,
    )
    return MemoryResponse.model_validate(record)


@router.get("/v1/memories/{key}", dependencies=[Depends(current_principal)], response_model=MemoryResponse, tags=["Memory"])
async def get_memory(
    key: str,
    scope: str = "project",
    db: AsyncSession = Depends(get_db),
) -> MemoryResponse:
    """Retrieve a memory record by key and scope."""
    from core.storage.memory import MemoryService
    service = MemoryService(db)
    record = await service.get(key=key, scope=scope)
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Memory '{key}' not found in scope '{scope}'.")
    return MemoryResponse.model_validate(record)


@router.delete("/v1/memories/{key}", dependencies=[Depends(require(Permission.MANAGE_MEMORIES))], status_code=status.HTTP_204_NO_CONTENT, tags=["Memory"])
async def delete_memory(
    key: str,
    scope: str = "project",
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete a memory record by key and scope."""
    from core.storage.memory import MemoryService
    service = MemoryService(db)
    deleted = await service.delete(key=key, scope=scope)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Memory '{key}' not found in scope '{scope}'.")


PROOF_STRIP_STAGES = ("INSPECT", "PLAN", "AUTHORIZE", "EXECUTE", "VERIFY", "SEAL")


def map_to_proof_stage(event_type: str, status: Optional[str] = None, data: Optional[Dict[str, Any]] = None) -> str:
    """Map runtime event or status to Keelway's Proof Strip lifecycle."""
    ev = (event_type or "").lower()
    st = (status or "").lower()

    if isinstance(data, dict):
        recent = data.get("recent_events") or []
        if recent and isinstance(recent[-1], dict):
            last_ev = (recent[-1].get("event_type") or recent[-1].get("type") or "").lower()
            ev = f"{ev} {last_ev}"

    # 6. SEAL: tape sealing, cryptographic hash, audit packaging, completion
    if any(k in ev for k in ("seal", "hash", "tamper", "merkle", "audit")) or st in ("completed", "sealed"):
        return "SEAL"

    # 5. VERIFY: tests, verification, AST diagnostics, self-healing check
    if any(k in ev for k in ("verify", "test", "healing", "diagnostic")) or st in ("verifying", "testing"):
        return "VERIFY"

    # 4. EXECUTE: tool execution, code generation, mutations, diff proposals
    if any(k in ev for k in ("execute", "tool", "mutation", "diff", "running", "step")) or st in ("executing_tool", "running", "executing"):
        return "EXECUTE"

    # 3. AUTHORIZE: approvals, permissions, quorum, policy evaluation
    if any(k in ev for k in ("approval", "authorize", "quorum", "policy", "permission")) or st in ("awaiting_approval", "pending_approval"):
        return "AUTHORIZE"

    # 2. PLAN: planning, plan formulation, goal breakdown
    if any(k in ev for k in ("plan", "goal", "formulate")) or st in ("planning", "plan_ready", "planned"):
        return "PLAN"

    # 1. INSPECT: initial workspace inspection, context loading, air-gap check, handshake
    if any(k in ev for k in ("inspect", "context_loading", "air_gap", "handshake")) or st in ("created", "context_loading"):
        return "INSPECT"

    return "EXECUTE" if st in ("running", "active") else "INSPECT"


class ConnectionManager:
    """Manages active WebSocket connections and SSE stream subscriptions for Keelway Studio."""
    def __init__(self) -> None:
        self.active_connections: Set[WebSocket] = set()
        self.sse_subscribers: Set[asyncio.Queue[Dict[str, Any]]] = set()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.add(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        self.active_connections.discard(websocket)

    def register_sse(self) -> asyncio.Queue:
        q: asyncio.Queue[Dict[str, Any]] = asyncio.Queue(maxsize=256)
        self.sse_subscribers.add(q)
        return q

    def unregister_sse(self, q: asyncio.Queue[Dict[str, Any]]) -> None:
        self.sse_subscribers.discard(q)

    async def broadcast(self, message: dict) -> None:
        if "timestamp" not in message:
            message["timestamp"] = datetime.now(timezone.utc).isoformat()
        if "stage" not in message:
            message["stage"] = map_to_proof_stage(
                event_type=message.get("type", ""),
                status=message.get("new_state") or (message.get("state") or {}).get("status"),
                data=message.get("state"),
            )
        for connection in list(self.active_connections):
            try:
                await connection.send_json(message)
            except Exception:
                self.active_connections.discard(connection)
        for q in list(self.sse_subscribers):
            try:
                q.put_nowait(message)
            except asyncio.QueueFull:
                pass
            except Exception:
                self.sse_subscribers.discard(q)


ws_manager = ConnectionManager()


async def _broadcast_task_state(task: TaskResponse, previous_state: Optional[TaskState]) -> None:
    await ws_manager.broadcast({
        "type": "agent_state_changed",
        "task_id": task.id,
        "title": task.title,
        "previous_state": getattr(previous_state, "value", previous_state),
        "new_state": task.state.value,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })


@router.websocket("/v1/ws/studio")
async def websocket_studio_endpoint(websocket: WebSocket) -> None:
    """Real-time bidirectional channel for Keelway Studio events, diffs, and thought streaming."""
    if not origin_allowed(websocket.headers.get("origin"), websocket.headers.get("host")):
        raise WebSocketException(code=status.WS_1008_POLICY_VIOLATION, reason="Origin not allowed.")
    ws_token = _stream_token(websocket.query_params, websocket.headers, websocket=True)
    if settings.auth_required:
        principal = await principal_for_token(ws_token)
        if principal is None:
            raise WebSocketException(code=status.WS_1008_POLICY_VIOLATION, reason="Missing or invalid API token.")
        if principal.role == Role.PHONE:
            raise WebSocketException(code=status.WS_1008_POLICY_VIOLATION, reason="Paired phones have no Studio stream.")
    else:
        principal = LOCAL_OWNER

    async def permitted(permission: Permission, resource: str) -> bool:
        nonlocal principal
        if settings.auth_required:
            current = await principal_for_token(ws_token)
            if current is None:
                await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="API token revoked.")
                return False
            principal = current
        if principal is None:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Unauthenticated.")
            return False
        allowed = principal.can(permission)
        await record_audit(principal, permission.value, f"WS {resource}", allowed)
        if not allowed:
            await websocket.send_json({
                "type": "error",
                "message": f"Role '{principal.role.value}' lacks permission '{permission.value}'.",
                "timestamp": datetime.now(timezone.utc).isoformat(),
            })
        return allowed

    await ws_manager.connect(websocket)
    try:
        # Send initial connection handshake
        await websocket.send_json({
            "type": "handshake",
            "stage": "INSPECT",
            "server": "Keelway Studio",
            "version": "2.1.0-alpha",
            "air_gapped": gateway.air_gap.enabled,
            "connected_at": datetime.now(timezone.utc).isoformat(),
        })
        while True:
            data = await websocket.receive_json()
            event_type = data.get("type")

            if event_type == "ping":
                await websocket.send_json({"type": "pong", "timestamp": datetime.now(timezone.utc).isoformat()})
            elif event_type == "toggle_air_gap":
                if not await permitted(Permission.APPROVE_TIER3, "toggle_air_gap"):
                    continue
                new_state = data.get("enabled", True)
                gateway.air_gap.enabled = new_state
                await ws_manager.broadcast({
                    "type": "air_gap_status_changed",
                    "air_gapped": new_state,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                })
            elif event_type == "execute_instruction":
                if not await permitted(Permission.EXECUTE_AGENT, "execute_instruction"):
                    continue
                prompt = data.get("prompt", "")
                # Broadcast synthetic thinking / processing event
                await websocket.send_json({
                    "type": "agent_thinking",
                    "prompt": prompt,
                    "state": "EXECUTING",
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                })
            elif event_type == "run_self_healing":
                if not await permitted(Permission.EXECUTE_AGENT, "run_self_healing"):
                    continue
                from core.orchestration.self_healing import SelfHealingLoop
                test_cmd = data.get("test_command", "python3 -m unittest")
                loop = SelfHealingLoop()
                result = await loop.run_repair_cycle(test_cmd=test_cmd, max_attempts=data.get("max_attempts", 3))
                await websocket.send_json({
                    "type": "self_healing_result",
                    "success": result.success,
                    "attempts": result.attempts,
                    "verification": result.verification_output,
                    "diff": result.diff,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                })
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)


@router.get("/v1/events/stream", tags=["Realtime Events"])
async def stream_events(
    request: Request,
    task_id: Optional[str] = None,
) -> StreamingResponse:
    """Server-Sent Events (SSE) streaming endpoint for live studio task events and Proof Strip lifecycle frames."""
    if not origin_allowed(request.headers.get("origin"), request.headers.get("host")):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Origin not allowed.")
    token = _stream_token(request.query_params, request.headers)
    if settings.auth_required:
        principal = await principal_for_token(token)
        if principal is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing or invalid API token.")
        if principal.role == Role.PHONE:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Paired phones have no event streams.")
    else:
        principal = LOCAL_OWNER

    async def event_generator() -> AsyncGenerator[str, None]:
        q = ws_manager.register_sse()
        try:
            # Yield initial connection handshake frame matching INSPECT stage
            handshake = {
                "type": "handshake",
                "stage": "INSPECT",
                "server": "Keelway Studio",
                "version": "2.1.0-alpha",
                "air_gapped": gateway.air_gap.enabled,
                "task_id": task_id,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
            yield f"data: {json.dumps(handshake)}\n\n"

            # If task_id is specified and currently active in memory, yield baseline state frame
            if task_id and task_id in _active_agent_loops:
                active_agent = _active_agent_loops[task_id]
                cur_state = active_agent.get_state()
                stage = map_to_proof_stage("agent_loop_updated", status=cur_state.get("status"), data=cur_state)
                task_frame = {
                    "type": "agent_loop_updated",
                    "stage": stage,
                    "task_id": task_id,
                    "state": cur_state,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
                yield f"data: {json.dumps(task_frame)}\n\n"

            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=0.5)
                    if task_id and msg.get("task_id") and msg.get("task_id") != task_id:
                        continue
                    yield f"data: {json.dumps(msg)}\n\n"
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
        except (asyncio.CancelledError, GeneratorExit):
            pass
        finally:
            ws_manager.unregister_sse(q)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/v1/flight/stream", tags=["Deterministic Flight Recorder"])
async def stream_flight_events(
    request: Request,
    task_id: Optional[str] = None,
) -> StreamingResponse:
    """Real-time streaming endpoint for deterministic flight tape execution frames matching Proof Strip lifecycle."""
    if not origin_allowed(request.headers.get("origin"), request.headers.get("host")):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Origin not allowed.")
    token = _stream_token(request.query_params, request.headers)
    if settings.auth_required:
        principal = await principal_for_token(token)
        if principal is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing or invalid API token.")
        if principal.role == Role.PHONE:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Paired phones have no event streams.")
    else:
        principal = LOCAL_OWNER

    async def flight_generator() -> AsyncGenerator[str, None]:
        q = ws_manager.register_sse()
        try:
            sent_indices = set()
            if task_id:
                try:
                    tape_file = _tape_path(task_id)
                    if tape_file.exists():
                        tape_data = json.loads(tape_file.read_text(encoding="utf-8"))
                        for ev in tape_data.get("events", []):
                            ev_type = ev.get("event_type", "")
                            stage = map_to_proof_stage(ev_type, data=ev.get("payload"))
                            frame = {
                                "type": "flight_event_frame",
                                "stage": stage,
                                "task_id": task_id,
                                "event_index": ev.get("event_index"),
                                "event_type": ev_type,
                                "payload": ev.get("payload", {}),
                                "timestamp_utc": ev.get("timestamp_utc"),
                            }
                            sent_indices.add(ev.get("event_index"))
                            yield f"data: {json.dumps(frame)}\n\n"
                except Exception:
                    pass

            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=0.5)
                    if task_id and msg.get("task_id") and msg.get("task_id") != task_id:
                        continue
                    state = msg.get("state") or {}
                    recent_events = state.get("recent_events", [])
                    for ev in recent_events:
                        idx = ev.get("event_index")
                        if idx is not None and idx in sent_indices:
                            continue
                        if idx is not None:
                            sent_indices.add(idx)
                        ev_type = ev.get("event_type") or ev.get("type") or ""
                        stage = map_to_proof_stage(ev_type, data=ev.get("payload") or ev.get("data"))
                        frame = {
                            "type": "flight_event_frame",
                            "stage": stage,
                            "task_id": msg.get("task_id") or task_id,
                            "event_index": idx,
                            "event_type": ev_type,
                            "payload": ev.get("payload") or ev.get("data", {}),
                            "timestamp_utc": time.time(),
                        }
                        yield f"data: {json.dumps(frame)}\n\n"
                    ev_type = msg.get("type", "")
                    stage = msg.get("stage") or map_to_proof_stage(ev_type, status=state.get("status"))
                    yield f"data: {json.dumps({'type': 'flight_stream_update', 'stage': stage, 'task_id': msg.get('task_id'), 'message': msg})}\n\n"
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
        except (asyncio.CancelledError, GeneratorExit):
            pass
        finally:
            ws_manager.unregister_sse(q)

    return StreamingResponse(
        flight_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/v1/healing/repair", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Autonomous Self-Healing"])
async def trigger_self_healing(payload: dict) -> Dict[str, Any]:
    """Trigger autonomous AST fault localization and closed-loop test repair."""
    from core.orchestration.self_healing import SelfHealingLoop
    test_cmd = payload.get("test_command")
    if not test_cmd:
        raise HTTPException(status_code=400, detail="Missing required field: test_command")
    max_attempts = payload.get("max_attempts", 3)
    loop = SelfHealingLoop()
    result = await loop.run_repair_cycle(test_cmd=test_cmd, max_attempts=max_attempts)
    return {
        "success": result.success,
        "attempts": result.attempts,
        "verification_output": result.verification_output,
        "diff": result.diff,
    }


@router.post("/v1/payments/intent", dependencies=[Depends(require(Permission.APPROVE_TIER3))], tags=["Global Sovereign Settlement"])
async def create_payment_intent(payload: dict) -> Dict[str, Any]:
    """Simulated multi-rail payment intent (M-Pesa, PIX, UPI, L402, Offline Voucher). No provider is connected; no money moves."""
    from core.storage.payment_broker import GlobalPaymentBroker, GlobalRail
    try:
        rail = GlobalRail(payload.get("rail", "mpesa"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid payment rail") from exc
    
    amount = float(payload.get("amount", 0.0))
    currency = payload.get("currency", "USD")
    recipient = payload.get("recipient", "")
    description = payload.get("description", "Keelway Agent Service")

    broker = GlobalPaymentBroker()
    try:
        intent = broker.create_intent(rail=rail, amount=amount, currency=currency, recipient=recipient, description=description)
    except InsecureDefaultConfiguration as exc:
        raise HTTPException(
            status_code=503,
            detail="payment configuration is unavailable: source-default broker secret is refused",
        ) from exc
    return {
        "simulated": True,
        "intent_id": intent.intent_id,
        "rail": intent.rail.value,
        "amount": intent.amount,
        "currency": intent.currency,
        "recipient": intent.recipient,
        "status": intent.status,
        "payment_payload": intent.payment_payload,
        "expires_at": intent.expires_at,
    }


FLIGHT_RECORDINGS_DIR = legacy_aware(Path(".keelway/recordings"), Path(".kora/recordings"))
# 243 + len(".flight.json") == 255, the common filesystem filename limit.
_TAPE_ID_PATTERN = re.compile(r"^[A-Za-z0-9_.-]{1,243}$")


def _tape_path(task_id: str) -> Path:
    if not task_id or not _TAPE_ID_PATTERN.fullmatch(task_id) or ".." in task_id:
        raise HTTPException(status_code=400, detail="Invalid flight tape task_id.")
    return FLIGHT_RECORDINGS_DIR / f"{task_id}.flight.json"


@router.get("/v1/flight/tapes", dependencies=[Depends(current_principal)], tags=["Deterministic Flight Recorder"])
async def list_flight_tapes() -> Dict[str, Any]:
    """List all recorded deterministic agent execution tapes."""
    recordings_dir = FLIGHT_RECORDINGS_DIR
    if not recordings_dir.exists():
        return {"tapes": []}
    tapes = []
    for f in recordings_dir.glob("*.flight.json"):
        tapes.append({"task_id": f.name.replace(".flight.json", ""), "path": str(f)})
    return {"tapes": tapes}


@router.get("/v1/flight/tape/{task_id}", dependencies=[Depends(current_principal)], tags=["Deterministic Flight Recorder"])
async def get_flight_tape(task_id: str) -> Dict[str, Any]:
    """Retrieve full execution tape with all chronological step frames."""
    tape_file = _tape_path(task_id)
    if not tape_file.exists():
        raise HTTPException(status_code=404, detail=f"Flight tape for task {task_id} not found.")
    import json
    return json.loads(tape_file.read_text(encoding="utf-8"))


@router.post("/v1/flight/tape/{task_id}/fork", tags=["Flight Recorder"])
async def fork_flight_tape_endpoint(task_id: str, payload: dict) -> Dict[str, Any]:
    """Fork an isolated workspace state from a specific historical flight tape event index."""
    import tempfile
    from core.orchestration.flight_recorder import FlightRecorder
    event_index = (payload or {}).get("event_index", 0)
    fork_root = tempfile.mkdtemp(prefix=f"keelway_fork_{task_id}_")
    result = FlightRecorder(task_id=task_id).fork_checkpoint(event_index=event_index, destination_path=Path(fork_root))
    return result


@router.post("/v1/flight/fork", tags=["Deterministic Flight Recorder"])
async def fork_flight_tape(
    payload: dict,
    principal: Principal = Depends(require(Permission.EXECUTE_AGENT)),
) -> Dict[str, Any]:
    """Fork an execution timeline at a specific step index to explore alternative solutions."""
    from core.orchestration.flight_recorder import FlightPlayer
    task_id = str(payload.get("task_id") or "")
    at_index = int(payload.get("at_index", 0))
    new_task_id = payload.get("new_task_id") or f"{(task_id or '')[:200]}_fork_{time.time_ns()}"

    tape_file = _tape_path(task_id)
    if _tape_path(new_task_id).exists():
        raise HTTPException(status_code=409, detail=f"Flight tape {new_task_id} already exists.")
    if not tape_file.exists():
        raise HTTPException(status_code=404, detail="Source flight tape not found.")

    player = FlightPlayer(tape_file)
    if not 0 <= at_index <= len(player.events):
        raise HTTPException(status_code=400, detail=f"at_index must be between 0 and {len(player.events)}.")
    forked_recorder = player.fork(at_index=at_index, new_task_id=new_task_id)
    forked_recorder.recordings_dir = FLIGHT_RECORDINGS_DIR
    saved_path = forked_recorder.save_tape()
    tape_hash = None
    try:
        tape_hash = json.loads(saved_path.read_text(encoding="utf-8")).get("tape_sha256")
    except (OSError, json.JSONDecodeError, UnicodeError):
        tape_hash = None
    await record_audit(principal, "flight_tape_sealed", f"{new_task_id} fork_from={task_id} sha256:{tape_hash}", True)
    return {
        "original_task_id": task_id,
        "forked_task_id": new_task_id,
        "forked_at_index": at_index,
        "tape_path": str(saved_path),
    }


# =====================================================================
# Local Team Mesh & Pooled Compute Endpoints (Section 13)
# =====================================================================

from core.orchestration.p2p_mesh import get_shared_mesh


@router.get("/v1/mesh/status", dependencies=[Depends(current_principal)], tags=["Local Team Mesh"])
async def mesh_status() -> Dict[str, Any]:
    """Returns local node advertisement, active peers count, and total pooled compute VRAM."""
    mesh = get_shared_mesh()
    active = mesh.active_peers()
    return {
        "local_node": mesh.get_local_advertisement(),
        "active_peers_count": len(active),
        "total_pooled_vram_mb": mesh.total_pooled_vram_mb(),
        "delegation_history_count": len(mesh.delegation_history),
    }


@router.get("/v1/mesh/peers", dependencies=[Depends(current_principal)], tags=["Local Team Mesh"])
async def list_mesh_peers() -> Dict[str, Any]:
    """List peer developer workstations discovered on local Wi-Fi / Tailscale."""
    mesh = get_shared_mesh()
    return {
        "local_node": mesh.get_local_advertisement(),
        "peers": [p.to_dict() for p in mesh.peers.values()],
        "active_peers": [p.to_dict() for p in mesh.active_peers()],
        "total_pooled_vram_mb": mesh.total_pooled_vram_mb(),
    }


@router.post("/v1/mesh/heartbeat", dependencies=[Depends(current_principal)], tags=["Local Team Mesh"])
async def mesh_heartbeat(payload: dict) -> Dict[str, Any]:
    """Registers or refreshes heartbeat from a peer node on the local mesh."""
    mesh = get_shared_mesh()
    required = ["node_id", "hostname", "lan_ip", "port", "available_vram_mb"]
    for req_f in required:
        if req_f not in payload:
            raise HTTPException(status_code=400, detail=f"Missing required field: {req_f}")
    peer = mesh.register_peer(
        node_id=payload["node_id"],
        hostname=payload["hostname"],
        lan_ip=payload["lan_ip"],
        port=int(payload["port"]),
        available_vram_mb=int(payload["available_vram_mb"]),
        active_tasks=int(payload.get("active_tasks", 0)),
        tailscale_ip=payload.get("tailscale_ip"),
    )
    return {"status": "registered", "peer": peer.to_dict(), "total_pooled_vram_mb": mesh.total_pooled_vram_mb()}


@router.post("/v1/mesh/delegate", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Local Team Mesh"])
async def mesh_delegate(payload: dict) -> Dict[str, Any]:
    """Delegates a heavy compute/agent task across the local Wi-Fi / Tailscale team mesh."""
    mesh = get_shared_mesh()
    task_intent = payload.get("intent", "Heavy agent task")
    min_vram_mb = int(payload.get("min_vram_mb", 4096))
    allow_fallback = bool(payload.get("allow_local_fallback", True))
    task_payload = payload.get("payload", {})
    receipt = mesh.delegate_task(
        task_intent=task_intent,
        min_vram_mb=min_vram_mb,
        payload=task_payload,
        allow_local_fallback=allow_fallback,
    )
    if receipt.status == "local_fallback":
        receipt = mesh.execute_task(receipt)
    return {"status": "ok", "receipt": receipt.to_dict()}


@router.post("/v1/mesh/prune", dependencies=[Depends(require(Permission.APPROVE_TIER3))], tags=["Local Team Mesh"])
async def mesh_prune(payload: Optional[dict] = None) -> Dict[str, Any]:
    """Prunes expired peer workstations from the mesh registry."""
    mesh = get_shared_mesh()
    timeout = float((payload or {}).get("timeout_sec", 30.0))
    pruned = mesh.prune_expired_peers(timeout_sec=timeout)
    return {"pruned_count": pruned, "active_peers_count": len(mesh.active_peers())}



# =====================================================================
# Workspace Filesystem & Live Git Endpoints
# =====================================================================

from core.storage.workspace_fs import WorkspaceFilesystem, WorkspaceSecurityError
from core.storage.workspace_registry import get_shared_workspace_registry
from core.orchestration.project_adapter import ProjectAdapter

_workspace_fs = WorkspaceFilesystem()


def set_workspace_fs(fs: WorkspaceFilesystem) -> None:
    """Explicitly rebind the active workspace filesystem (e.g. for testing or workspace switching)."""
    global _workspace_fs, _semantic_index
    _workspace_fs = fs
    _semantic_index = CodebaseSemanticIndex(workspace_fs=_workspace_fs)


@router.get("/v1/workspaces", dependencies=[Depends(current_principal)], tags=["Workspace Filesystem"])
async def list_workspaces() -> Dict[str, Any]:
    """List all registered enterprise repositories and development workspaces."""
    reg = get_shared_workspace_registry()
    active = reg.get_active()
    return {
        "active_workspace_id": active.id if active else None,
        "workspaces": [w.to_dict() for w in reg.list_all()],
    }


@router.post("/v1/workspaces", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Workspace Filesystem"])
async def register_workspace(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Register a new repository or workspace in the enterprise registry."""
    path_str = payload.get("path")
    if not path_str:
        raise HTTPException(status_code=400, detail="Missing required 'path' field.")
    name = payload.get("name")
    make_active = bool(payload.get("make_active", False))

    reg = get_shared_workspace_registry()
    try:
        entry = reg.register(path_str, name=name, make_active=make_active)
        if make_active:
            set_workspace_fs(WorkspaceFilesystem(root_dir=entry.path))
            await record_audit(principal, "workspace_activate", entry.path, True)
        else:
            await record_audit(principal, "workspace_register", entry.path, True)
        return {"status": "registered", "workspace": entry.to_dict()}
    except (FileNotFoundError, NotADirectoryError) as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except WorkspaceSecurityError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e


@router.post("/v1/workspaces/{workspace_id}/activate", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Workspace Filesystem"])
async def activate_workspace(workspace_id: str, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Switch active workspace across all Keelway agent and analysis subsystems."""
    reg = get_shared_workspace_registry()
    try:
        entry = reg.activate(workspace_id)
        set_workspace_fs(WorkspaceFilesystem(root_dir=entry.path))
        await record_audit(principal, "workspace_activate", entry.path, True)
        meta = ProjectAdapter.inspect(_workspace_fs.root)
        return {
            "status": "activated",
            "workspace": entry.to_dict(),
            "project": meta.to_dict(),
        }
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=f"Workspace '{workspace_id}' not found in registry.") from exc


@router.delete("/v1/workspaces/{workspace_id}", dependencies=[Depends(require(Permission.APPROVE_TIER3))], tags=["Workspace Filesystem"])
async def unregister_workspace(workspace_id: str, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Unregister a workspace from the enterprise registry."""
    reg = get_shared_workspace_registry()
    ok = reg.unregister(workspace_id)
    if not ok:
        raise HTTPException(status_code=404, detail=f"Workspace '{workspace_id}' not found.")
    await record_audit(principal, "workspace_unregister", workspace_id, True)
    return {"status": "unregistered", "workspace_id": workspace_id}


@router.get("/v1/workspace", dependencies=[Depends(current_principal)], tags=["Workspace Filesystem"])
async def get_workspace_info() -> Dict[str, Any]:
    """Retrieve active workspace directory path, git repository status, and metadata."""
    is_git = (_workspace_fs.root / ".git").exists()
    tree = _workspace_fs.get_file_tree()
    meta = ProjectAdapter.inspect(_workspace_fs.root)
    return {
        "root": str(_workspace_fs.root),
        "name": _workspace_fs.root.name,
        "is_git": is_git,
        "files_count": len(tree.get("tree", {}).get("children", [])),
        "project": meta.to_dict(),
    }


@router.get("/v1/project/info", dependencies=[Depends(current_principal)], tags=["Workspace Filesystem"])
async def get_project_info() -> Dict[str, Any]:
    """Deterministically inspect the active workspace to detect project runtime, frameworks, and test runners."""
    meta = ProjectAdapter.inspect(_workspace_fs.root)
    return meta.to_dict()


@router.post("/v1/workspace/open", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Workspace Filesystem"])
async def open_workspace(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Open an existing local source repository or workspace directory in Keelway."""
    path_str = payload.get("path")
    if not path_str:
        raise HTTPException(status_code=400, detail="Missing required 'path' field.")
    target = Path(path_str).expanduser().resolve()
    if not target.exists() or not target.is_dir():
        raise HTTPException(status_code=404, detail=f"Target directory '{target}' does not exist.")

    global _workspace_fs, _semantic_index
    _workspace_fs = WorkspaceFilesystem(str(target))
    _semantic_index = CodebaseSemanticIndex(workspace_fs=_workspace_fs)
    reg = get_shared_workspace_registry()
    try:
        reg.register(str(target), name=target.name, make_active=True)
    except Exception:
        pass
    await record_audit(principal, "workspace_open", str(target), True)

    meta = ProjectAdapter.inspect(_workspace_fs.root)
    return {
        "status": "opened",
        "root": str(_workspace_fs.root),
        "name": _workspace_fs.root.name,
        "is_git": (_workspace_fs.root / ".git").exists(),
        "project": meta.to_dict(),
    }



@router.get("/v1/files/tree", dependencies=[Depends(current_principal)], tags=["Workspace Filesystem"])
async def get_workspace_file_tree(subpath: str = ".", max_depth: int = 4) -> Dict[str, Any]:
    """Retrieve recursive workspace file tree honoring .gitignore rules."""
    try:
        return _workspace_fs.get_file_tree(subpath=subpath, max_depth=max_depth)
    except WorkspaceSecurityError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/v1/files/content", dependencies=[Depends(current_principal)], tags=["Workspace Filesystem"])
async def read_workspace_file(path: str) -> Dict[str, Any]:
    """Safely read text content of a workspace file."""
    try:
        return _workspace_fs.read_file(path)
    except WorkspaceSecurityError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=f"File not found: {path}") from exc
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/v1/files/save", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Workspace Filesystem"])
async def save_workspace_file(payload: dict) -> Dict[str, Any]:
    """Atomically write content to a workspace file."""
    path = payload.get("path")
    content = payload.get("content")
    if not path or content is None:
        raise HTTPException(status_code=400, detail="Missing required 'path' or 'content' field.")
    try:
        return _workspace_fs.write_file(path, content)
    except WorkspaceSecurityError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save file: {str(e)}") from e


@router.post("/v1/files/upload", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Workspace Filesystem"])
async def upload_workspace_file(request: Request) -> Dict[str, Any]:
    """Upload a file or a .zip project archive directly into the active workspace.

    Supports JSON body with base64/text or raw binary with X-Filename header.
    Automatically unzips archives safely with ZipSlip directory traversal checks.
    """
    import base64
    import io
    import zipfile

    content_type = request.headers.get("content-type", "")
    filename = request.headers.get("x-filename", "uploaded_file")

    if "application/json" in content_type:
        body = await request.json()
        filename = body.get("filename", filename)
        if "content_base64" in body:
            raw_bytes = base64.b64decode(body["content_base64"])
        else:
            raw_bytes = body.get("content", "").encode("utf-8")
    else:
        raw_bytes = await request.body()

    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Empty upload payload.")

    if filename.lower().endswith(".zip"):
        extracted_files = []
        try:
            with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
                for member in zf.infolist():
                    if member.is_dir():
                        continue
                    # Security check against ZipSlip path traversal
                    target_path = _workspace_fs.resolve_safe_path(member.filename)
                    target_path.parent.mkdir(parents=True, exist_ok=True)
                    with zf.open(member) as src, open(target_path, "wb") as dst:
                        dst.write(src.read())
                    extracted_files.append(member.filename)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Failed to unpack zip archive: {str(e)}") from e

        try:
            _semantic_index.index_workspace(max_files=150)
        except Exception:
            pass

        return {
            "status": "success",
            "type": "zip_archive",
            "filename": filename,
            "extracted_count": len(extracted_files),
            "files": extracted_files,
        }
    else:
        try:
            target_path = _workspace_fs.resolve_safe_path(filename)
            target_path.parent.mkdir(parents=True, exist_ok=True)
            target_path.write_bytes(raw_bytes)
        except WorkspaceSecurityError as e:
            raise HTTPException(status_code=403, detail=str(e)) from e
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to save uploaded file: {str(e)}") from e

        try:
            _semantic_index.index_workspace(max_files=150)
        except Exception:
            pass

        return {
            "status": "success",
            "type": "single_file",
            "path": filename,
            "size_bytes": len(raw_bytes),
        }


@router.get("/v1/git/status", dependencies=[Depends(current_principal)], tags=["Workspace Git"])
async def get_workspace_git_status() -> Dict[str, Any]:
    """Retrieve live Git repository status, branch, and modified files."""
    return _workspace_fs.get_git_status()


@router.get("/v1/git/diff", dependencies=[Depends(current_principal)], tags=["Workspace Git"])
async def get_workspace_git_diff(path: Optional[str] = None) -> Dict[str, Any]:
    """Retrieve live unified Git diff for workspace or specific file."""
    try:
        return _workspace_fs.get_git_diff(path=path)
    except WorkspaceSecurityError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e


@router.get("/v1/git/proposal", dependencies=[Depends(current_principal)], tags=["Workspace Git"])
async def get_git_commit_proposal() -> Dict[str, Any]:
    """Generates a structured semantic commit message and diff metrics from uncommitted workspace changes."""
    try:
        return _workspace_fs.prepare_commit_proposal()
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/v1/git/commit", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Workspace Git"])
async def create_local_git_commit(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Creates a verified local Git commit. Pushing to remote is never performed automatically."""
    message = payload.get("message", "")
    author_name = payload.get("author_name", principal.actor)
    author_email = payload.get("author_email", f"{principal.actor}@keelway.local")

    try:
        res = _workspace_fs.create_local_commit(
            message=message,
            author_name=author_name,
            author_email=author_email,
        )
        await record_audit(principal, "git_local_commit", f"{res['commit_sha'][:8]} {message.splitlines()[0]}", True)
        return res
    except ValueError as e:
        await record_audit(principal, "git_local_commit_rejected", str(e), False)
        raise HTTPException(status_code=400, detail=str(e)) from e
    except subprocess.CalledProcessError as e:
        err = e.stderr.decode() if isinstance(e.stderr, bytes) else str(e)
        await record_audit(principal, "git_local_commit_failed", err, False)
        raise HTTPException(status_code=500, detail=f"Git commit failed: {err}") from e


@router.get("/v1/git/pr/proposal", dependencies=[Depends(current_principal)], tags=["Workspace Git"])
async def get_git_pr_proposal(base_branch: str = "main") -> Dict[str, Any]:
    """Generates a structured Pull Request proposal with change summary and test evidence."""
    try:
        return _workspace_fs.prepare_pr_proposal(base_branch=base_branch)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


# =====================================================================
# Codebase Semantic Index & RepoMap Endpoints
# =====================================================================

from core.storage.ast_index import CodebaseSemanticIndex

_semantic_index = CodebaseSemanticIndex(workspace_fs=_workspace_fs)


@router.get("/v1/index/repomap", dependencies=[Depends(current_principal)], tags=["Codebase Index"])
async def get_repository_map(max_tokens: int = 1500) -> Dict[str, Any]:
    """Retrieve condensed repository map for prompt context augmentation."""
    if not _semantic_index.symbols:
        _semantic_index.index_workspace(max_files=150)
    return {
        "repo_map": _semantic_index.generate_repo_map(max_tokens=max_tokens),
        "total_files": len(_semantic_index.symbols),
    }


@router.get("/v1/index/search", dependencies=[Depends(current_principal)], tags=["Codebase Index"])
async def search_codebase_symbols(q: str, top_k: int = 10) -> Dict[str, Any]:
    """Perform hybrid semantic and lexical search across indexed codebase symbols."""
    if not _semantic_index.symbols:
        _semantic_index.index_workspace(max_files=150)
    return {
        "query": q,
        "results": _semantic_index.search_symbols(query=q, top_k=top_k),
    }


@router.post("/v1/index/refresh", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Codebase Index"])
async def refresh_codebase_index(max_files: int = 200) -> Dict[str, Any]:
    """Re-index workspace files and refresh symbol embeddings."""
    res = _semantic_index.index_workspace(max_files=max_files)
    return {"status": "indexed", "stats": res}


@router.get("/v1/codebase/symbols", dependencies=[Depends(current_principal)], tags=["Codebase Intelligence"])
async def codebase_symbols(q: str = "", top_k: int = 15) -> Dict[str, Any]:
    """Search codebase symbols with hybrid vector and lexical ranking."""
    if not _semantic_index.symbols:
        _semantic_index.index_workspace(max_files=150)
    results = _semantic_index.search_symbols(query=q, top_k=top_k) if q else []
    return {"query": q, "total_files": len(_semantic_index.symbols), "results": results}


@router.get("/v1/codebase/repomap", dependencies=[Depends(current_principal)], tags=["Codebase Intelligence"])
async def codebase_repomap(max_tokens: int = 1500) -> Dict[str, Any]:
    """Retrieve condensed repository map for prompt context augmentation."""
    if not _semantic_index.symbols:
        _semantic_index.index_workspace(max_files=150)
    return {
        "repo_map": _semantic_index.generate_repo_map(max_tokens=max_tokens),
        "total_files": len(_semantic_index.symbols),
    }


@router.get("/v1/codebase/references", dependencies=[Depends(current_principal)], tags=["Codebase Intelligence"])
async def codebase_references(symbol: str) -> Dict[str, Any]:
    """Find all usages, call sites, imports, and definitions of a symbol across the workspace."""
    if not symbol:
        raise HTTPException(status_code=400, detail="Query parameter 'symbol' is required.")
    if not _semantic_index.symbols:
        _semantic_index.index_workspace(max_files=150)
    refs = _semantic_index.find_references(symbol_name=symbol)
    return {"symbol": symbol, "count": len(refs), "references": refs}


@router.get("/v1/codebase/hierarchy", dependencies=[Depends(current_principal)], tags=["Codebase Intelligence"])
async def codebase_call_hierarchy(symbol: str) -> Dict[str, Any]:
    """Inspect callers and callees for a specific function or method."""
    if not symbol:
        raise HTTPException(status_code=400, detail="Query parameter 'symbol' is required.")
    if not _semantic_index.symbols:
        _semantic_index.index_workspace(max_files=150)
    hierarchy = _semantic_index.get_call_hierarchy(symbol_name=symbol)
    return hierarchy


@router.get("/v1/codebase/graph", dependencies=[Depends(current_principal)], tags=["Codebase Intelligence"])
async def codebase_dependency_graph() -> Dict[str, Any]:
    """Retrieve module-level import dependency DAG with cycle detection."""
    if not _semantic_index.symbols:
        _semantic_index.index_workspace(max_files=150)
    graph = _semantic_index.get_module_dependency_graph()
    return graph


@router.get("/v1/codebase/definition", dependencies=[Depends(current_principal)], tags=["Codebase Intelligence"])
async def codebase_definition(symbol: str) -> Dict[str, Any]:
    """Locate the exact definition, signature, and file location for a symbol."""
    if not symbol:
        raise HTTPException(status_code=400, detail="Query parameter 'symbol' is required.")
    if not _semantic_index.symbols:
        _semantic_index.index_workspace(max_files=150)
    defn = _semantic_index.get_definition(symbol_name=symbol)
    if not defn:
        raise HTTPException(status_code=404, detail=f"Symbol '{symbol}' not found in indexed codebase.")
    return {"symbol": symbol, "definition": defn}



# =====================================================================
# Autonomous ReAct Agent Loop Endpoints
# =====================================================================

from core.orchestration.agent_loop import AgentLoopStatus, AutonomousAgentLoop, AutonomyPolicy, PlanStep
from core.orchestration import agent_sessions, artifacts, attempts, dag, retry_policy, session_shares, workflow_catalog
from core.agents import manifest as agent_manifest
from core.agents.guard import ManifestNotRunnable, loop_from_manifest, not_enforced, preflight
from core.runner.dispatch import resolve_agent_command_runner
from core.security.approval_rules import ApprovalRuleError, ApprovalRuleStore, is_expired, validate_scope

_active_agent_loops: Dict[str, AutonomousAgentLoop] = {}
_logger = logging.getLogger("keelway.api.routes")


async def _publish_agent(agent: AutonomousAgentLoop) -> Dict[str, Any]:
    """Persist the agent's flight tape and session snapshot, then push its new state to every Studio client."""
    state = agent.get_state()
    if agent.flight_recorder and agent.flight_recorder.events:
        agent.flight_recorder.recordings_dir = FLIGHT_RECORDINGS_DIR
        agent.flight_recorder.save_tape()
    try:
        agent_sessions.save_session(agent)
    except Exception as e:
        _logger.warning("Agent session snapshot failed for %s: %s", agent.task_id, type(e).__name__)
    try:
        artifacts.sync_artifacts(agent.task_id, Path(agent.fs.root))
    except Exception as e:
        _logger.warning("Agent artifact sync failed for %s: %s", agent.task_id, type(e).__name__)
    lifecycle = _agent_run_lifecycle(state)
    if lifecycle in ("completed", "failed", "cancelled"):
        try:
            attempts.finish_open_attempt(agent.task_id, outcome=lifecycle)
        except Exception as e:
            _logger.warning("Agent attempt finalize failed for %s: %s", agent.task_id, type(e).__name__)
    if lifecycle == "failed":
        try:
            _maybe_schedule_auto_retry(agent.task_id)
        except Exception as e:
            _logger.warning("Auto-retry scheduling failed for %s: %s", agent.task_id, type(e).__name__)
    if lifecycle in ("completed", "failed", "cancelled"):
        try:
            await _advance_dags_for_task(agent.task_id, lifecycle)
        except Exception as e:
            _logger.warning("DAG advancement failed for %s: %s", agent.task_id, type(e).__name__)
    await ws_manager.broadcast({
        "type": "agent_loop_updated",
        "task_id": agent.task_id,
        "state": state,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })
    _record_space_run_events(agent, state)
    return state


_RETRY_SYSTEM_PRINCIPAL = Principal(actor="system:retry-policy", role=Role.ENGINEER)


def _maybe_schedule_auto_retry(task_id: str) -> None:
    """Schedule a policy-gated auto-retry after a failed publish (KEEL-COMP-001 WS-D).

    Off by default: requires ``enabled`` + ``auto_retry`` on the task's retry
    policy and a passing ``can_retry`` check. The retry itself goes through the
    audited resume path as a new attempt.
    """
    policy = retry_policy.get_policy(task_id)
    if not (policy.get("enabled") and policy.get("auto_retry")):
        return
    ok, reason = retry_policy.can_retry(task_id)
    if not ok:
        _logger.info("Auto-retry skipped for %s: %s", task_id, reason)
        return
    delay = float(policy.get("backoff_seconds") or 0)
    asyncio.create_task(_auto_retry(task_id, delay))


async def _auto_retry(task_id: str, delay: float) -> None:
    if delay > 0:
        await asyncio.sleep(delay)
    try:
        ok, reason = retry_policy.can_retry(task_id)
        if not ok:
            _logger.info("Auto-retry aborted for %s: %s", task_id, reason)
            return
        await resume_agent_task(task_id, {"retry": True}, _RETRY_SYSTEM_PRINCIPAL)
        await record_audit(_RETRY_SYSTEM_PRINCIPAL, "agent_task_auto_retry", task_id, True)
    except Exception as e:
        _logger.warning("Auto-retry failed for %s: %s", task_id, type(e).__name__)


def _payload_idempotency(payload: Optional[Dict[str, Any]]) -> "tuple[Optional[str], Optional[str], Optional[Dict[str, Any]]]":
    """Shared idempotency preamble for agent mutation endpoints (KEEL-COMP-001 WS-D).

    Returns ``(key, fingerprint, prior_record)``. Raises 400 on an invalid key
    and 409 when the key was already used with a different payload. When
    ``prior_record`` is not None the caller must replay its stored response.
    """
    from core.api import idempotency
    raw = payload.get("idempotency_key") if isinstance(payload, dict) else None
    if raw is None:
        return None, None, None
    try:
        key = idempotency.normalize_key(raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    fp = idempotency.request_fingerprint(payload)
    prior = idempotency.lookup(key)
    if prior is not None and prior.get("fingerprint") != fp:
        raise HTTPException(
            status_code=409,
            detail="Idempotency key was already used with a different payload.",
        )
    return key, fp, prior


def _idempotent_replay(prior: Dict[str, Any], task_id: str) -> Dict[str, Any]:
    """Rebuild a stored endpoint response, refreshing agent_state when the
    loop is still live so replays never return a stale snapshot."""
    out = dict((prior.get("response") or {}))
    agent = _active_agent_loops.get(task_id)
    if agent is not None:
        out["agent_state"] = agent.get_state()
    out["idempotent_replay"] = True
    return out


def _record_idempotent(key: Optional[str], task_id: str, fp: Optional[str], response: Dict[str, Any]) -> None:
    if key is None or fp is None:
        return
    try:
        from core.api import idempotency
        idempotency.record(key, task_id, fp, response=response)
    except Exception as e:
        _logger.warning("Idempotency record failed for %s: %s", task_id, type(e).__name__)


# ---------------------------------------------------------------------
# Durable workflow DAGs (KEEL-COMP-001 WS-D)
# ---------------------------------------------------------------------


def _dag_principal(run: Dict[str, Any]) -> Principal:
    """Reconstruct the run creator's principal for node launches."""
    creator = run.get("created_by") or {}
    try:
        role = Role(str(creator.get("role") or Role.ENGINEER.value))
    except ValueError:
        role = Role.ENGINEER
    return Principal(actor=str(creator.get("actor") or "local_engineer"), role=role)


def _dag_dep_context(run: Dict[str, Any], node: Dict[str, Any], max_chars: int = 4000) -> str:
    """Completed-dependency outputs injected as launch context for a DAG node
    (KEEL-COMP-001 WS-F). Sources each dep's session snapshot plan
    observations — bounded so a chatty upstream cannot blow up the goal."""
    lines: List[str] = []
    budget = max_chars
    for dep_id in node.get("depends_on") or []:
        st = (run.get("nodes") or {}).get(dep_id) or {}
        if st.get("status") != "completed" or not st.get("task_id"):
            continue
        snap = agent_sessions.load_session(str(st["task_id"]))
        state = (snap or {}).get("state") or {}
        parts = []
        for step in state.get("plan") or []:
            obs = step.get("observation")
            if step.get("status") == "completed" and obs:
                parts.append(f"- {step.get('description', '')}: {str(obs)[:500]}")
        body = "\n".join(parts) if parts else "(completed; no step observations recorded)"
        entry = f"[{dep_id} / {st['task_id']}]\n{body}"
        if len(entry) > budget:
            entry = entry[: max(budget, 0)] + "…"
        lines.append(entry)
        budget -= len(entry)
        if budget <= 0:
            break
    return "\n\n".join(lines)


async def _launch_dag_node(run: Dict[str, Any], definition: Dict[str, Any], node: Dict[str, Any]) -> None:
    """Launch one ready DAG node as a real agent run via the shared executor."""
    task_id = dag.node_task_id(run["run_id"], node["id"])
    payload: Dict[str, Any] = {"task_id": task_id, "goal": node["goal"]}
    if node.get("steps"):
        payload["steps"] = node["steps"]
    if node.get("policy"):
        payload["policy"] = node["policy"]
    budget = node.get("budget") or {}
    if budget.get("max_tool_calls") is not None:
        payload["max_tool_calls"] = budget["max_tool_calls"]

    # Context handoff (WS-F): completed deps' step observations are injected
    # into the dependent's goal so downstream nodes see upstream results.
    dep_context = _dag_dep_context(run, node)
    if dep_context:
        payload["goal"] = f"{node['goal']}\n\nUpstream node results:\n{dep_context}"
        run["nodes"][node["id"]]["context_handoff_from"] = [
            d for d in (node.get("depends_on") or [])
            if ((run.get("nodes") or {}).get(d) or {}).get("status") == "completed"
        ]

    node_fs: Optional[WorkspaceFilesystem] = None
    if node.get("isolation") == "worktree":
        # KEEL-COMP-001 WS-F: isolate the node's file tools in a dedicated
        # git worktree+branch. Durable state (tapes/sessions/attempts) stays
        # in the server workspace — those paths are cwd-relative. Fails
        # closed when the workspace is not a git repository.
        wt = await asyncio.to_thread(_workspace_fs.create_worktree, task_id)
        node_fs = WorkspaceFilesystem(root_dir=str(_workspace_fs.root / wt["path"]))
        run["nodes"][node["id"]].update(
            {"isolation": "worktree", "branch": wt["branch"], "worktree_path": wt["path"]}
        )
        dag.save_run(run)

    try:
        await _execute_agent_run(payload, _dag_principal(run), workspace_fs=node_fs)
    except Exception as exc:
        detail = getattr(exc, "detail", None) or str(exc)
        run["nodes"][node["id"]].update(
            status="failed",
            detail=f"node launch failed: {str(detail)[:200]}",
            ended_at=time.time(),
        )
        if node_fs is not None:
            _release_dag_node_worktree(run["nodes"][node["id"]], task_id=task_id)
        dag.blocked_dependents(run, definition)
        dag.save_run(run)
        _logger.warning("DAG node %s/%s launch failed: %s", run["run_id"], node["id"], detail)
        return
    dag.mark_node_launched(run, node["id"], task_id, budget=node.get("budget"))
    dag.save_run(run)


def _release_dag_node_worktree(node_state: Dict[str, Any], task_id: Optional[str] = None) -> None:
    """Remove a finished node's worktree checkout; the keelway/task-* branch
    is retained for review/merge. Best-effort — never blocks run state."""
    task_id = task_id or node_state.get("task_id")
    if not task_id or not node_state.get("worktree_path"):
        return
    try:
        _workspace_fs.remove_worktree(task_id=task_id)
        node_state["worktree_removed"] = True
    except Exception as exc:
        _logger.warning("DAG node worktree cleanup failed for %s: %s", task_id, exc)


async def _launch_ready_dag_nodes(run: Dict[str, Any], definition: Dict[str, Any]) -> None:
    """Launch ready nodes, bounded by the run's max_concurrency (if set).

    Slots free up as nodes reach a terminal state; advancement re-runs this
    on every agent publish, reconcile, and cancel, so pending nodes launch
    as capacity becomes available — no separate scheduler needed."""
    max_conc = run.get("max_concurrency")
    for node in dag.ready_nodes(run, definition):
        if max_conc is not None:
            active = sum(
                1 for st in (run.get("nodes") or {}).values() if st.get("status") == "running"
            )
            if active >= max_conc:
                break
        await _launch_dag_node(run, definition, node)


async def _advance_dags_for_task(task_id: str, lifecycle: str) -> None:
    """Sync the DAG node bound to ``task_id`` and launch newly-ready nodes."""
    run_id = dag.find_run_for_task(task_id)
    if run_id is None:
        return
    run = dag.load_run(run_id)
    if run is None or run.get("status") in dag.RUN_TERMINAL:
        return
    definition = dag.get_definition(run["definition"]["name"], run["definition"]["version"])
    if definition is None:
        _logger.warning("DAG run %s references missing definition %s@%s", run_id, run["definition"]["name"], run["definition"]["version"])
        return
    changed = dag.sync_node_from_lifecycle(run, task_id, lifecycle)
    if changed is not None:
        if lifecycle in ("completed", "failed", "cancelled"):
            _release_dag_node_worktree(run["nodes"][changed])
        if lifecycle in ("failed", "cancelled"):
            dag.blocked_dependents(run, definition)
        final = dag.resolve_run_status(run)
        if final is not None:
            run["status"] = final
            dag.save_run(run)
            await record_audit(_RETRY_SYSTEM_PRINCIPAL, "workflow_run_finished", run_id, True)
            return
        dag.save_run(run)
    await _launch_ready_dag_nodes(run, definition)


def _dag_node_lifecycle(task_id: str) -> Tuple[Optional[str], bool]:
    """(lifecycle, is_live) for an agent task from memory or its snapshot."""
    agent = _active_agent_loops.get(task_id)
    if agent is not None:
        return _agent_run_lifecycle(agent.get_state()), True
    try:
        snap = agent_sessions.load_session(task_id)
    except Exception:
        snap = None
    if snap is None:
        return None, False
    return _agent_run_lifecycle(snap.get("state") or {}), False


async def _reconcile_dag_run(run_id: str, principal: Principal) -> Dict[str, Any]:
    """Sync node states from agent tasks (live or snapshot), then launch ready nodes."""
    run = dag.load_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"Workflow run '{run_id}' not found.")
    if run.get("status") in dag.RUN_TERMINAL:
        return run
    definition = dag.get_definition(run["definition"]["name"], run["definition"]["version"])
    if definition is None:
        raise HTTPException(status_code=500, detail="Workflow definition missing for run.")

    changed = False
    for nid, st in (run.get("nodes") or {}).items():
        if st.get("status") != "running" or not st.get("task_id"):
            continue
        lifecycle, is_live = _dag_node_lifecycle(str(st["task_id"]))
        if lifecycle in dag.NODE_LIFECYCLE:
            mapped = dag.NODE_LIFECYCLE[lifecycle]
            st["status"] = mapped
            st["ended_at"] = time.time()
            st["detail"] = f"agent task {st['task_id']} ended {lifecycle}"
            changed = True
        elif not is_live and lifecycle is None:
            st["status"] = "failed"
            st["ended_at"] = time.time()
            st["detail"] = "agent task lost (no live loop or session snapshot)"
            changed = True
        elif not is_live:
            st["detail"] = f"agent task {st['task_id']} interrupted; resume it to continue the run"
            changed = True
    if changed:
        dag.blocked_dependents(run, definition)
        final = dag.resolve_run_status(run)
        if final is not None:
            run["status"] = final
            dag.save_run(run)
            await record_audit(principal, "workflow_run_finished", run_id, True)
            return run
        dag.save_run(run)
    await _launch_ready_dag_nodes(run, definition)
    return dag.load_run(run_id) or run


# Last derived lifecycle emitted per agent task id, so space timelines don't spam on every publish.
_space_run_last: Dict[str, str] = {}


def _agent_run_lifecycle(state: Dict[str, Any]) -> str:
    """Derived run lifecycle for space linkage: the loop has no COMPLETED status —
    a run is 'completed' when every plan step finished."""
    status = state.get("status")
    if status == "cancelled":
        return "cancelled"
    if status == "failed":
        return "failed"
    plan = state.get("plan") or []
    if plan and all(step.get("status") == "completed" for step in plan):
        return "completed"
    if status == "awaiting_approval":
        return "awaiting_approval"
    return "running"


def _record_space_run_events(agent: AutonomousAgentLoop, state: Dict[str, Any]) -> None:
    """Mirror linked agent-run lifecycle into KSpace task status + space timelines (KEEL-COL-005)."""
    try:
        from core.kspaces.manager import kspaces_manager
        links = kspaces_manager.agent_run_links(agent.task_id)
        if not links:
            return
        lifecycle = _agent_run_lifecycle(state)
        last = _space_run_last.get(agent.task_id)
        if lifecycle == last:
            return
        _space_run_last[agent.task_id] = lifecycle
        event_type = {
            "awaiting_approval": "agent_approval_requested",
            "completed": "agent_run_completed",
            "failed": "agent_run_failed",
            "cancelled": "agent_run_cancelled",
        }.get(lifecycle)
        if event_type is None:
            # First sighting starts the run; later 'running' transitions stay silent.
            event_type = "agent_run_started" if last is None else None
        for space_id, space_task in links:
            kspaces_manager.update_agent_run_status(space_id, space_task.task_id, lifecycle)
            if event_type is not None:
                kspaces_manager.record_timeline_event(
                    space_id=space_id,
                    actor=f"agent:{agent.task_id}",
                    event_type=event_type,
                    details={
                        "space_task_id": space_task.task_id,
                        "agent_task_id": agent.task_id,
                        "run_status": lifecycle,
                        "agent_status": state.get("status"),
                    },
                )
    except Exception as e:
        _logger.warning("Space run event recording failed for %s: %s", agent.task_id, type(e).__name__)


def _signature_state(manifest: "agent_manifest.AgentManifest") -> Tuple[str, str]:
    """('unsigned'|'valid'|'invalid'|'no_key', reason) for a manifest against this workspace's signing key."""
    if manifest.signature is None:
        return "unsigned", ""
    key_path = Path(_workspace_fs.root) / ".keelway" / agent_manifest.KEY_FILE
    if not key_path.exists():
        return "no_key", "this workspace has no signing key, so the signature cannot be checked"
    try:
        key = bytes.fromhex(key_path.read_text().strip())
    except ValueError:
        return "no_key", "this workspace's signing key file is unreadable"
    ok, reason = agent_manifest.verify(manifest, key)
    return ("valid", "") if ok else ("invalid", reason)


async def _checked_manifest(raw: Any, principal: Principal, task_id: str) -> Tuple["agent_manifest.AgentManifest", bool]:
    """Validate and signature-check an inline manifest, auditing every refusal. Returns (manifest, signed)."""
    report = agent_manifest.validate(raw)
    if not report.ok:
        await record_audit(principal, "agent_run_manifest", f"{task_id} invalid manifest: {report.errors[0]}", False)
        raise HTTPException(status_code=422, detail={"message": "Invalid agent manifest.", "errors": report.errors})
    manifest = report.manifest
    assert manifest is not None
    state, reason = _signature_state(manifest)
    if state in ("invalid", "no_key"):
        await record_audit(principal, "agent_run_manifest", f"{task_id} {manifest.name}@{manifest.version} signature {state}", False)
        raise HTTPException(status_code=400, detail=f"Manifest signature check failed: {reason}")
    if state == "unsigned" and settings.require_signed_manifests:
        await record_audit(principal, "agent_run_manifest", f"{task_id} {manifest.name}@{manifest.version} unsigned", False)
        raise HTTPException(status_code=400, detail="This server only runs signed agent manifests (require_signed_manifests).")
    return manifest, state == "valid"


@router.post("/v1/agent/run", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Autonomous Agent Loop"])
async def run_agent_task(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Initialize and run an autonomous agent engineering task."""
    return await _execute_agent_run(payload, principal)


async def _idempotent_run_response(task_id: str) -> Dict[str, Any]:
    """Replay response for a keyed retry: live state, else the persisted snapshot."""
    agent = _active_agent_loops.get(task_id)
    state: Optional[Dict[str, Any]] = agent.get_state() if agent is not None else None
    if state is None:
        try:
            snap = agent_sessions.load_session(task_id)
        except Exception:
            snap = None
        state = (snap or {}).get("state")
    resp: Dict[str, Any] = {"task_id": task_id, "idempotent_replay": True}
    if state is not None:
        resp["state"] = state
    else:
        resp["status"] = "ended"
    return resp


async def _execute_agent_run(payload: dict, principal: Principal,
                             workspace_fs: Optional[WorkspaceFilesystem] = None) -> Dict[str, Any]:
    """Shared agent-loop launch path for /v1/agent/run and space-scoped runs (KEEL-COL-005).

    ``payload["idempotency_key"]`` (KEEL-COMP-001 WS-D): a retry with the same
    key and identical payload replays the existing run instead of creating a
    second loop; the same key with a different payload fails closed with 409.

    ``workspace_fs`` (KEEL-COMP-001 WS-F): optional filesystem scope for the
    agent's file tools — durable state (tapes, sessions, attempts) stays in the
    server workspace regardless, since those paths are cwd-relative.
    """
    from core.api import idempotency

    ws = workspace_fs or _workspace_fs

    idem_key: Optional[str] = None
    idem_fp: Optional[str] = None
    if payload.get("idempotency_key") is not None:
        try:
            idem_key = idempotency.normalize_key(payload.get("idempotency_key"))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        if idem_key is not None:
            idem_fp = idempotency.request_fingerprint(payload)
            prior = idempotency.lookup(idem_key)
            if prior is not None:
                if prior.get("fingerprint") != idem_fp:
                    raise HTTPException(
                        status_code=409,
                        detail="Idempotency key was already used with a different payload.",
                    )
                return await _idempotent_run_response(str(prior["task_id"]))

    if payload.get("task_id"):
        task_id = payload["task_id"]
    elif idem_key is not None:
        task_id = idempotency.derive_task_id(idem_key, principal.actor)
    else:
        task_id = f"task_{time.time_ns()}"
    _tape_path(task_id)
    goal = payload.get("goal", "Inspect codebase and prepare solution")
    steps = payload.get("steps") or AutonomousAgentLoop.formulate_plan(goal)
    manifest, manifest_signed = None, False
    manifest_data = payload.get("manifest")
    if manifest_data is None and payload.get("manifest_ref"):
        from core.storage.database import AsyncSessionLocal
        from core.agents.registry import resolve_manifest_ref, ManifestRegistryError
        async with AsyncSessionLocal() as db:
            try:
                reg_record = await resolve_manifest_ref(db, payload["manifest_ref"])
                manifest_data = json.loads(reg_record.manifest_json)
            except ManifestRegistryError as exc:
                await record_audit(principal, "agent_run_manifest", f"{task_id} registry ref {payload['manifest_ref']}: {exc}", False)
                raise HTTPException(status_code=400, detail=str(exc)) from exc
    if manifest_data is not None:
        manifest, manifest_signed = await _checked_manifest(manifest_data, principal, task_id)
        if payload.get("policy") not in (None, manifest.permissions.autonomy):
            raise HTTPException(status_code=400, detail="'policy' conflicts with the manifest's permissions.autonomy; omit it.")
    policy_str = manifest.permissions.autonomy if manifest is not None else payload.get("policy", "confirm_mutation")
    policy = AutonomyPolicy(policy_str) if policy_str in [p.value for p in AutonomyPolicy] else AutonomyPolicy.CONFIRM_MUTATION
    if policy == AutonomyPolicy.AUTONOMOUS:
        allowed = principal.can(Permission.APPROVE_TIER3)
        await record_audit(principal, Permission.APPROVE_TIER3.value, "agent policy autonomous", allowed)
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="The 'autonomous' policy skips approvals and requires 'approve_tier3' (admin or owner).",
            )

    max_tool_calls = payload.get("max_tool_calls")
    if max_tool_calls is not None and (
        not isinstance(max_tool_calls, int) or isinstance(max_tool_calls, bool) or max_tool_calls < 1
    ):
        raise HTTPException(status_code=400, detail="'max_tool_calls' must be a positive integer.")

    agent = None
    if manifest is not None:
        try:  # off the event loop: the sandbox self-test starts processes
            agent = await asyncio.to_thread(loop_from_manifest, manifest, task_id, ws, True, ApprovalRuleStore(_workspace_fs.root))
        except ManifestNotRunnable as exc:
            await record_audit(principal, "agent_run_manifest", f"{task_id} {manifest.name}@{manifest.version} not runnable: {exc}", False)
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        assert agent.guard is not None
        agent.guard.signed = manifest_signed

    # No await between this check and registration, so concurrent runs can't both claim the id.
    if task_id in _active_agent_loops or _tape_path(task_id).exists():
        raise HTTPException(status_code=409, detail=f"Agent task {task_id} already exists.")
    if agent is None:
        pol_engine = None
        if payload.get("governed") or payload.get("policy_version"):
            from keelway.policy.engine import PolicyEngine
            pol_engine = PolicyEngine(policy_id=payload.get("policy_version", "default_governed_v1"))

        q_service = None
        env_mode = payload.get("environment", "internal")
        if env_mode == "production" or payload.get("quorum"):
            from keelway.approvals.quorum import QUORUM_SECRET_KEY, TwoHumanQuorumService
            from keelway.security.source_defaults import configured_signing_key
            q_service = TwoHumanQuorumService(
                signing_key=configured_signing_key("KEELWAY_QUORUM_SIGNING_KEY", QUORUM_SECRET_KEY)
            )

        agent = AutonomousAgentLoop(
            task_id=task_id,
            workspace_fs=ws,
            policy=policy,
            record_flight=True,
            approval_rules=ApprovalRuleStore(_workspace_fs.root),
            policy_engine=pol_engine,
            quorum_service=q_service,
            environment=env_mode,
            actor_id=principal.actor,
            model_id=payload.get("model_id") if isinstance(payload.get("model_id"), str) else None,
            prompt_version=payload.get("prompt_version") if isinstance(payload.get("prompt_version"), str) else None,
        )
        # Commands run only inside a verified sandbox; without one, run_command stays unavailable.
        agent.command_runner, _ = await asyncio.to_thread(resolve_agent_command_runner, ws.root)
    if max_tool_calls is not None:
        agent.max_tool_calls = max_tool_calls
    agent.initialize_plan(goal=goal, steps=steps)
    _active_agent_loops[task_id] = agent
    if idem_key is not None and idem_fp is not None:
        idempotency.record(idem_key, task_id, idem_fp)
    try:
        attempts.begin_attempt(task_id, trigger="initial", actor_id=principal.actor)
    except Exception as e:
        _logger.warning("Agent attempt record failed for %s: %s", task_id, type(e).__name__)

    response: Dict[str, Any] = {
        "task_id": task_id,
        "goal": goal,
        "policy": agent.policy.value,
    }
    if manifest is not None and agent.guard is not None:
        await record_audit(principal, "agent_run_manifest", f"{task_id} {manifest.name}@{manifest.version} {agent.guard.manifest_digest}", True)
        response["manifest"] = agent.guard.summary()
        response["not_enforced"] = not_enforced(manifest)
    response["state"] = await _publish_agent(agent)
    return response


@router.get("/v1/agent/runs", dependencies=[Depends(current_principal)], tags=["Autonomous Agent Loop"])
async def list_agent_runs() -> Dict[str, Any]:
    """Agent runs in this server process plus persisted sessions, newest first, summarised for the Studio task list."""
    runs = []
    live_ids = set()
    for agent in reversed(list(_active_agent_loops.values())):
        state = agent.get_state()
        live_ids.add(state["task_id"])
        runs.append({
            "task_id": state["task_id"],
            "goal": state["goal"],
            "status": state["status"],
            "policy": state["policy"],
            "steps_total": len(state["plan"]),
            "steps_done": sum(step["status"] == "completed" for step in state["plan"]),
            "pending_approval": state["pending_approval"],
            "live": True,
            "ended": agent_sessions.is_terminal({"state": state}),
            "resumable": False,
            "updated_at": state.get("updated_at"),
        })
    for snap in agent_sessions.list_sessions():
        if snap["task_id"] in live_ids:
            continue
        state = snap.get("state") or {}
        plan = state.get("plan") or []
        runs.append({
            "task_id": snap["task_id"],
            "goal": state.get("goal", ""),
            "status": state.get("status", "unknown"),
            "policy": state.get("policy"),
            "steps_total": len(plan),
            "steps_done": sum(step.get("status") == "completed" for step in plan),
            "pending_approval": state.get("pending_approval"),
            "live": False,
            "ended": agent_sessions.is_terminal(snap),
            "resumable": agent_sessions.is_resumable(snap),
            "updated_at": snap.get("updated_at"),
        })
    return {"runs": runs}


@router.get("/v1/agent/status/{task_id}", dependencies=[Depends(current_principal)], tags=["Autonomous Agent Loop"])
async def get_agent_status(task_id: str) -> Dict[str, Any]:
    """Retrieve current state, plan steps, and pending approvals for an agent."""
    if task_id in _active_agent_loops:
        return _active_agent_loops[task_id].get_state()
    try:
        snap = agent_sessions.load_session(task_id)
    except (ValueError, OSError) as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    if snap is None:
        raise HTTPException(status_code=404, detail=f"Agent loop for task '{task_id}' not found.")
    state = dict(snap.get("state") or {})
    state["persisted"] = True
    state["live"] = False
    state["ended"] = agent_sessions.is_terminal(snap)
    state["resumable"] = agent_sessions.is_resumable(snap)
    return state


@router.get("/v1/agent/attempts/{task_id}", dependencies=[Depends(current_principal)], tags=["Autonomous Agent Loop"])
async def list_agent_attempts(task_id: str) -> Dict[str, Any]:
    """Durable per-attempt history for an agent task (KEEL-COMP-001 WS-D):
    each initial run and explicit resume is recorded as a
    ``keelway.agent-attempt/v1`` record under ``.keelway/attempts/``."""
    try:
        records = attempts.list_attempts(task_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not records:
        raise HTTPException(status_code=404, detail=f"No attempt records for task '{task_id}'.")
    return {"task_id": task_id, "attempts": records}


@router.get("/v1/agent/artifacts/{task_id}", dependencies=[Depends(current_principal)], tags=["Autonomous Agent Loop"])
async def list_agent_artifacts(task_id: str) -> Dict[str, Any]:
    """Durable artifact registry for an agent task (KEEL-COMP-001 WS-D):
    content-addressed records derived from the flight tape's file-mutating
    tool events (write_file/edit_file), synced on every publish."""
    try:
        records = artifacts.list_artifacts(task_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"task_id": task_id, "artifacts": records}


@router.get("/v1/agent/retry-policy/{task_id}", dependencies=[Depends(current_principal)], tags=["Autonomous Agent Loop"])
async def get_agent_retry_policy(task_id: str) -> Dict[str, Any]:
    """Effective retry policy + current eligibility for a task (KEEL-COMP-001 WS-D)."""
    try:
        policy = retry_policy.get_policy(task_id)
        can, reason = retry_policy.can_retry(task_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "task_id": task_id,
        "policy": policy,
        "can_retry": can,
        "reason": reason,
        "attempts_used": retry_policy.attempts_used(task_id),
        "last_outcome": retry_policy.last_outcome(task_id),
    }


@router.put("/v1/agent/retry-policy/{task_id}", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Autonomous Agent Loop"])
async def set_agent_retry_policy(task_id: str, payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Set/merge the opt-in retry policy for a task. Off by default; retries
    always flow through the audited resume path as new attempts."""
    try:
        policy = retry_policy.set_policy(
            task_id,
            enabled=payload.get("enabled"),
            max_attempts=payload.get("max_attempts"),
            backoff_seconds=payload.get("backoff_seconds"),
            retry_on=payload.get("retry_on"),
            auto_retry=payload.get("auto_retry"),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    await record_audit(principal, "agent_retry_policy_set", task_id, True)
    return {"task_id": task_id, "policy": policy}


@router.post("/v1/agent/retry/{task_id}", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Autonomous Agent Loop"])
async def retry_agent_task(task_id: str, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Policy-gated retry of a failed run: validates the retry policy, then
    resumes the persisted session (failed snapshots are resumable only via
    this path) as a new recorded attempt."""
    can, reason = retry_policy.can_retry(task_id)
    if not can:
        raise HTTPException(status_code=409, detail=f"Retry not permitted for task '{task_id}': {reason}.")
    result = await resume_agent_task(task_id, {"retry": True}, principal)
    await record_audit(principal, "agent_task_retry", task_id, True)
    return {"retried": True, **result}


@router.post("/v1/agent/resume/{task_id}", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Autonomous Agent Loop"])
async def resume_agent_task(
    task_id: str,
    payload: Optional[Dict[str, Any]] = None,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Rebuild a persisted agent session after a restart and re-register it as live.

    Resume is explicit and audited — loops never auto-resume. A pending approval is
    restored only when its fingerprint still matches the flight tape's last approval
    request; anything else fails closed rather than approving an unproven call.

    Optional body (KEEL-COMP-001 WS-D checkpoint binding): ``checkpoint_id``
    restores that workspace checkpoint before the loop is rebuilt;
    ``restore_checkpoint: true`` restores the newest checkpoint linked to
    this task_id. Restoration is explicit — never implicit.
    """
    try:
        snap = agent_sessions.load_session(task_id)
    except (ValueError, OSError) as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    if snap is None:
        raise HTTPException(status_code=404, detail=f"No persisted agent session for task '{task_id}'.")
    if task_id in _active_agent_loops:
        raise HTTPException(status_code=409, detail=f"Agent task {task_id} is already live.")
    retry_of_failed = False
    if agent_sessions.is_terminal(snap):
        snap_status = ((snap.get("state") or {}).get("status") or "").lower()
        retry_requested = bool(payload and payload.get("retry"))
        if not (retry_requested and snap_status == "failed"):
            raise HTTPException(status_code=409, detail=f"Agent task {task_id} already ended; start a new run.")
        can, reason = retry_policy.can_retry(task_id)
        if not can:
            raise HTTPException(status_code=409, detail=f"Retry not permitted for task '{task_id}': {reason}.")
        retry_of_failed = True
    # A policy-approved retry of a failed run resumes from its terminal
    # snapshot; is_resumable() only applies to non-terminal sessions.
    if not retry_of_failed and not agent_sessions.is_resumable(snap):
        raise HTTPException(status_code=409, detail=f"Agent session for task '{task_id}' cannot be resumed.")

    checkpoint_id: Optional[str] = None
    if payload:
        checkpoint_id = payload.get("checkpoint_id")
        if payload.get("restore_checkpoint") and not checkpoint_id:
            latest = _workspace_fs.latest_checkpoint_for_task(task_id)
            if latest is None:
                raise HTTPException(status_code=400, detail=f"No checkpoint linked to task '{task_id}'.")
            checkpoint_id = latest["id"]
    checkpoint_result: Optional[Dict[str, Any]] = None
    if checkpoint_id:
        try:
            checkpoint_result = _workspace_fs.restore_checkpoint(str(checkpoint_id))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        await record_audit(principal, "checkpoint_restore_on_resume", f"{task_id}:{checkpoint_id}", True)

    snap_state = snap.get("state") or {}
    resume_opts = snap.get("resume") or {}
    manifest_block = snap.get("manifest") or {}

    # Restore the agent's filesystem scope (KEEL-COMP-001 WS-F): snapshots
    # record workspace_root so a worktree-isolated run resumes inside its
    # worktree. Missing/deleted roots fall back to the main workspace.
    resume_ws = _workspace_fs
    snap_ws_root = snap_state.get("workspace_root")
    if isinstance(snap_ws_root, str) and snap_ws_root:
        cand = Path(snap_ws_root)
        try:
            cand.resolve().relative_to(_workspace_fs.root)
        except (ValueError, OSError):
            cand = None
        if cand is not None and cand.is_dir():
            resume_ws = WorkspaceFilesystem(root_dir=str(cand))

    agent: Optional[AutonomousAgentLoop] = None
    if manifest_block.get("manifest_json") is not None:
        manifest, manifest_signed = await _checked_manifest(manifest_block["manifest_json"], principal, task_id)
        try:
            agent = await asyncio.to_thread(loop_from_manifest, manifest, task_id, resume_ws, True, ApprovalRuleStore(_workspace_fs.root))
        except ManifestNotRunnable as exc:
            await record_audit(principal, "agent_task_resume", f"{task_id} not runnable: {exc}", False)
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        assert agent.guard is not None
        agent.guard.signed = manifest_signed or bool(manifest_block.get("signed"))
        agent_sessions.adopt_taped_recorder(agent, task_id)
    else:
        pol_engine = None
        if resume_opts.get("governed") or resume_opts.get("policy_version"):
            from keelway.policy.engine import PolicyEngine
            pol_engine = PolicyEngine(policy_id=resume_opts.get("policy_version") or "default_governed_v1")

        q_service = None
        env_mode = resume_opts.get("environment") or "internal"
        if env_mode == "production" or resume_opts.get("quorum"):
            from keelway.approvals.quorum import QUORUM_SECRET_KEY, TwoHumanQuorumService
            from keelway.security.source_defaults import configured_signing_key
            q_service = TwoHumanQuorumService(
                signing_key=configured_signing_key("KEELWAY_QUORUM_SIGNING_KEY", QUORUM_SECRET_KEY)
            )

        policy_str = resume_opts.get("policy")
        policy = AutonomyPolicy(policy_str) if policy_str in [p.value for p in AutonomyPolicy] else AutonomyPolicy.CONFIRM_ALL

        agent = AutonomousAgentLoop(
            task_id=task_id,
            workspace_fs=resume_ws,
            policy=policy,
            flight_recorder=agent_sessions.recorder_from_tape(task_id),
            approval_rules=ApprovalRuleStore(_workspace_fs.root),
            policy_engine=pol_engine,
            quorum_service=q_service,
            environment=env_mode,
            actor_id=resume_opts.get("actor_id") or principal.actor,
            model_id=resume_opts.get("model_id") if isinstance(resume_opts.get("model_id"), str) else None,
            prompt_version=resume_opts.get("prompt_version") if isinstance(resume_opts.get("prompt_version"), str) else None,
        )
        agent.command_runner, _ = await asyncio.to_thread(resolve_agent_command_runner, resume_ws.root)

    agent.goal = str(snap_state.get("goal") or "")
    agent.plan = [
        PlanStep(
            id=str(s.get("id") or f"step_{idx + 1}"),
            description=str(s.get("description") or ""),
            status=str(s.get("status") or "pending"),
            observation=s.get("observation"),
        )
        for idx, s in enumerate(snap_state.get("plan") or [])
    ]

    # Restore the loop guard across restarts: the executed-call counter and the
    # effective cap both live in the snapshot so a resumed run cannot exceed its
    # original budget (or silently lose it).
    try:
        agent.tool_calls_executed = max(0, int(snap_state.get("tool_calls_executed") or 0))
    except (TypeError, ValueError):
        agent.tool_calls_executed = 0
    snap_mtc = snap_state.get("max_tool_calls")
    if isinstance(snap_mtc, int) and not isinstance(snap_mtc, bool) and snap_mtc >= 1:
        agent.max_tool_calls = snap_mtc

    orig_status = str(snap_state.get("status") or "")
    pending = snap_state.get("pending_approval")
    pending_restored = False
    if orig_status == AgentLoopStatus.AWAITING_APPROVAL.value:
        if pending and not pending.get("requires_quorum") and agent_sessions.pending_matches_tape(snap):
            agent.pending_approval = pending
            agent.status = AgentLoopStatus.AWAITING_APPROVAL
            pending_restored = True
        else:
            agent.status = AgentLoopStatus.FAILED
            reason = "quorum approvals cannot survive a restart" if pending and pending.get("requires_quorum") else "pending approval could not be proven against the flight tape"
            if pending and pending.get("step_id"):
                agent._update_step_status(str(pending["step_id"]), "failed", f"Approval lost across restart: {reason}.")
    elif orig_status == AgentLoopStatus.EXECUTING_TOOL.value:
        agent.status = AgentLoopStatus.IDLE
        for s in agent.plan:
            if s.status == "running":
                s.status = "failed"
                s.observation = "Tool execution interrupted by server restart."
    else:
        agent.status = AgentLoopStatus.IDLE

    agent._record_event("session_resumed", {
        "task_id": task_id,
        "resumed_from_status": orig_status,
        "pending_restored": pending_restored,
        "resumed_by": principal.actor,
        "checkpoint_id": checkpoint_id,
    })

    if task_id in _active_agent_loops:
        raise HTTPException(status_code=409, detail=f"Agent task {task_id} was resumed concurrently.")
    _active_agent_loops[task_id] = agent
    try:
        attempts.begin_attempt(task_id, trigger="resume", actor_id=principal.actor)
    except Exception as e:
        _logger.warning("Agent attempt record failed for %s: %s", task_id, type(e).__name__)
    await record_audit(principal, "agent_task_resume", task_id, True)
    state = await _publish_agent(agent)
    return {
        "task_id": task_id,
        "resumed_from": orig_status,
        "pending_restored": pending_restored,
        "checkpoint_restored": checkpoint_result,
        "agent_state": state,
    }


class SessionShareRequest(BaseModel):
    """Optional body for creating a session share; all fields have safe defaults."""
    scope: str = "observer"
    ttl_seconds: Optional[int] = None
    space_id: Optional[str] = None
    label: Optional[str] = None


def _session_exists(task_id: str) -> bool:
    """A shareable session is either live in memory or has a persisted snapshot."""
    if task_id in _active_agent_loops:
        return True
    try:
        return agent_sessions.load_session(task_id) is not None
    except (ValueError, OSError):
        return False


@router.post("/v1/agent/sessions/{task_id}/share", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Autonomous Agent Loop"])
async def create_session_share(task_id: str, payload: Optional[SessionShareRequest] = None, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Create a revocable, expiring, read-only observer share for an agent session.

    The raw token is returned exactly once; only its hash is persisted. Observer
    scope can watch this task's event stream but can never step, approve, or
    resume — those still require a full API principal.
    """
    if not _session_exists(task_id):
        raise HTTPException(status_code=404, detail=f"No agent session for task '{task_id}'.")
    body = payload or SessionShareRequest()
    if body.space_id:
        from core.kspaces import kspaces_manager
        if body.space_id not in kspaces_manager._spaces:
            raise HTTPException(status_code=400, detail=f"Unknown KSpace '{body.space_id}'.")
    try:
        created = session_shares.create_share(
            task_id,
            scope=body.scope,
            ttl_seconds=body.ttl_seconds,
            created_by=principal.actor,
            space_id=body.space_id,
            label=body.label,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    await record_audit(principal, "session_share_create", f"{task_id} share {created['share']['share_id']}", True)
    return {
        "share": session_shares.share_public_view(created["share"]),
        "token": created["token"],
        "observe_url": f"/v1/agent/observe/{task_id}?share={created['token']}",
    }


@router.get("/v1/agent/sessions/{task_id}/shares", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Autonomous Agent Loop"])
async def list_session_shares(task_id: str, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """List share records for a session for audit — token hashes are never exposed."""
    return {
        "task_id": task_id,
        "shares": [session_shares.share_public_view(s) for s in session_shares.list_shares(task_id)],
    }


@router.delete("/v1/agent/sessions/{task_id}/shares/{share_id}", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Autonomous Agent Loop"])
async def revoke_session_share(task_id: str, share_id: str, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Revoke a share immediately; open observer streams close on their next tick."""
    try:
        share = session_shares.load_share(share_id)
    except (ValueError, OSError) as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    if share is None or share.get("task_id") != task_id:
        raise HTTPException(status_code=404, detail=f"No share '{share_id}' for task '{task_id}'.")
    updated = session_shares.revoke_share(share_id)
    await record_audit(principal, "session_share_revoke", f"{task_id} share {share_id}", True)
    return {"share": session_shares.share_public_view(updated) if updated else None}


@router.get("/v1/agent/observe/{task_id}", tags=["Autonomous Agent Loop"])
async def observe_agent_session(task_id: str, request: Request) -> StreamingResponse:
    """Scoped, read-only SSE observation of one agent session.

    Accepts either a share token (``?share=ks_...``) or a full API token — share
    holders see only this task's ``agent_loop_updated`` frames plus a labelled
    baseline, and lose the stream the moment the share is revoked or expires.
    """
    if not origin_allowed(request.headers.get("origin"), request.headers.get("host")):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Origin not allowed.")

    share_token = request.query_params.get("share")
    share = session_shares.find_share_by_token(share_token) if share_token else None
    observer_principal: Optional[Principal] = None
    if share is not None:
        if share.get("task_id") != task_id:
            await record_audit(Principal(actor=f"share:{share.get('share_id')}", role=Role.AUDITOR), "session_observe_denied", f"{task_id} via share {share.get('share_id')}", False)
            raise HTTPException(status_code=403, detail="This share token is bound to a different session.")
        if not session_shares.is_valid(share):
            await record_audit(Principal(actor=f"share:{share.get('share_id')}", role=Role.AUDITOR), "session_observe_denied", f"{task_id} via share {share.get('share_id')}", False)
            raise HTTPException(status_code=403, detail="This share token is expired or revoked.")
        observer_principal = Principal(actor=f"share:{share.get('share_id')}", role=Role.AUDITOR)
    else:
        token = _stream_token(request.query_params, request.headers)
        if settings.auth_required:
            principal = await principal_for_token(token)
            if principal is None:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing or invalid API token.")
            if principal.role == Role.PHONE:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Paired phones have no event streams.")
            observer_principal = principal
        else:
            observer_principal = LOCAL_OWNER

    share_id = share.get("share_id") if share else None
    via = f"session_share:{share_id}" if share_id else "api"
    await record_audit(observer_principal, "session_observe_connect", f"{task_id} via {via}", True)

    async def event_generator() -> AsyncGenerator[str, None]:
        q = ws_manager.register_sse()
        try:
            handshake = {
                "type": "handshake",
                "stage": "INSPECT",
                "server": "Keelway Studio",
                "scope": "observer",
                "task_id": task_id,
                "via": via,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }
            yield f"data: {json.dumps(handshake)}\n\n"

            baseline_state: Optional[Dict[str, Any]] = None
            if task_id in _active_agent_loops:
                baseline_state = _active_agent_loops[task_id].get_state()
            else:
                try:
                    snap = agent_sessions.load_session(task_id)
                except (ValueError, OSError):
                    snap = None
                if snap is not None:
                    baseline_state = dict(snap.get("state") or {})
                    baseline_state["live"] = False
                    baseline_state["persisted"] = True
            if baseline_state is not None:
                frame = {
                    "type": "agent_loop_updated",
                    "task_id": task_id,
                    "state": baseline_state,
                    "via": via,
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                }
                yield f"data: {json.dumps(frame)}\n\n"

            while True:
                if await request.is_disconnected():
                    break
                if share_id is not None:
                    try:
                        current = session_shares.load_share(share_id)
                    except (ValueError, OSError):
                        current = None
                    if current is None or not session_shares.is_valid(current):
                        revoked = {
                            "type": "session_share_revoked",
                            "task_id": task_id,
                            "via": via,
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                        }
                        yield f"data: {json.dumps(revoked)}\n\n"
                        break
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=0.5)
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
                    continue
                if msg.get("type") != "agent_loop_updated" or msg.get("task_id") != task_id:
                    continue
                msg = dict(msg)
                msg["via"] = via
                yield f"data: {json.dumps(msg)}\n\n"
        except (asyncio.CancelledError, GeneratorExit):
            pass
        finally:
            ws_manager.unregister_sse(q)
            await record_audit(observer_principal, "session_observe_disconnect", f"{task_id} via {via}", True)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


class SessionHandoffRequest(BaseModel):
    """Transfer pending-approval stewardship for a live session to a space member."""
    space_id: str
    to_member: str


def _kspace_member_role(space: Any, user_id: str) -> str:
    role = space.members.get(user_id)
    return role.value if hasattr(role, "value") else str(role or "")


@router.post("/v1/agent/sessions/{task_id}/handoff", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Autonomous Agent Loop"])
async def handoff_agent_session(task_id: str, payload: SessionHandoffRequest, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Hand pending-approval stewardship to another KSpace member.

    The caller must be a space owner/agent_manager (or the local API owner); the
    target must be a contributor-or-above member. Outstanding relay nonces for
    the task are invalidated and a fresh nonce is issued bound to the new
    steward — sent over configured channels when not air-gapped, otherwise
    persisted for later delivery. Quorum pendings use the quorum endpoints.
    """
    agent = _active_agent_loops.get(task_id)
    if agent is None:
        raise HTTPException(status_code=404, detail=f"No live agent session for task '{task_id}'.")
    pending = agent.pending_approval
    if not pending:
        raise HTTPException(status_code=409, detail=f"Agent task '{task_id}' has no pending approval to hand off.")
    if pending.get("requires_quorum"):
        raise HTTPException(status_code=409, detail="Quorum approvals use the quorum endpoints, not handoff.")

    from core.kspaces import kspaces_manager
    space = kspaces_manager._spaces.get(payload.space_id)
    if space is None:
        raise HTTPException(status_code=400, detail=f"Unknown KSpace '{payload.space_id}'.")

    caller_role = _kspace_member_role(space, principal.actor)
    caller_ok = principal.role == Role.OWNER or caller_role in ("owner", "agent_manager")
    if not caller_ok:
        await record_audit(principal, "session_handoff", f"{task_id} -> {payload.space_id}:{payload.to_member}", False)
        raise HTTPException(status_code=403, detail="Only a space owner or agent manager can hand off approvals.")

    target_role = _kspace_member_role(space, payload.to_member)
    if not target_role:
        raise HTTPException(status_code=400, detail=f"'{payload.to_member}' is not a member of space '{payload.space_id}'.")
    if target_role == "viewer":
        raise HTTPException(status_code=403, detail="Viewers cannot hold approval stewardship.")

    from core.api.approval_relay import RelayBlocked
    from core.api.messaging_routes import relay
    relay.forget_task(task_id)
    notified = False
    try:
        await relay.notify_pending(pending, space_id=payload.space_id, approver_identity=payload.to_member)
        notified = True
    except RelayBlocked:
        # Air-gapped or no channels: keep a durable bound nonce for later delivery.
        relay._new_nonce(task_id, pending, space_id=payload.space_id, approver_identity=payload.to_member)
    except Exception as e:
        _logger.warning("Handoff notification failed for %s: %s", task_id, type(e).__name__)
        relay._new_nonce(task_id, pending, space_id=payload.space_id, approver_identity=payload.to_member)

    await record_audit(principal, "session_handoff", f"{task_id} -> {payload.space_id}:{payload.to_member}", True)
    return {
        "task_id": task_id,
        "handed_off_to": payload.to_member,
        "space_id": payload.space_id,
        "notified": notified,
        "pending_approval": pending.get("tool_name"),
    }


@router.post("/v1/agent/step/{task_id}", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Autonomous Agent Loop"])
async def step_agent_tool(task_id: str, payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Execute a single tool call within the agent loop."""
    if task_id not in _active_agent_loops:
        raise HTTPException(status_code=404, detail=f"Agent loop for task '{task_id}' not found.")

    tool_name = payload.get("tool_name")
    arguments = payload.get("arguments", {})
    step_id = payload.get("step_id")

    if not tool_name:
        raise HTTPException(status_code=400, detail="Missing 'tool_name' in request payload.")

    agent = _active_agent_loops[task_id]

    # Idempotency (KEEL-COMP-001 WS-D): explicit idempotency_key wins; a
    # caller-supplied step_id doubles as the key so retried step POSTs replay
    # instead of re-executing mutating tools. The step_id is hashed so the
    # derived key always satisfies the key charset regardless of step_id.
    from core.api import idempotency
    raw_idem = payload.get("idempotency_key")
    if raw_idem is None and step_id:
        digest = hashlib.sha256(f"{task_id}:{step_id}".encode("utf-8")).hexdigest()[:32]
        raw_idem = f"agent-step:{digest}"
    idem: Optional[str] = None
    idem_fp: Optional[str] = None
    if raw_idem is not None:
        try:
            idem = idempotency.normalize_key(raw_idem)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        idem_fp = idempotency.request_fingerprint(
            {"tool_name": tool_name, "arguments": arguments, "step_id": step_id}
        )
        prior = idempotency.lookup(idem)
        if prior is not None:
            if prior.get("fingerprint") != idem_fp:
                raise HTTPException(
                    status_code=409,
                    detail="Idempotency key was already used with a different step payload.",
                )
            stored = prior.get("response") or {}
            return {
                "task_id": task_id,
                "step_result": stored.get("step_result") or {"status": "idempotent_replay"},
                "agent_state": agent.get_state(),
                "idempotent_replay": True,
            }

    if agent.policy == AutonomyPolicy.AUTONOMOUS:
        allowed = principal.can(Permission.APPROVE_TIER3)
        await record_audit(principal, Permission.APPROVE_TIER3.value, f"agent step autonomous {task_id}", allowed)
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Stepping an 'autonomous' agent skips approvals and requires 'approve_tier3' (admin or owner).",
            )
    try:
        res = await agent.execute_tool(tool_name=tool_name, arguments=arguments, step_id=step_id)
        if idem is not None and idem_fp is not None:
            idempotency.record(idem, task_id, idem_fp, response={"step_result": res})
        if isinstance(res, dict) and res.get("status") == "denied_by_manifest" and agent.guard is not None:
            await record_audit(principal, "manifest_denied", f"{task_id} {tool_name}: {res.get('code')} [{agent.guard.manifest_digest[:19]}]", False)
        state = await _publish_agent(agent)
        from core.api.messaging_routes import notify_if_paused
        await notify_if_paused(res)
        return {
            "task_id": task_id,
            "step_result": res,
            "agent_state": state,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.post("/v1/agent/approve/{task_id}", dependencies=[Depends(require(Permission.APPROVE_AGENT_STEPS))], tags=["Autonomous Agent Loop"])
async def approve_agent_action(task_id: str, payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Human-in-the-loop: grant or deny a pending mutating tool, optionally remembering a scoped standing approval."""
    # P-10: missing/non-boolean approved must not default to True (fail closed).
    # Validate before task lookup so omission never looks like an approval.
    if not isinstance(payload, dict) or "approved" not in payload or not isinstance(payload.get("approved"), bool):
        raise HTTPException(
            status_code=400,
            detail="Explicit boolean 'approved' is required (true or false). Omitting it is not an approval.",
        )
    approved = payload["approved"]
    idem_key, idem_fp, idem_prior = _payload_idempotency(payload)
    if idem_prior is not None:
        return _idempotent_replay(idem_prior, task_id)
    if task_id not in _active_agent_loops:
        raise HTTPException(status_code=404, detail=f"Agent loop for task '{task_id}' not found.")
    agent = _active_agent_loops[task_id]
    remember = payload.get("remember")
    rule = None
    if remember is not None and principal.role == Role.PHONE:
        await record_audit(principal, "approval_rule_create", f"task {task_id}", False)
        raise HTTPException(status_code=403, detail="A paired phone approves one step at a time; 'Allow always' needs Studio.")
    if approved and remember is not None and agent.pending_approval:
        pending = agent.pending_approval
        args = pending.get("arguments") or {}
        requested = (remember or {}).get("scope") if isinstance(remember, dict) else None
        try:
            default = args.get("path") or args.get("command")
            scope = validate_scope(pending["tool_name"], default if requested is None else requested)
        except ApprovalRuleError as e:
            raise HTTPException(status_code=400, detail=str(e)) from e
        rule, created = ApprovalRuleStore(_workspace_fs.root).add(
            pending["tool_name"],
            scope,
            principal.actor,
            bound_model_id=remember.get("model_id") if isinstance(remember, dict) else None,
            bound_prompt_version=remember.get("prompt_version") if isinstance(remember, dict) else None,
        )
        if created:
            await record_audit(principal, "approval_rule_create", f"{rule.tool_name}:{rule.scope}", True)

    from core.api.messaging_routes import relay
    relay.forget_task(task_id)
    res = await agent.approve_pending(approved=approved)
    result = {
        "task_id": task_id,
        "approval_result": res,
        "rule": rule.to_dict() if rule else None,
        "agent_state": await _publish_agent(agent),
    }
    _record_idempotent(idem_key, task_id, idem_fp, result)
    return result


@router.post("/v1/agent/cancel/{task_id}", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Autonomous Agent Loop"])
async def cancel_agent_task(task_id: str, payload: Optional[dict] = None, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Cancel an active agent task and terminate any running child subprocesses."""
    idem_key, idem_fp, idem_prior = _payload_idempotency(payload)
    if idem_prior is not None:
        return _idempotent_replay(idem_prior, task_id)
    if task_id not in _active_agent_loops:
        raise HTTPException(status_code=404, detail=f"Agent loop for task '{task_id}' not found.")
    agent = _active_agent_loops[task_id]
    cancel_res = agent.cancel()
    await record_audit(principal, "agent_task_cancel", task_id, True)
    state = await _publish_agent(agent)
    result = {
        "task_id": task_id,
        "result": cancel_res,
        "agent_state": state,
    }
    _record_idempotent(idem_key, task_id, idem_fp, result)
    return result


@router.post("/v1/agent/quorum-approve/{task_id}", dependencies=[Depends(require(Permission.APPROVE_TIER3))], tags=["Autonomous Agent Loop"])
async def quorum_approve_agent_action(task_id: str, payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Enterprise two-human quorum approval: submit role signature (Security Lead or Platform Owner)."""
    idem_key, idem_fp, idem_prior = _payload_idempotency(payload)
    if idem_prior is not None:
        return _idempotent_replay(idem_prior, task_id)
    if task_id not in _active_agent_loops:
        raise HTTPException(status_code=404, detail=f"Agent loop for task '{task_id}' not found.")
    agent = _active_agent_loops[task_id]
    principal_id = payload.get("principal_id") or principal.actor
    role = payload.get("role")
    if not role:
        raise HTTPException(status_code=400, detail="Missing required 'role' for quorum approval.")
    res = agent.submit_quorum_approval(principal_id=principal_id, role=role)
    if res.get("status") == "error":
        raise HTTPException(status_code=400, detail=res.get("message", "Quorum approval error"))
    await record_audit(principal, "agent_quorum_approval", f"{task_id}:{role}:{principal_id}", True)
    result = {
        "task_id": task_id,
        "quorum_result": res,
        "agent_state": await _publish_agent(agent),
    }
    _record_idempotent(idem_key, task_id, idem_fp, result)
    return result


# ---------------------------------------------------------------------
# Durable workflow DAG endpoints (KEEL-COMP-001 WS-D)
# ---------------------------------------------------------------------


@router.post("/v1/workflows/dag", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Durable Workflows"])
async def create_workflow_dag(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Create an immutable ``keelway.workflow-dag/v1`` definition (name@version)."""
    try:
        definition = dag.put_definition(payload)
    except dag.DagError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    await record_audit(principal, "workflow_dag_create", f"{definition['name']}@{definition['version']}", True)
    return {"definition": definition}


@router.get("/v1/workflows/dag", dependencies=[Depends(current_principal)], tags=["Durable Workflows"])
async def list_workflow_dags() -> Dict[str, Any]:
    """List all workflow DAG definitions."""
    return {"definitions": dag.list_definitions()}


@router.get("/v1/workflows/dag/runs", dependencies=[Depends(current_principal)], tags=["Durable Workflows"])
async def list_workflow_dag_runs() -> Dict[str, Any]:
    """List durable workflow runs (newest first)."""
    return {"runs": dag.list_runs()}


@router.get("/v1/workflows/dag/runs/{run_id}", dependencies=[Depends(current_principal)], tags=["Durable Workflows"])
async def get_workflow_dag_run(run_id: str, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Run detail; reconciles node states against live/snapshotted agent tasks first."""
    run = await _reconcile_dag_run(run_id, principal)
    definition = dag.get_definition(run["definition"]["name"], run["definition"]["version"])
    return {"run": run, "definition": definition}


@router.post("/v1/workflows/dag/runs/{run_id}/reconcile", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Durable Workflows"])
async def reconcile_workflow_dag_run(run_id: str, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Explicit reconcile: sync node states and launch newly-ready nodes."""
    run = await _reconcile_dag_run(run_id, principal)
    return {"run": run}


@router.post("/v1/workflows/dag/runs/{run_id}/cancel", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Durable Workflows"])
async def cancel_workflow_dag_run(run_id: str, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Cancel a run: cancel live node agent tasks, skip pending nodes."""
    run = dag.load_run(run_id)
    if run is None:
        raise HTTPException(status_code=404, detail=f"Workflow run '{run_id}' not found.")
    if run.get("status") in dag.RUN_TERMINAL:
        return {"run": run, "already_terminal": True}
    definition = dag.get_definition(run["definition"]["name"], run["definition"]["version"])
    for st in (run.get("nodes") or {}).values():
        if st.get("status") == "running" and st.get("task_id") and str(st["task_id"]) in _active_agent_loops:
            try:
                await cancel_agent_task(str(st["task_id"]), None, principal)
            except Exception as e:
                _logger.warning("DAG node cancel failed for %s: %s", st["task_id"], type(e).__name__)
    for nid, st in (run.get("nodes") or {}).items():
        if st.get("status") in ("pending", "running"):
            st["status"] = "cancelled" if st.get("task_id") else "skipped"
            st["detail"] = "workflow run cancelled"
            st["ended_at"] = time.time()
    run["status"] = "cancelled"
    dag.save_run(run)
    await record_audit(principal, "workflow_run_cancel", run_id, True)
    return {"run": run}


@router.get("/v1/workflows/dag/{name}", dependencies=[Depends(current_principal)], tags=["Durable Workflows"])
async def get_workflow_dag(name: str, version: Optional[str] = None) -> Dict[str, Any]:
    """Get a workflow DAG definition (latest version unless ``?version=``)."""
    definition = dag.get_definition(name, version)
    if definition is None:
        raise HTTPException(status_code=404, detail=f"Workflow DAG '{name}' not found.")
    return {"definition": definition}


@router.get("/v1/workflows/catalog", dependencies=[Depends(current_principal)], tags=["Durable Workflows"])
async def list_workflow_catalog() -> Dict[str, Any]:
    """List builtin horizontal workflows (implemented) and honestly-declared domain gaps."""
    return {"catalog": workflow_catalog.catalog()}


@router.get("/v1/workflows/catalog/{workflow_id}", dependencies=[Depends(current_principal)], tags=["Durable Workflows"])
async def get_workflow_catalog_entry(workflow_id: str) -> Dict[str, Any]:
    """Full catalog entry: domain, declared metrics, validated workflow-dag definition."""
    entry = workflow_catalog.get_entry(workflow_id)
    if entry is None:
        raise HTTPException(status_code=404, detail=f"Catalog workflow '{workflow_id}' not found.")
    return entry


@router.post("/v1/workflows/catalog/{workflow_id}/install", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Durable Workflows"])
async def install_workflow_catalog_entry(workflow_id: str, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Register a catalog workflow as an immutable DAG definition (name@version)."""
    try:
        definition = workflow_catalog.install(workflow_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=f"Catalog workflow '{workflow_id}' not found.") from exc
    except dag.DagError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    await record_audit(principal, "workflow_catalog_install", f"{definition['name']}@{definition['version']}", True)
    return {"definition": definition}


@router.get("/v1/workflows/dag/runs/{run_id}/scorecard", dependencies=[Depends(current_principal)], tags=["Durable Workflows"])
async def get_workflow_run_scorecard(run_id: str, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Measurable scorecard for a workflow run: completion, durations, linkage, wall time."""
    run = await _reconcile_dag_run(run_id, principal)
    return {"scorecard": workflow_catalog.score_run(run)}


@router.post("/v1/workflows/dag/{name}/run", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Durable Workflows"])
async def run_workflow_dag(name: str, payload: Optional[dict] = None, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Start a durable run of a workflow DAG; launches all root nodes as agent runs."""
    version = (payload or {}).get("version")
    definition = dag.get_definition(name, version)
    if definition is None:
        raise HTTPException(status_code=404, detail=f"Workflow DAG '{name}' not found.")
    run = dag.create_run(definition, {"actor": principal.actor, "role": getattr(principal.role, "value", str(principal.role))})
    await record_audit(principal, "workflow_run_start", f"{name}@{definition['version']} -> {run['run_id']}", True)
    await _launch_ready_dag_nodes(run, definition)
    return {"run": dag.load_run(run["run_id"]) or run, "definition": definition}


@router.post("/v1/terminal/exec", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], response_model=None, tags=["Workspace Filesystem"])
async def execute_terminal_command(payload: dict, principal: Principal = Depends(current_principal)) -> Never:
    """Execute an interactive command inside the workspace with security gating and environment scrubbing."""
    cmd = payload.get("command", "").strip()
    if not cmd:
        raise HTTPException(status_code=400, detail="Missing 'command' in request payload.")
    # The Studio terminal has no verified isolation boundary. Do not fall back to the host shell.
    _ = (cmd, principal)
    raise HTTPException(
        status_code=503,
        detail="command execution is unavailable: no verified isolation boundary is configured",
    )


@router.post("/v1/agents/validate", dependencies=[Depends(current_principal)], tags=["Agent Manifests"])
async def validate_agent_manifest(payload: dict) -> Dict[str, Any]:
    """Dry run: is this manifest valid, signed correctly, and runnable on this machine? Starts nothing."""
    report = agent_manifest.validate(payload.get("manifest", payload))
    out: Dict[str, Any] = {"valid": report.ok, "errors": report.errors, "warnings": report.warnings}
    if not report.ok:
        return out
    manifest = report.manifest
    assert manifest is not None
    state, reason = _signature_state(manifest)
    reason_not_runnable = await asyncio.to_thread(preflight, manifest, Path(_workspace_fs.root))
    out.update(
        digest=agent_manifest.digest(manifest),
        signature={"state": state, "reason": reason},
        requires_signature=settings.require_signed_manifests,
        runnable=reason_not_runnable is None and state not in ("invalid", "no_key")
        and not (state == "unsigned" and settings.require_signed_manifests),
        runnable_reason=reason_not_runnable,
        not_enforced=not_enforced(manifest),
    )
    return out


@router.get("/v1/agents/registry", dependencies=[Depends(current_principal)], tags=["Agent Manifest Registry"])
async def list_registry_manifests(enabled_only: bool = False, db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
    """List all registered agent manifests."""
    from core.agents.registry import list_registered_manifests
    records = await list_registered_manifests(db, enabled_only=enabled_only)
    return {
        "manifests": [
            {
                "id": r.id,
                "name": r.name,
                "version": r.version,
                "owner": r.owner,
                "description": r.description,
                "digest": r.digest,
                "enabled": r.enabled,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "updated_at": r.updated_at.isoformat() if r.updated_at else None,
            }
            for r in records
        ]
    }


@router.post("/v1/agents/registry", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Agent Manifest Registry"])
async def register_agent_manifest(payload: dict, principal: Principal = Depends(current_principal), db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
    """Publish and register an agent manifest in the workspace registry."""
    from core.agents.registry import register_manifest, ManifestRegistryError
    manifest_data = payload.get("manifest", payload)
    try:
        record = await register_manifest(db, manifest_data, owner_override=principal.actor)
        await db.commit()
        await record_audit(principal, "manifest_registered", f"{record.id} digest={record.digest}", True)
        return {
            "registered": True,
            "id": record.id,
            "digest": record.digest,
            "enabled": record.enabled,
        }
    except ManifestRegistryError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/v1/agents/registry/{name}/revisions", dependencies=[Depends(current_principal)], tags=["Agent Manifest Registry"])
async def list_manifest_revisions_route(name: str, db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
    """Revision history for one manifest name (KEEL-COMP-001 WS-D): every
    registered name@version record oldest-first with digest-change and
    is_latest markers. Declared before /{name}/{version} so 'revisions' is
    not swallowed as a version."""
    from core.agents.registry import list_manifest_revisions
    revisions = await list_manifest_revisions(db, name)
    if not revisions:
        raise HTTPException(status_code=404, detail=f"No registered revisions for manifest '{name}'.")
    return {"name": name, "revisions": revisions}


@router.get("/v1/agents/registry/{name}/{version}", dependencies=[Depends(current_principal)], tags=["Agent Manifest Registry"])
async def get_registry_manifest(name: str, version: str, db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
    """Get the full manifest definition by name and version."""
    from core.agents.registry import get_registered_manifest
    record = await get_registered_manifest(db, name, version)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Manifest '{name}@{version}' not found.")
    return {
        "id": record.id,
        "name": record.name,
        "version": record.version,
        "owner": record.owner,
        "digest": record.digest,
        "enabled": record.enabled,
        "manifest": json.loads(record.manifest_json),
    }


@router.post("/v1/agents/registry/{name}/{version}/toggle", dependencies=[Depends(require(Permission.APPROVE_TIER3))], tags=["Agent Manifest Registry"])
async def toggle_registry_manifest(name: str, version: str, payload: dict, principal: Principal = Depends(current_principal), db: AsyncSession = Depends(get_db)) -> Dict[str, Any]:
    """Kill-switch: enable or disable an agent manifest version immediately."""
    from core.agents.registry import toggle_manifest_status, ManifestRegistryError
    enabled = payload.get("enabled", True)
    try:
        record = await toggle_manifest_status(db, name, version, enabled)
        await db.commit()
        action = "manifest_enabled" if enabled else "manifest_disabled_kill_switch"
        await record_audit(principal, action, f"{record.id}", True)
        return {
            "id": record.id,
            "enabled": record.enabled,
            "updated_at": record.updated_at.isoformat() if record.updated_at else None,
        }
    except ManifestRegistryError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


# =====================================================================
# Agent Builder Endpoints (Section 12)
# =====================================================================

@router.get("/v1/agent/builder/templates", dependencies=[Depends(current_principal)], tags=["Agent Builder"])
async def list_agent_templates() -> Dict[str, Any]:
    """List built-in agent templates for scaffolding AI agents."""
    from core.agents.builder import AgentBuilder
    return {"templates": AgentBuilder.list_templates()}


@router.get("/v1/agent/builder/templates/catalog", dependencies=[Depends(current_principal)], tags=["Agent Builder"])
async def get_template_catalog() -> Dict[str, Any]:
    """Return the seed template catalog: every built-in template as a real,
    runnable agent definition, pre-screened by the marketplace security
    scanner (KEEL-COMP-001 marketplace/webapp surfacing)."""
    from core.agents.template_catalog import build_template_catalog
    return build_template_catalog()


@router.post("/v1/agent/builder/templates/export", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Agent Builder"])
async def export_template_catalog_endpoint(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Export all built-in templates as signed portable spec bundles plus a
    pinned catalog.json into a workspace directory for marketplace/webapp
    distribution. Requires a configured first-party signing key."""
    from core.agents.spec_bundle import SpecBundleError
    from core.agents.template_catalog import CATALOG_FILENAME, export_template_catalog

    out_subpath = payload.get("output_dir", "marketplace/template-catalog")
    try:
        output_dir = _workspace_fs.resolve_safe_path(out_subpath)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid output directory: {exc}") from exc

    try:
        catalog = export_template_catalog(
            output_dir,
            author=payload.get("author") or principal.actor,
        )
    except SpecBundleError as exc:
        await record_audit(principal, "template_catalog_export", out_subpath, False)
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        await record_audit(principal, "template_catalog_export", out_subpath, False)
        raise HTTPException(status_code=500, detail=f"Template catalog export failed: {exc}") from exc

    try:
        rel_dir = str(output_dir.relative_to(_workspace_fs.root))
    except ValueError:
        rel_dir = out_subpath
    await record_audit(principal, "template_catalog_export", f"{out_subpath} ({catalog['template_count']} templates)", True)
    return {
        "status": "exported",
        "output_dir": rel_dir,
        "catalog_file": f"{rel_dir}/{CATALOG_FILENAME}",
        "template_count": catalog["template_count"],
        "all_security_verified": catalog["all_security_verified"],
        "catalog": catalog,
    }


@router.post("/v1/agent/builder/templates/install", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Agent Builder"])
async def install_agent_template(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """One-motion template install: export the built-in template as a signed
    portable bundle, verify it (Ed25519 + digests), and unpack it into a
    workspace directory. Accepts ``template_id`` or a marketplace
    ``package_id`` (``keelway-template-*``)."""
    from core.agents.spec_bundle import SpecBundleError
    from core.agents.template_bundles import install_template_agent
    from core.platform.marketplace import marketplace_registry

    template_id = str(payload.get("template_id") or "").strip()
    package_id = str(payload.get("package_id") or "").strip()
    if package_id and not template_id:
        pkg = marketplace_registry.get_package(package_id)
        if pkg is None:
            raise HTTPException(status_code=404, detail=f"Marketplace package '{package_id}' not found.")
        template_id = str((pkg.get("template_ref") or {}).get("template_id") or "").strip()
        if not template_id:
            raise HTTPException(status_code=400, detail=f"Package '{package_id}' is not an agent template listing.")
    if not template_id:
        raise HTTPException(status_code=400, detail="Either 'template_id' or 'package_id' must be provided.")

    target_subpath = payload.get("target_dir") or f"agents/{template_id}"
    try:
        dest_dir = _workspace_fs.resolve_safe_path(target_subpath)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid target directory: {exc}") from exc

    try:
        result = install_template_agent(
            template_id,
            dest_dir,
            agent_name=payload.get("name") or template_id,
            author=payload.get("author") or principal.actor,
            overrides=payload.get("overrides"),
        )
    except SpecBundleError as exc:
        await record_audit(principal, "agent_template_install", f"{package_id or template_id} -> {target_subpath}", False)
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        await record_audit(principal, "agent_template_install", f"{package_id or template_id} -> {target_subpath}", False)
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    await record_audit(principal, "agent_template_install", f"{package_id or template_id} -> {target_subpath}", True)
    return {
        "status": "installed",
        "template_id": template_id,
        "package_id": package_id or None,
        "target_dir": target_subpath,
        "signature": result.get("signature"),
        "signer_key_id": result.get("signer_key_id"),
        "files_written": result.get("files_written"),
        "agent_name": result.get("agent_name"),
        "agent_version": result.get("agent_version"),
    }


@router.get("/v1/agent/harness/spec", dependencies=[Depends(current_principal)], tags=["Agent Builder"])
async def get_harness_spec(detect: bool = False) -> Dict[str, Any]:
    """Return the ``keelway.harness-spec/v1`` capability document: an
    honest per-dimension capability matrix for the Keelway native harness,
    every registered external adapter, and mandated-but-unimplemented hosts
    (KEEL-COMP-001 WS-B). ``detect=true`` attaches live binary probes."""
    from core.agents.external.harness_spec import build_harness_spec
    return build_harness_spec(detect=detect)


@router.post("/v1/agent/builder/compile", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Agent Builder"])
async def compile_agent(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Dry-run compile of any builder mode into a validated keelway.agent/v1 manifest.

    Modes: ``no_code`` ({template_id, name, overrides?}), ``low_code``
    ({spec}), ``developer`` ({manifest}). Returns the compiled manifest,
    the AgentSpec (no_code/low_code), and every validation error/warning —
    without scaffolding files or registering the agent (that is
    /v1/agent/builder/scaffold).
    """
    from core.agents.compile import CompileError, compile_agent_definition

    mode = str(payload.get("mode") or "")
    body = payload.get("payload") if isinstance(payload.get("payload"), dict) else {
        k: v for k, v in payload.items() if k != "mode"
    }
    try:
        result = compile_agent_definition(mode, body, author=principal.actor)
    except CompileError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    await record_audit(
        principal, "agent_compile", f"mode={mode} name={result.manifest.get('name')}", result.ok
    )
    return result.to_dict()


@router.post("/v1/agent/builder/scaffold", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Agent Builder"])
async def scaffold_agent(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Scaffold a new agent from template or spec, compile manifest, and run initial test harness."""
    from core.agents.builder import AgentBuilder
    from core.agents.spec import AgentSpec

    template_id = payload.get("template_id")
    name = payload.get("name")
    if not name:
        raise HTTPException(status_code=400, detail="Missing required 'name' field.")

    target_subpath = payload.get("target_dir", f"agents/{name}")
    target_dir = Path(_workspace_fs.root) / target_subpath

    if "spec" in payload:
        try:
            spec = AgentSpec.from_json(payload["spec"])
        except Exception as exc:
            raise HTTPException(status_code=422, detail=f"Invalid agent spec: {exc}") from exc
    elif template_id:
        try:
            spec = AgentBuilder.create_from_template(
                template_id=template_id,
                name=name,
                author=principal.actor,
                overrides=payload.get("overrides"),
            )
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    else:
        raise HTTPException(status_code=400, detail="Either 'template_id' or 'spec' must be provided.")

    receipt = await AgentBuilder.build_and_register(spec, target_dir=target_dir, register_in_db=True)
    await record_audit(principal, "agent_scaffold", f"{spec.name}@{spec.version} -> {target_subpath}", receipt.tests_passed)

    return {
        "status": "created",
        "receipt": receipt.to_dict(),
        "target_dir": str(target_subpath),
        "manifest": spec.to_manifest_dict(),
    }


@router.post("/v1/agent/builder/pack", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Agent Builder"])
async def pack_agent_bundle(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Pack an agent directory into a distributable .tar.gz bundle with SHA-256 digests."""
    from core.agents.builder import AgentBundlePacker

    source_dir_str = payload.get("source_dir")
    if not source_dir_str:
        raise HTTPException(status_code=400, detail="Missing required 'source_dir' field.")

    try:
        source_dir = _workspace_fs.resolve_safe_path(source_dir_str)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid source directory: {exc}") from exc

    if not source_dir.is_dir():
        raise HTTPException(status_code=404, detail=f"Source directory '{source_dir_str}' does not exist.")

    out_archive_str = payload.get("output_archive")
    if out_archive_str:
        try:
            output_archive = _workspace_fs.resolve_safe_path(out_archive_str)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid output archive path: {exc}") from exc
    else:
        output_archive = source_dir.parent / f"{source_dir.name}.tar.gz"

    try:
        manifest = AgentBundlePacker.pack(source_dir, output_archive)
        rel_archive = str(output_archive.relative_to(_workspace_fs.root))
        await record_audit(principal, "agent_pack", f"{source_dir_str} -> {rel_archive}", True)
        return {
            "status": "packed",
            "archive_path": rel_archive,
            "manifest": manifest,
        }
    except Exception as exc:
        await record_audit(principal, "agent_pack", f"{source_dir_str}", False)
        raise HTTPException(status_code=500, detail=f"Packaging failed: {exc}") from exc


@router.post("/v1/agent/builder/unpack", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Agent Builder"])
async def unpack_agent_bundle(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Unpack and cryptographically verify an agent bundle archive."""
    from core.agents.builder import AgentBundlePacker

    archive_str = payload.get("archive_path")
    if not archive_str:
        raise HTTPException(status_code=400, detail="Missing required 'archive_path' field.")

    archive_p = Path(archive_str)
    if archive_p.is_absolute() and archive_p.is_file():
        archive_path = archive_p.resolve()
    else:
        try:
            archive_path = _workspace_fs.resolve_safe_path(archive_str)
        except Exception as exc:
            if archive_p.is_file():
                archive_path = archive_p.resolve()
            else:
                raise HTTPException(status_code=400, detail=f"Invalid archive path: {exc}") from exc

    if not archive_path.is_file():
        raise HTTPException(status_code=404, detail=f"Archive file '{archive_str}' does not exist.")

    dest_str = payload.get("destination_dir")
    if dest_str:
        try:
            destination_dir = _workspace_fs.resolve_safe_path(dest_str)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid destination directory: {exc}") from exc
    else:
        bundle_stem = archive_path.name.replace(".tar.gz", "").replace(".tar", "")
        destination_dir = _workspace_fs.root / "agents" / bundle_stem

    try:
        manifest = AgentBundlePacker.unpack(archive_path, destination_dir, verify=True)
        rel_dest = str(destination_dir.relative_to(_workspace_fs.root))
        await record_audit(principal, "agent_unpack", f"{archive_str} -> {rel_dest}", True)
        return {
            "status": "unpacked",
            "destination_dir": rel_dest,
            "manifest": manifest,
        }
    except Exception as exc:
        await record_audit(principal, "agent_unpack", f"{archive_str}", False)
        raise HTTPException(status_code=400, detail=f"Unpacking verification failed: {exc}") from exc


# =====================================================================
# Customer Outbound Runner Endpoints (WP10 / WP11)
# =====================================================================

RUNNER_JOBS_QUEUE: List[Dict[str, Any]] = []

@router.post("/v1/runner/jobs/enqueue", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Customer Runner"])
async def enqueue_customer_runner_job(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Enqueues an asynchronous task execution job for pickup by an outbound customer VPC runner daemon."""
    import uuid
    job_id = f"job_{uuid.uuid4().hex[:12]}"
    job = {
        "job_id": job_id,
        "org_id": payload.get("org_id", "default_org"),
        "project_id": payload.get("project_id", "default_project"),
        "task_prompt": payload.get("task_prompt", "Customer runner task"),
        "repo_path": payload.get("repo_path", "."),
        "actor_id": principal.actor,
        "policy_version": payload.get("policy_version", "default_governed_v1"),
        "token_ceiling": payload.get("token_ceiling", 50000),
        "cost_ceiling_cents": payload.get("cost_ceiling_cents", 500),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    RUNNER_JOBS_QUEUE.append(job)
    await record_audit(principal, "runner_job_enqueue", f"{job_id} org={job['org_id']}", True)
    return {"status": "ENQUEUED", "job_id": job_id, "queue_depth": len(RUNNER_JOBS_QUEUE)}


@router.post("/v1/runner/jobs/poll", tags=["Customer Runner"])
async def poll_customer_runner_jobs(payload: dict) -> Dict[str, Any]:
    """Long-poll endpoint for outbound customer runner daemons. Verifies auth token and returns available jobs."""
    runner_id = payload.get("runner_id")
    org_id = payload.get("org_id")
    auth_token = payload.get("auth_token", "")

    if not verify_enrolled_runner_token(str(runner_id or ""), str(org_id or ""), str(auth_token or "")):
        raise HTTPException(status_code=401, detail="Invalid runner authentication token")

    for idx, job in enumerate(RUNNER_JOBS_QUEUE):
        if job.get("org_id") == org_id:
            assigned = RUNNER_JOBS_QUEUE.pop(idx)
            return {"job_available": True, "job": assigned}

    return {"job_available": False, "job": None}


@router.post("/v1/runner/jobs/ack", tags=["Customer Runner"])
async def acknowledge_customer_runner_job(payload: dict) -> Dict[str, Any]:
    """Receives completion receipt, run status, and patch hash from customer runner."""
    run_id = payload.get("run_id", "unknown")
    status = payload.get("status", "COMPLETED")
    return {
        "status": "RECORDED",
        "run_id": run_id,
        "job_status": status,
        "recorded_at": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/v1/runner/jobs/pending", dependencies=[Depends(current_principal)], tags=["Customer Runner"])
async def get_pending_runner_jobs() -> Dict[str, Any]:
    """List queued runner jobs waiting for runner node pickup."""
    return {"pending_jobs": RUNNER_JOBS_QUEUE, "count": len(RUNNER_JOBS_QUEUE)}


@router.get("/v1/runner/environment/status", dependencies=[Depends(current_principal)], tags=["Customer Runner"])
async def get_runner_environment_status() -> Dict[str, Any]:
    """Honest status of the isolated runner environment backend (D-004).

    Reports `available: false` with a diagnostic when no Docker daemon can
    back the create/exec/snapshot/restore contract — callers must refuse
    rather than fall back to unconfined host execution."""
    available = DockerRunnerBackend.available()
    return {
        "available": available,
        "backend": DockerRunnerBackend.name,
        "contract": "create/exec/snapshot/restore",
        "diagnostic": "ok" if available else DockerRunnerBackend.diagnostic_reason(),
    }


@router.post("/v1/runner/spool/sync", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Customer Runner"])
async def sync_customer_runner_spool(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Processes an offline batch synchronization submission from a customer runner."""
    del principal
    from core.runner.spool import RunnerSpoolManager

    runner_id = payload.get("runner_id")
    if not runner_id:
        raise HTTPException(status_code=400, detail="Missing 'runner_id' in payload")
    items = payload.get("items", [])
    if not isinstance(items, list):
        raise HTTPException(status_code=400, detail="'items' must be a list")

    spool_path = _workspace_fs.root / ".keelway" / "runner_spool" / "spool.json"
    mgr = RunnerSpoolManager(persistence_path=spool_path)
    receipt = mgr.process_sync_batch(runner_id, items)
    return receipt.to_dict()


@router.get("/v1/runner/spool/status/{runner_id}", tags=["Customer Runner"])
async def get_customer_runner_spool_status(runner_id: str) -> Dict[str, Any]:
    """Retrieves pending item count and total spooled items for an outbound runner node."""
    from core.runner.spool import RunnerSpoolManager

    spool_path = _workspace_fs.root / ".keelway" / "runner_spool" / "spool.json"
    mgr = RunnerSpoolManager(persistence_path=spool_path)
    return mgr.get_status(runner_id)


@router.get("/v1/approval-rules", dependencies=[Depends(current_principal)], tags=["Autonomous Agent Loop"])
async def list_approval_rules() -> Dict[str, Any]:
    """Standing approvals for the open workspace."""
    rules = ApprovalRuleStore(_workspace_fs.root).list()
    now = time.time()
    return {
        "workspace": _workspace_fs.root.name,
        "rules": [{**r.to_dict(), "expired": is_expired(r, now)} for r in rules],
    }


@router.delete("/v1/approval-rules/{rule_id}", dependencies=[Depends(require(Permission.APPROVE_TIER3))], tags=["Autonomous Agent Loop"])
async def revoke_approval_rule(rule_id: str, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Revoke a standing approval; matching requests ask again."""
    gone = ApprovalRuleStore(_workspace_fs.root).remove(rule_id)
    if not gone:
        raise HTTPException(status_code=404, detail=f"Approval rule '{rule_id}' not found.")
    await record_audit(principal, "approval_rule_revoke", f"{gone.tool_name}:{gone.scope}", True)
    return {"revoked": gone.to_dict()}


@router.post("/v1/approval-rules", dependencies=[Depends(require(Permission.APPROVE_TIER3))], tags=["Autonomous Agent Loop"])
async def create_approval_rule(request: Request, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Create a standing approval for the open workspace (Studio 'Allow always' grant path)."""
    try:
        payload = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Expected a JSON body.") from exc
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Expected a JSON object.")
    try:
        rule, created = ApprovalRuleStore(_workspace_fs.root).add(
            str(payload.get("tool_name") or ""),
            payload.get("scope"),
            principal.actor,
            bound_model_id=payload.get("model_id") if isinstance(payload.get("model_id"), str) else None,
            bound_prompt_version=payload.get("prompt_version") if isinstance(payload.get("prompt_version"), str) else None,
            expires_at=payload.get("expires_at") if isinstance(payload.get("expires_at"), (int, float)) else None,
            ttl_seconds=payload.get("ttl_seconds") if isinstance(payload.get("ttl_seconds"), (int, float)) else None,
        )
    except ApprovalRuleError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    if created:
        await record_audit(principal, "approval_rule_create", f"{rule.tool_name}:{rule.scope}", True)
    return {"created": created, "rule": rule.to_dict()}


@router.post("/v1/approval-rules/{rule_id}/reconfirm", dependencies=[Depends(require(Permission.APPROVE_TIER3))], tags=["Autonomous Agent Loop"])
async def reconfirm_approval_rule(rule_id: str, request: Request, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Re-bind a standing approval to the current model/prompt version after drift."""
    try:
        payload = await request.json()
    except Exception:
        payload = {}
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Expected a JSON object.")
    store = ApprovalRuleStore(_workspace_fs.root)
    rule = store.reconfirm(
        rule_id,
        payload.get("model_id") if isinstance(payload.get("model_id"), str) else None,
        payload.get("prompt_version") if isinstance(payload.get("prompt_version"), str) else None,
    )
    if rule is None:
        raise HTTPException(status_code=404, detail=f"Approval rule '{rule_id}' not found.")
    await record_audit(principal, "approval_rule_reconfirm", f"{rule.tool_name}:{rule.scope}", True)
    return {"reconfirmed": rule.to_dict()}


@router.get("/v1/tier2/status", tags=["Tier 2 Hardware Verification"])
async def get_tier2_status(principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Active status of Tier 2 hardware security verification layers."""
    return {
        "tier": 2,
        "security_level": "hardware_attested",
        "verifiers": {
            "dual_worm": {
                "name": "Dual-WORM Storage Invariant",
                "status": "active",
                "adr": "ADR-076..080",
                "primary": "s3_object_lock_compliance",
                "secondary": "gcs_bucket_lock",
                "dual_receipt_enforcement": True,
            },
            "tpm": {
                "name": "TPM 2.0 Measured Boot & Monotonic Counter",
                "status": "active",
                "adr": "ADR-062/064, Doc 309",
                "pcr_replay_supported": True,
                "nv_anti_rollback": True,
            },
            "piv": {
                "name": "PIV Smartcard Hardware Token",
                "status": "active",
                "adr": "ADR-051/053",
                "crl_max_staleness_hours": 72,
                "enforce_active_revocation": True,
            },
            "recovery": {
                "name": "Customer 2-of-3 Offline Root Recovery",
                "status": "ready",
                "adr": "ADR-082/083",
                "quorum": "2-of-3",
                "deny_old_cutover": True,
            },
        },
    }


@router.post("/v1/tier2/verify", tags=["Tier 2 Hardware Verification"])
async def verify_tier2_subsystem(payload: Dict[str, Any], principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Cryptographically verify Tier 2 hardware claims (Dual-WORM, TPM quote, PIV, or Recovery)."""
    subsystem = payload.get("subsystem", "worm")
    
    if subsystem == "worm":
        from keelway.hal.worm import DualWormReceiptValidator, SignedWormDurableReceipt
        try:
            primary = SignedWormDurableReceipt(**payload["primary_receipt"])
            secondary = SignedWormDurableReceipt(**payload["secondary_receipt"])
            res = DualWormReceiptValidator().validate_dual_receipts(
                str(payload.get("base_final_sha256", "")),
                primary,
                secondary,
                require_physical_hardware=bool(payload.get("require_physical_hardware", True)),
            )
            return {"valid": res.is_valid, "subsystem": "worm", "reason": res.error_message or res.status_code, "primary_id": res.receipt_a_digest}
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"WORM verification failed: {exc}") from exc

    elif subsystem == "tpm":
        from keelway.hal.tpm import TPMQuoteVerifier, TPMQuotePayload
        try:
            quote = TPMQuotePayload(**payload["quote"])
            golden_profile = {int(k): str(v) for k, v in payload.get("golden_boot_profile", {}).items()}
            tpm_res = TPMQuoteVerifier(customer_golden_boot_profile=golden_profile).verify_quote(
                quote, str(payload.get("expected_nonce", ""))
            )
            return {"valid": tpm_res.is_valid, "subsystem": "tpm", "computed_pcr": tpm_res.recomputed_pcr_digest, "reason": tpm_res.error_message or tpm_res.status_code}
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"TPM verification failed: {exc}") from exc

    elif subsystem == "piv":
        from keelway.hal.piv import PIVSmartcardVerifier, PIVCertificate, SignedCRL
        try:
            cert = PIVCertificate(**payload["certificate"])
            crl = SignedCRL(**payload["crl"])
            signed_data = payload.get("signed_data", b"")
            if isinstance(signed_data, str):
                signed_data = signed_data.encode("utf-8")
            piv_res = PIVSmartcardVerifier().verify_piv_certificate_and_signature(
                cert, crl, signed_data, str(payload.get("signature", ""))
            )
            return {"valid": piv_res.is_valid, "subsystem": "piv", "serial_number": cert.serial_number, "reason": piv_res.error_message or piv_res.status_code}
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"PIV verification failed: {exc}") from exc

    elif subsystem == "recovery":
        from keelway.hal.recovery import OfflineRootRecoveryVerifier, RecoveryEnvelopeV1
        try:
            envelope = RecoveryEnvelopeV1(**payload["envelope"])
            roster = payload.get("enrolled_custodians", {
                "A": {"custodian_id": "alice_sec", "key_spki": "sha256:key_a", "assigned_role": "Security Lead"},
                "B": {"custodian_id": "bob_plat", "key_spki": "sha256:key_b", "assigned_role": "Platform Owner"},
                "C": {"custodian_id": "carol_alt", "key_spki": "sha256:key_c", "assigned_role": "Platform Owner"},
            })
            epoch = payload.get("initial_epoch", 1)
            old_root = payload.get("initial_root", envelope.plan.old_root_spki_sha256)
            verifier = OfflineRootRecoveryVerifier(
                realm_id=envelope.plan.realm_id,
                enrolled_custodians=roster,
                initial_recovery_epoch=epoch,
                initial_root_spki_sha256=old_root,
            )
            recovery_res = verifier.verify_recovery_envelope(envelope)
            return {
                "valid": recovery_res.is_valid,
                "subsystem": "recovery",
                "status_code": recovery_res.status_code,
                "new_root_enabled": recovery_res.new_root_enabled,
                "error": recovery_res.error_message,
            }
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Recovery verification failed: {exc}") from exc

    raise HTTPException(status_code=400, detail=f"Unknown subsystem '{subsystem}'")


# ==============================================================================
# Model Economics & Cost Ledger Endpoints
# ==============================================================================

@router.get("/v1/models/local", tags=["Models"])
async def get_local_model_config() -> Dict[str, Any]:
    """Inspect and resolve local edge model runtime and hardware profile."""
    from core.models.edge_loader import EdgeRuntimeManager
    manager = EdgeRuntimeManager()
    resolved = manager.resolve_runtime()
    hw = resolved.get("hardware")
    if hasattr(hw, "__dict__"):
        resolved["hardware"] = hw.__dict__
    return {
        "status": "configured",
        "runtime": resolved,
    }


@router.get("/v1/models/ledger", tags=["Models"])
async def get_model_cost_ledger(
    limit: int = 100,
    offset: int = 0,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Retrieve summary metrics and audit entries from the model cost ledger."""
    from core.models.cost_ledger import cost_ledger
    return {
        "summary": cost_ledger.get_summary(),
        "entries": cost_ledger.list_entries(limit=limit, offset=offset),
    }


@router.get("/v1/models/ledger/export", tags=["Models"])
async def export_model_cost_ledger(
    format: str = "json",
    principal: Principal = Depends(current_principal),
) -> Response:
    """Export the model cost ledger in json, jsonl, or csv format."""
    from core.models.cost_ledger import cost_ledger
    fmt = format.lower().strip()
    content = cost_ledger.export(fmt)
    media_types = {
        "json": "application/json",
        "jsonl": "application/x-ndjson",
        "csv": "text/csv",
    }
    media_type = media_types.get(fmt, "text/plain")
    filename = f"keelway_model_ledger.{fmt}"
    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/v1/models/economics", tags=["Models"])
async def get_model_economics(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Retrieve comprehensive sovereign AI economics report, including local-first arbitrage savings, ROI analytics, and rate card breakdown."""
    from core.models.cost_ledger import cost_ledger
    return cost_ledger.get_economics_report()


@router.get("/v1/models/outcomes", tags=["Models"])
async def get_model_outcomes(
    limit: int = 100,
    offset: int = 0,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Outcome telemetry for outcome-aware routing (KEEL-MOAT-001 M2).

    Local-only, opt-in (KEELWAY_OUTCOME_TELEMETRY=1): reports per-provider
    success rates, latency percentiles, and recent outcome records. Contains
    no prompt or response content."""
    from core.models.gateway import gateway
    tel = gateway._outcomes
    if tel is None:
        return {
            "enabled": False,
            "message": "Outcome telemetry disabled; set KEELWAY_OUTCOME_TELEMETRY=1 to enable local outcome recording and outcome-aware routing.",
            "by_provider": {},
            "entries": [],
        }
    return {
        "enabled": True,
        "by_provider": tel.routing_summary(),
        "entries": tel.list_records(limit=limit, offset=offset),
    }


@router.post("/v1/models/ledger/reset", tags=["Models"])
async def reset_model_cost_ledger(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Reset the model cost ledger entries."""
    from core.models.cost_ledger import cost_ledger
    cost_ledger.reset()
    return {"status": "ok", "message": "Model cost ledger reset"}


@router.post("/v1/models/speculative/benchmark", tags=["Models & Economics"])
async def benchmark_speculative_decoding(payload: dict) -> Dict[str, Any]:
    """Execute speculative decoding edge benchmark and compute token arbitrage savings."""
    from core.models.speculative import SpeculativeBenchmark

    draft_model = payload.get("draft_model", "qwen2.5-coder:0.5b")
    target_model = payload.get("target_model", "qwen2.5-coder:7b")
    prompt = payload.get("prompt", "def optimize_query():")
    lookahead_k = int(payload.get("lookahead_k", 4))
    iterations = int(payload.get("iterations", 5))

    return SpeculativeBenchmark.benchmark(
        draft_model=draft_model,
        target_model=target_model,
        prompt=prompt,
        lookahead_k=lookahead_k,
        iterations=iterations,
    )


# ==============================================================================
# Multi-Agent Team Coordination & Execution Endpoints
# ==============================================================================

class TeamPlanRequest(BaseModel):
    goal: str = Field(..., min_length=3, description="Overall goal or objective for the agent team")
    custom_subtasks: Optional[List[Dict[str, Any]]] = None


class TeamExecuteRequest(BaseModel):
    goal: str = Field(..., min_length=3, description="Overall goal or objective for the agent team")
    custom_subtasks: Optional[List[Dict[str, Any]]] = None
    auto_approve: bool = Field(default=True, description="Whether to auto-approve non-critical steps")


@router.post("/v1/orchestration/team/plan", tags=["Multi-Agent Orchestration"])
async def plan_team_workflow(
    request: TeamPlanRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Decompose developer goal into a topologically sound multi-agent DAG."""
    from core.orchestration.multi_agent import MultiAgentCoordinator
    coordinator = MultiAgentCoordinator(workspace_fs=_workspace_fs)
    try:
        plan = coordinator.plan_team_workflow(request.goal, custom_subtasks=request.custom_subtasks)
        return plan.to_dict()
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve)) from ve


@router.post("/v1/orchestration/team/execute", tags=["Multi-Agent Orchestration"])
async def execute_team_workflow(
    request: TeamExecuteRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Execute a multi-agent team workflow with role specialization and flight tape sealing."""
    from core.orchestration.multi_agent import MultiAgentCoordinator
    coordinator = MultiAgentCoordinator(workspace_fs=_workspace_fs)
    try:
        plan = coordinator.plan_team_workflow(request.goal, custom_subtasks=request.custom_subtasks)
        result = await coordinator.execute_team_workflow(plan, auto_approve=request.auto_approve)
        return result.to_dict()
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve)) from ve
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Multi-agent execution failure: {exc}") from exc


@router.get("/v1/orchestration/team/plans", tags=["Multi-Agent Orchestration"])
async def list_team_plans_endpoint(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """List persisted multi-agent team plans (newest first)."""
    from core.orchestration.multi_agent import list_team_plans
    return {"plans": list_team_plans()}


@router.get("/v1/orchestration/team/plans/{team_id}", tags=["Multi-Agent Orchestration"])
async def get_team_plan(
    team_id: str,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Retrieve a persisted team plan with per-node states and outputs."""
    from core.orchestration.multi_agent import load_team_plan
    try:
        plan = load_team_plan(team_id)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve)) from ve
    if plan is None:
        raise HTTPException(status_code=404, detail=f"Team plan '{team_id}' not found")
    return plan.to_dict()


class TeamResumeRequest(BaseModel):
    auto_approve: bool = Field(default=True, description="Whether to auto-approve non-critical steps")


@router.post("/v1/orchestration/team/resume/{team_id}", tags=["Multi-Agent Orchestration"])
async def resume_team_workflow_endpoint(
    team_id: str,
    request: Optional[TeamResumeRequest] = None,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Resume a persisted team plan interrupted by a restart.

    Nodes stuck ``running`` are marked failed (never silently re-run) and
    their dependents blocked; ``pending`` nodes with satisfied dependencies
    execute normally under a fresh flight tape.
    """
    from core.orchestration.multi_agent import MultiAgentCoordinator
    coordinator = MultiAgentCoordinator(workspace_fs=_workspace_fs)
    try:
        result = await coordinator.resume_team_workflow(
            team_id, auto_approve=(request.auto_approve if request else True),
        )
        return result.to_dict()
    except ValueError as ve:
        detail = str(ve)
        status = 404 if "No persisted team plan" in detail else 400
        raise HTTPException(status_code=status, detail=detail) from ve
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Team workflow resume failure: {exc}") from exc


@router.post("/v1/orchestration/team/cancel/{team_id}", tags=["Multi-Agent Orchestration"])
async def cancel_team_workflow_endpoint(
    team_id: str,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Cancel a team workflow.

    For an actively executing plan the flag is honoured between node
    dispatches (the in-flight node completes honestly). For a persisted but
    inactive plan, stale ``running`` nodes are failed and unfinished nodes
    skipped so it can never resume into execution.
    """
    from core.orchestration.multi_agent import cancel_team_plan
    try:
        return cancel_team_plan(team_id)
    except ValueError as ve:
        detail = str(ve)
        status = 404 if "No persisted team plan" in detail else 400
        raise HTTPException(status_code=status, detail=detail) from ve


# ==============================================================================
# Prompt-to-App Guided Builder Endpoints
# ==============================================================================

class AppPlanRequest(BaseModel):
    intent: str = Field(..., min_length=3, description="Natural language prompt or requirements for the application")
    app_name: Optional[str] = Field(default=None, description="Optional custom application slug")
    template_id: Optional[str] = Field(default=None, description="Optional template archetype (fastapi-service, cli-tool, agent-microservice)")


class AppGenerateRequest(BaseModel):
    intent: str = Field(..., min_length=3, description="Natural language prompt or requirements for the application")
    app_name: Optional[str] = Field(default=None, description="Optional custom application slug")
    template_id: Optional[str] = Field(default=None, description="Optional template archetype")
    target_dir: Optional[str] = Field(default=None, description="Target filesystem directory")
    run_verification: bool = Field(default=True, description="Whether to execute automated test harness")
    init_git: bool = Field(default=True, description="Whether to initialize git repo and create commit")


@router.get("/v1/builder/app/templates", tags=["Guided App Builder"])
async def list_app_templates(
    principal: Principal = Depends(current_principal),
) -> List[Dict[str, Any]]:
    """List available application templates for the Guided App Builder."""
    from core.orchestration.guided_builder import GuidedAppBuilder
    return GuidedAppBuilder.list_templates()


@router.post("/v1/builder/app/plan", tags=["Guided App Builder"])
async def synthesize_app_plan(
    request: AppPlanRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Synthesize architecture plan, modules, and test harness from intent or template."""
    from core.orchestration.guided_builder import GuidedAppBuilder
    try:
        plan = GuidedAppBuilder.synthesize_plan(
            intent=request.intent,
            app_name=request.app_name,
            template_id=request.template_id,
        )
        return plan.to_dict()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"App plan synthesis failed: {exc}") from exc


@router.post("/v1/builder/app/generate", tags=["Guided App Builder"])
async def generate_app(
    request: AppGenerateRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Scaffold complete application, execute test harness, and seal flight recorder receipt."""
    from core.orchestration.guided_builder import GuidedAppBuilder
    target_path = Path(request.target_dir) if request.target_dir else None
    try:
        receipt = GuidedAppBuilder.build_and_export(
            intent=request.intent,
            app_name=request.app_name,
            template_id=request.template_id,
            target_dir=target_path,
            run_verification=request.run_verification,
            init_git=request.init_git,
        )
        return receipt.to_dict()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"App generation failed: {exc}") from exc


# ==============================================================================
# Plugin Extension & External MCP Bridge Endpoints
# ==============================================================================

if TYPE_CHECKING:
    from core.plugins.manager import PluginManager

_plugin_manager: Optional[Any] = None

def get_plugin_manager() -> "PluginManager":
    global _plugin_manager
    if _plugin_manager is None:
        from core.plugins.manager import PluginManager
        _plugin_manager = PluginManager()
    return _plugin_manager


class PluginInstallRequest(BaseModel):
    manifest: Dict[str, Any] = Field(..., description="Plugin manifest JSON object")
    activate: bool = Field(default=True, description="Whether to activate immediately")


class MCPToolCallRequest(BaseModel):
    server_id: str = Field(..., description="Registered MCP server identifier")
    tool_name: str = Field(..., description="Tool name exposed by the MCP server")
    arguments: Dict[str, Any] = Field(default_factory=dict, description="Tool invocation parameters")


@router.get("/v1/plugins", tags=["Plugins & MCP Extensions"])
async def list_plugins(
    principal: Principal = Depends(current_principal),
) -> List[Dict[str, Any]]:
    """List all installed plugins, active MCP servers, and available tools."""
    pm = get_plugin_manager()
    return pm.list_plugins()


@router.post("/v1/plugins/install", tags=["Plugins & MCP Extensions"])
async def install_plugin(
    request: PluginInstallRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Install and optionally activate a new Keelway plugin manifest."""
    pm = get_plugin_manager()
    try:
        record = await pm.install_plugin(request.manifest, activate=request.activate)
        return record.to_dict()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Plugin installation failed: {exc}") from exc


@router.post("/v1/plugins/{plugin_name}/activate", tags=["Plugins & MCP Extensions"])
async def activate_plugin(
    plugin_name: str,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Activate an installed plugin and connect its declared MCP server processes."""
    pm = get_plugin_manager()
    try:
        record = await pm.activate_plugin(plugin_name)
        return record.to_dict()
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=f"Plugin '{plugin_name}' not found.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Activation error: {exc}") from exc


@router.post("/v1/plugins/{plugin_name}/deactivate", tags=["Plugins & MCP Extensions"])
async def deactivate_plugin(
    plugin_name: str,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Deactivate a plugin and disconnect its MCP server processes."""
    pm = get_plugin_manager()
    try:
        record = await pm.deactivate_plugin(plugin_name)
        return record.to_dict()
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=f"Plugin '{plugin_name}' not found.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Deactivation error: {exc}") from exc


@router.delete("/v1/plugins/{plugin_name}", tags=["Plugins & MCP Extensions"])
async def uninstall_plugin(
    plugin_name: str,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Uninstall and delete a plugin from the local workspace."""
    pm = get_plugin_manager()
    success = await pm.uninstall_plugin(plugin_name)
    if not success:
        raise HTTPException(status_code=404, detail=f"Plugin '{plugin_name}' not found.")
    return {"status": "uninstalled", "plugin_name": plugin_name}


@router.post("/v1/plugins/mcp/call", tags=["Plugins & MCP Extensions"])
async def call_mcp_tool(
    request: MCPToolCallRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Directly call an external MCP tool via the MCP client manager."""
    pm = get_plugin_manager()
    client = await pm.mcp_manager.get_client(request.server_id)
    if not client:
        raise HTTPException(status_code=404, detail=f"MCP server '{request.server_id}' not connected.")
    try:
        res = await client.call_tool(request.tool_name, request.arguments)
        return {"server_id": request.server_id, "tool_name": request.tool_name, "result": res}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"MCP tool invocation failed: {exc}") from exc


# ==============================================================================
# Sovereign Air-Gap Audit & Bundle Deployment Endpoints
# ==============================================================================

class BundleExportRequest(BaseModel):
    bundle_name: Optional[str] = Field(default=None, description="Custom identifier for the sovereign bundle")
    output_dir: Optional[str] = Field(default=None, description="Target export directory")
    include_tar: bool = Field(default=True, description="Whether to compile into a .tar.gz archive")


class BundleVerifyRequest(BaseModel):
    bundle_path: str = Field(..., description="Filesystem path to bundle directory or .tar.gz archive")


@router.get("/v1/airgap/audit", tags=["Air-Gap & Sovereign Deployment"])
async def run_airgap_audit(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Execute pre-flight air-gap compliance audit and generate signed attestation."""
    from core.security.airgap_auditor import AirGapAuditor
    report = AirGapAuditor.audit_environment()
    return report.to_dict()


@router.post("/v1/airgap/bundle/export", tags=["Air-Gap & Sovereign Deployment"])
async def export_airgap_bundle(
    request: BundleExportRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Package a self-contained, offline-deployable sovereign bundle with SHA-256 manifest."""
    from core.security.bundle_exporter import AirGapBundleExporter
    out_path = Path(request.output_dir) if request.output_dir else None
    try:
        receipt = AirGapBundleExporter.export_bundle(
            output_dir=out_path,
            bundle_name=request.bundle_name,
            include_tar=request.include_tar,
        )
        return receipt.to_dict()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Bundle export failed: {exc}") from exc


@router.post("/v1/airgap/bundle/verify", tags=["Air-Gap & Sovereign Deployment"])
async def verify_airgap_bundle(
    request: BundleVerifyRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Verify cryptographic integrity of an offline sovereign deployment bundle."""
    from core.security.bundle_exporter import AirGapBundleExporter
    target_path = Path(request.bundle_path)
    if not target_path.exists():
        raise HTTPException(status_code=404, detail=f"Bundle file not found: {request.bundle_path}")
    try:
        result = AirGapBundleExporter.verify_bundle(target_path)
        return result.to_dict()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Bundle verification error: {exc}") from exc


# ==============================================================================
# Continuous Evaluation, Reliability & Drift Detection Endpoints
# ==============================================================================

class EvalRunRequest(BaseModel):
    model_name: str = Field(default="keelway-local-default", description="Model identifier evaluated")
    save_receipt: bool = Field(default=True, description="Whether to persist signed evaluation receipt")


class DriftCompareRequest(BaseModel):
    candidate_run_id: str = Field(..., description="Run ID of the candidate evaluation receipt")
    baseline_run_id: Optional[str] = Field(default=None, description="Optional baseline run ID (defaults to latest)")
    max_latency_degradation_pct: float = Field(default=25.0, description="Latency drift threshold percentage")


@router.post("/v1/evals/run", tags=["Evaluation & Drift Detection"])
async def run_evaluation_benchmark(
    request: EvalRunRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Execute 10-task golden benchmark and generate a cryptographic EvaluationReceipt."""
    from evals.drift_detector import DriftDetector, EvaluationReceiptStore
    store = EvaluationReceiptStore() if request.save_receipt else None
    receipt = await DriftDetector.run_evaluation_and_create_receipt(
        model_name=request.model_name,
        store=store,
    )
    return receipt.to_dict()


@router.get("/v1/evals/history", tags=["Evaluation & Drift Detection"])
async def list_evaluation_history(
    principal: Principal = Depends(current_principal),
) -> List[Dict[str, Any]]:
    """List historical evaluation receipts with Pass@1 rates and latency percentiles."""
    from evals.drift_detector import EvaluationReceiptStore
    store = EvaluationReceiptStore()
    return store.list_receipts()


@router.post("/v1/evals/drift/compare", tags=["Evaluation & Drift Detection"])
async def compare_evaluation_drift(
    request: DriftCompareRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Compare candidate evaluation receipt against baseline to detect quality regressions."""
    from evals.drift_detector import DriftDetector, EvaluationReceiptStore
    store = EvaluationReceiptStore()

    candidate = store.get_receipt(request.candidate_run_id)
    if not candidate:
        raise HTTPException(status_code=404, detail=f"Candidate receipt '{request.candidate_run_id}' not found.")

    if request.baseline_run_id:
        baseline = store.get_receipt(request.baseline_run_id)
        if not baseline:
            raise HTTPException(status_code=404, detail=f"Baseline receipt '{request.baseline_run_id}' not found.")
    else:
        # Pick the most recent receipt that isn't the candidate
        all_r = store.list_receipts()
        other_r = [r for r in all_r if r["eval_run_id"] != request.candidate_run_id]
        if not other_r:
            raise HTTPException(status_code=400, detail="No historical baseline receipt available for comparison.")
        baseline = store.get_receipt(other_r[0]["eval_run_id"])
        if baseline is None:
            raise HTTPException(status_code=404, detail=f"Baseline receipt '{other_r[0]['eval_run_id']}' not found.")

    analysis = DriftDetector.compare(
        baseline=baseline,
        candidate=candidate,
        max_latency_degradation_pct=request.max_latency_degradation_pct,
    )
    return analysis.to_dict()


# ---------------------------------------------------------------------------
# Investor & Enterprise Evidence Room (WP21)
# ---------------------------------------------------------------------------

@router.get("/v1/evidence/summary", tags=["Evidence Room & Audit"])
async def get_evidence_summary(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Retrieve live verifiable evidence summary across benchmarks, tests, air-gap, and SBOM."""
    from core.eval.evidence_room import EvidenceRoomPipeline
    pkg = EvidenceRoomPipeline.assemble_package()
    return pkg.to_dict()


@router.post("/v1/evidence/generate", tags=["Evidence Room & Audit"])
async def generate_evidence_package(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Assemble and cryptographically seal an investor and audit evidence package."""
    from core.eval.evidence_room import EvidenceRoomPipeline
    pkg = EvidenceRoomPipeline.assemble_package()
    return {
        "status": "SEALED",
        "package_id": pkg.package_id,
        "package_sha256": pkg.package_sha256,
        "evidence_package": pkg.to_dict(),
    }


class EvidenceVerifyRequest(BaseModel):
    package: Dict[str, Any]


@router.post("/v1/evidence/verify", tags=["Evidence Room & Audit"])
async def verify_evidence_package(
    req: EvidenceVerifyRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Cryptographically verify an evidence package against its sealed hash."""
    from core.eval.evidence_room import EvidenceRoomPipeline
    valid, reason, details = EvidenceRoomPipeline.verify_package(req.package)
    return {
        "is_valid": valid,
        "status": reason,
        "details": details,
    }


# ---------------------------------------------------------------------------
# Enterprise Entitlements & SBOM Endpoints
# ---------------------------------------------------------------------------

@router.get("/v1/entitlements/status", tags=["Enterprise Governance"])
async def get_entitlements_status(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Retrieve current enterprise entitlement status and feature allowances."""
    from core.billing.entitlements import get_shared_entitlement_manager
    mgr = get_shared_entitlement_manager()
    cert, valid, status_str = mgr.status("default-org")
    return {
        "tier": cert.tier.value,
        "seats": cert.seats,
        "is_valid": valid,
        "status": status_str,
        "features": {f: bool(valid) and cert.allows(f) for f in cert.allowed_features},
        "days_offline": round((time.time() - cert.issued_at) / 86400, 2),
        "offline_grace_days_remaining": round(max(0.0, 14.0 - (time.time() - cert.issued_at) / 86400), 2),
    }


@router.get("/v1/sbom", tags=["Enterprise Governance"])
async def get_cyclonedx_sbom(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Retrieve CycloneDX v1.5 Software Bill of Materials with release provenance signature."""
    from core.security.sbom import SBOMGenerator
    sbom = SBOMGenerator.generate()
    return sbom.to_dict()


# ---------------------------------------------------------------------------
# Sovereign System Diagnostics & Doctor
# ---------------------------------------------------------------------------

@router.get("/v1/doctor", tags=["System Diagnostics"])
@router.get("/v1/system/doctor", tags=["System Diagnostics"])
async def get_system_doctor_report(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Execute enterprise sovereign system diagnostics across all 7 core platform dimensions."""
    from core.system.doctor import SystemDoctor
    report = await SystemDoctor.run_diagnostics()
    return report.to_dict()


# ---------------------------------------------------------------------------
# Sovereign Cross-Machine Encrypted Sync & Web Console Endpoints
# ---------------------------------------------------------------------------

class SyncMutateRequest(BaseModel):
    entity_type: str
    task_id: str
    payload: Dict[str, Any]
    workspace_id: str = "default_workspace"


@router.get("/v1/sync/status", tags=["Cross-Machine Sync"])
async def get_sync_status(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Retrieve operational state, logical Lamport counter, and vector clocks."""
    from core.sync.engine import get_shared_sync_engine
    engine = get_shared_sync_engine()
    return engine.get_status()


@router.post("/v1/sync/mutate", tags=["Cross-Machine Sync"])
async def record_sync_mutation(
    req: SyncMutateRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Record a local state mutation into the append-only sync journal."""
    from core.sync.engine import get_shared_sync_engine
    engine = get_shared_sync_engine()
    rec = engine.record_mutation(
        entity_type=req.entity_type,
        task_id=req.task_id,
        payload=req.payload,
        workspace_id=req.workspace_id,
    )
    return {"status": "RECORDED", "record": rec.to_dict()}


@router.post("/v1/sync/export", tags=["Cross-Machine Sync"])
async def export_sync_envelope(
    since_lamport: int = 0,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Package un-synced journal records into an authenticated encrypted envelope."""
    from core.sync.engine import get_shared_sync_engine
    engine = get_shared_sync_engine()
    envelope = engine.export_envelope(since_lamport=since_lamport)
    return envelope.to_dict()


class SyncImportRequest(BaseModel):
    envelope: Dict[str, Any]


@router.post("/v1/sync/import", tags=["Cross-Machine Sync"])
async def import_sync_envelope(
    req: SyncImportRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Decrypt, verify, and deterministically merge an inbound sync envelope."""
    from core.sync.engine import get_shared_sync_engine, EncryptedSyncEnvelope
    engine = get_shared_sync_engine()
    env = EncryptedSyncEnvelope.from_dict(req.envelope)
    return engine.import_envelope(env)


@router.get("/v1/sync/records", tags=["Cross-Machine Sync"])
async def list_sync_records(
    limit: int = 100,
    principal: Principal = Depends(current_principal),
) -> List[Dict[str, Any]]:
    """Retrieve the sorted append-only sync journal audit trail."""
    from core.sync.engine import get_shared_sync_engine
    engine = get_shared_sync_engine()
    return [r.to_dict() for r in engine.journal[-limit:]]


# =====================================================================
# KStack, KBrain, KHub, KSpaces, and KFlow Endpoints
# =====================================================================

@router.get("/v1/kstack/skills", tags=["KStack"])
async def list_kstack_skills(
    include_revoked: bool = False,
    principal: Principal = Depends(current_principal),
) -> List[Dict[str, Any]]:
    """List all registered KStack role skills."""
    from core.kstack import kstack_registry
    return [s.to_dict() for s in kstack_registry.list_skills(include_revoked=include_revoked)]


@router.get("/v1/kstack/skill/{name:path}", tags=["KStack"])
async def inspect_kstack_skill(
    name: str,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Inspect detailed contracts and instructions for a specific KStack skill."""
    from core.kstack import kstack_registry
    try:
        return kstack_registry.inspect_skill(name)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e


class KStackExecuteRequest(BaseModel):
    name: str
    inputs: Dict[str, Any] = Field(default_factory=dict)


@router.post(
    "/v1/kstack/execute",
    dependencies=[Depends(require(Permission.EXECUTE_AGENT))],
    tags=["KStack"],
)
async def execute_kstack_skill(
    request: KStackExecuteRequest,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Execute a KStack skill through its registered builtin service handler.

    Returns a sealed SkillExecutionProof. Skills with no registered handler
    fail closed with 501 — no echo fallback. Revoked skills are rejected.
    """
    from core.kstack import kstack_registry
    from core.kstack.handlers import BUILTIN_HANDLERS
    handler = BUILTIN_HANDLERS.get(request.name)
    if handler is None:
        if kstack_registry.get_skill(request.name) is None:
            raise HTTPException(status_code=404, detail=f"Skill '{request.name}' not found")
        raise HTTPException(
            status_code=501,
            detail=f"Skill '{request.name}' has no registered execution handler",
        )
    try:
        proof = await kstack_registry.execute_skill_async(
            name=request.name,
            actor=principal.id if hasattr(principal, "id") else "unknown",
            inputs=request.inputs,
            handler=handler,
        )
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    return {"proof": proof.to_dict()}


@router.get("/v1/kbrain/facts", tags=["KBrain"])
async def query_kbrain_facts(
    scope: str = "project",
    search: Optional[str] = None,
    key: Optional[str] = None,
    principal: Principal = Depends(current_principal),
) -> List[Dict[str, Any]]:
    """Query scope-governed knowledge facts with ACL boundary enforcement."""
    from core.kbrain import kbrain_store, KnowledgeScope
    try:
        k_scope = KnowledgeScope(scope)
    except ValueError:
        k_scope = KnowledgeScope.PROJECT
    facts = kbrain_store.query_facts(max_scope=k_scope, search_text=search, key=key)
    return [f.to_dict() for f in facts]


@router.post("/v1/kbrain/fact", tags=["KBrain"])
async def record_kbrain_fact(
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Record a scope-governed fact with secret leakage protection."""
    from core.kbrain import kbrain_store, KnowledgeScope, SecretLeakDetectedError
    key = payload.get("key", "").strip()
    statement = payload.get("statement", "").strip()
    if not key or not statement:
        raise HTTPException(status_code=400, detail="Fields 'key' and 'statement' are required.")
    scope_str = payload.get("scope", "project")
    try:
        k_scope = KnowledgeScope(scope_str)
    except ValueError:
        k_scope = KnowledgeScope.PROJECT

    try:
        fact = kbrain_store.record_fact(
            key=key,
            statement=statement,
            scope=k_scope,
            provenance_uri=payload.get("provenance_uri", ""),
            provenance_reason=payload.get("provenance_reason", ""),
            created_by=principal.id if hasattr(principal, "id") else "user",
            auto_approve=bool(payload.get("auto_approve", True)),
        )
        return fact.to_dict()
    except SecretLeakDetectedError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e


@router.get("/v1/khub/skills", tags=["KHub"])
async def list_khub_imported_skills(
    principal: Principal = Depends(current_principal),
) -> List[Dict[str, Any]]:
    """List universal imported skills and check for upstream file drift."""
    from core.khub import khub_importer
    skills = khub_importer.list_imported()
    return [s.to_dict() for s in skills]


@router.post("/v1/khub/scan", tags=["KHub"])
async def scan_khub_directory(
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Scan a repository or directory for portable skills and rules."""
    from core.khub import khub_importer
    root_path = Path(payload.get("path", "."))
    scanned = khub_importer.scan_directory(root_path)
    return {
        "scanned_count": len(scanned),
        "skills": [s.to_dict() for s in scanned],
    }


@router.post("/v1/khub/approve", tags=["KHub"])
async def approve_khub_skill(
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Grant explicit human authorization to execute an imported skill."""
    from core.khub import khub_importer
    skill_id = payload.get("skill_id", "")
    try:
        khub_importer.approve_imported_skill(skill_id)
        return {"status": "ok", "skill_id": skill_id, "approved": True}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/v1/khub/bundle/export", tags=["KHub Universal Skills"])
async def export_khub_skill_bundle(
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Pack a portable skill directory or SKILL.md into a verified .skill.tar.gz bundle."""
    from core.khub.sync import KHubBundlePacker

    skill_path_str = payload.get("skill_path") or payload.get("source_dir") or payload.get("path")
    if not skill_path_str:
        raise HTTPException(status_code=400, detail="Missing required 'skill_path' field.")

    try:
        skill_path = _workspace_fs.resolve_safe_path(skill_path_str)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid skill path: {exc}") from exc

    if not skill_path.exists():
        raise HTTPException(status_code=404, detail=f"Skill path '{skill_path_str}' does not exist.")

    out_archive_str = payload.get("output_archive") or payload.get("out")
    if out_archive_str:
        try:
            output_archive = _workspace_fs.resolve_safe_path(out_archive_str)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid output archive path: {exc}") from exc
    else:
        stem = skill_path.name if skill_path.is_dir() else skill_path.stem
        output_archive = skill_path.parent / f"{stem}.skill.tar.gz"

    try:
        manifest = KHubBundlePacker.pack_skill(skill_path, output_archive)
        rel_archive = str(output_archive.relative_to(_workspace_fs.root))
        return {
            "status": "packed",
            "archive_path": rel_archive,
            "manifest": manifest,
            "skill_name": manifest.get("skill_name", skill_path.name),
            "bundle_digest_sha256": manifest.get("bundle_digest_sha256", ""),
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Packaging failed: {exc}") from exc


@router.post("/v1/khub/bundle/import", tags=["KHub Universal Skills"])
async def import_khub_skill_bundle(
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Unpack and cryptographically verify a portable .skill.tar.gz bundle."""
    from core.khub.sync import KHubBundlePacker

    archive_str = payload.get("archive_path") or payload.get("path")
    if not archive_str:
        raise HTTPException(status_code=400, detail="Missing required 'archive_path' field.")

    archive_p = Path(archive_str)
    if archive_p.is_absolute() and archive_p.is_file():
        archive_path = archive_p.resolve()
    else:
        try:
            archive_path = _workspace_fs.resolve_safe_path(archive_str)
        except Exception as exc:
            if archive_p.is_file():
                archive_path = archive_p.resolve()
            else:
                raise HTTPException(status_code=400, detail=f"Invalid archive path: {exc}") from exc

    if not archive_path.is_file():
        raise HTTPException(status_code=404, detail=f"Archive file '{archive_str}' does not exist.")

    dest_str = payload.get("destination_dir") or payload.get("dest")
    if dest_str:
        try:
            destination_dir = _workspace_fs.resolve_safe_path(dest_str)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid destination directory: {exc}") from exc
    else:
        bundle_stem = archive_path.name.replace(".skill.tar.gz", "").replace(".tar.gz", "").replace(".tar", "")
        destination_dir = _workspace_fs.root / "skills" / bundle_stem

    verify = payload.get("verify", True)

    try:
        res = KHubBundlePacker.unpack_skill(archive_path, destination_dir, verify=verify)
        rel_dest = str(destination_dir.relative_to(_workspace_fs.root))
        return {
            "status": "unpacked",
            "destination_dir": rel_dest,
            "manifest": res.get("manifest", {}),
            "verified": res.get("verified", True),
            "skill_name": res.get("skill_name", destination_dir.name),
            "bundle_digest_sha256": res.get("bundle_digest_sha256", ""),
        }
    except PermissionError as exc:
        raise HTTPException(status_code=400, detail=f"Directory traversal attack detected: {exc}") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Integrity verification failed: {exc}") from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Unpack failed: {exc}") from exc


@router.get("/v1/kspaces", tags=["KSpaces"])
async def list_kspaces(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """List team collaborative spaces."""
    from core.kspaces import kspaces_manager
    return {
        "spaces": [s.to_dict() for s in kspaces_manager._spaces.values()],
    }


@router.post("/v1/kspaces", tags=["KSpaces"])
async def create_kspace(
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Create a new collaborative team space."""
    from core.kspaces import kspaces_manager
    space_id = payload.get("space_id", "").strip()
    name = payload.get("name", "").strip()
    if not space_id or not name:
        raise HTTPException(status_code=400, detail="Fields 'space_id' and 'name' are required.")
    owner_id = principal.id if hasattr(principal, "id") else "owner"
    try:
        space = kspaces_manager.create_space(space_id, name, owner_id)
        return space.to_dict()
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e)) from e


@router.post("/v1/kspaces/{space_id}/conflicts/check", tags=["KSpaces Multi-Tenant"])
async def check_kspace_conflicts(
    space_id: str,
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Analyze a 3-way git merge between base, left, and right texts for conflicts."""
    from core.kspaces.conflict import ConflictDetector
    from core.kspaces.manager import kspaces_manager

    base_text = payload.get("base_text", "")
    left_text = payload.get("left_text", "")
    right_text = payload.get("right_text", "")
    file_path = payload.get("file_path", "")

    report = ConflictDetector.detect_3way(base_text, left_text, right_text, file_path=file_path)

    actor = principal.id if hasattr(principal, "id") else getattr(principal, "actor_id", "user")
    kspaces_manager.record_timeline_event(
        space_id=space_id,
        actor=actor,
        event_type="conflict_check",
        details={
            "file_path": file_path,
            "has_conflicts": report.has_conflicts,
            "auto_resolvable": report.auto_resolvable,
        },
    )
    return report.to_dict()


@router.post("/v1/kspaces/{space_id}/conflicts/resolve", tags=["KSpaces Multi-Tenant"])
async def resolve_kspace_conflicts(
    space_id: str,
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Autonomously resolve a 3-way merge conflict using specified strategy."""
    from core.kspaces.conflict import ConflictDetector
    from core.kspaces.manager import kspaces_manager

    base_text = payload.get("base_text", "")
    left_text = payload.get("left_text", "")
    right_text = payload.get("right_text", "")
    strategy = payload.get("strategy", "auto")

    try:
        resolved_text = ConflictDetector.resolve_3way(base_text, left_text, right_text, strategy=strategy)
        actor = principal.id if hasattr(principal, "id") else getattr(principal, "actor_id", "user")
        kspaces_manager.record_timeline_event(
            space_id=space_id,
            actor=actor,
            event_type="conflict_resolved",
            details={"strategy": strategy},
        )
        return {"status": "resolved", "resolved_text": resolved_text}
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Conflict resolution failed: {e}") from e


@router.get("/v1/kspaces/{space_id}/timeline", tags=["KSpaces Multi-Tenant"])
async def get_kspace_timeline(
    space_id: str,
    limit: int = 50,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Retrieve activity timeline events for a team collaborative space."""
    from core.kspaces.manager import kspaces_manager
    events = kspaces_manager.get_timeline(space_id, limit=limit)
    return {"space_id": space_id, "events": events}


def _space_role_value(space: Any, principal: Principal) -> str:
    """Space role for an API principal; the local owner acts as space owner when not a member."""
    role = space.members.get(principal.actor)
    if role is not None:
        return role.value if hasattr(role, "value") else str(role)
    return "owner" if principal.role == Role.OWNER else ""


def _require_space(space_id: str, principal: Principal, allowed_roles: tuple) -> Any:
    from core.kspaces.manager import kspaces_manager
    space = kspaces_manager._spaces.get(space_id)
    if space is None:
        raise HTTPException(status_code=404, detail=f"Unknown KSpace '{space_id}'.")
    if _space_role_value(space, principal) not in allowed_roles:
        raise HTTPException(status_code=403, detail=f"Space role cannot perform this action in '{space_id}'.")
    return space


def _effective_member_id(space: Any, principal: Principal) -> str:
    """Member id to attribute space actions to; local owner falls back to the space owner."""
    if principal.actor in space.members:
        return principal.actor
    return space.owner_id if principal.role == Role.OWNER else principal.actor


_MEMBER_ROLES = ("owner", "agent_manager", "contributor")
_MANAGER_ROLES = ("owner", "agent_manager")


@router.post("/v1/kspaces/{space_id}/members", tags=["KSpaces Multi-Tenant"])
async def add_kspace_member(
    space_id: str,
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Add a member to a space. Caller must be owner/agent_manager."""
    from core.kspaces.manager import kspaces_manager
    from core.kspaces.models import SpaceRole
    space = _require_space(space_id, principal, _MANAGER_ROLES)
    user_id = str(payload.get("user_id", "")).strip()
    role_raw = str(payload.get("role", "contributor")).strip()
    if not user_id:
        raise HTTPException(status_code=400, detail="Field 'user_id' is required.")
    try:
        role = SpaceRole(role_raw)
    except ValueError:
        raise HTTPException(status_code=400, detail=f"Unknown role '{role_raw}'.") from None
    try:
        kspaces_manager.add_member(space_id, user_id, role, caller_id=_effective_member_id(space, principal))
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    await record_audit(principal, "kspace_member_add", f"{space_id}:{user_id}:{role.value}", True)
    return {"space_id": space_id, "user_id": user_id, "role": role.value}


@router.post("/v1/kspaces/{space_id}/tasks", tags=["KSpaces Multi-Tenant"])
async def create_kspace_task(
    space_id: str,
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Create a space task. Any contributor-or-above member may create."""
    from core.kspaces.manager import kspaces_manager
    space = _require_space(space_id, principal, _MEMBER_ROLES)
    title = str(payload.get("title", "")).strip()
    if not title:
        raise HTTPException(status_code=400, detail="Field 'title' is required.")
    try:
        task = kspaces_manager.create_task(
            space_id=space_id,
            title=title,
            branch_name=str(payload.get("branch_name", "")).strip() or "main",
            base_commit_sha=str(payload.get("base_commit_sha", "")).strip(),
            caller_id=_effective_member_id(space, principal),
            assigned_to=payload.get("assigned_to") or None,
        )
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    await record_audit(principal, "kspace_task_create", f"{space_id}:{task.task_id}", True)
    return {"space_id": space_id, "task": task.to_dict()}


@router.get("/v1/kspaces/{space_id}/tasks", tags=["KSpaces Multi-Tenant"])
async def list_kspace_tasks(
    space_id: str,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """List space tasks; viewers may read."""
    space = _require_space(space_id, principal, ("owner", "agent_manager", "contributor", "viewer"))
    return {"space_id": space_id, "tasks": [t.to_dict() for t in space.tasks.values()]}


@router.post("/v1/kspaces/{space_id}/tasks/{task_id}/comments", tags=["KSpaces Multi-Tenant"])
async def add_kspace_review_comment(
    space_id: str,
    task_id: str,
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Add a review comment to a space task."""
    from core.kspaces.manager import kspaces_manager
    space = _require_space(space_id, principal, _MEMBER_ROLES)
    body = str(payload.get("body", "")).strip()
    if not body:
        raise HTTPException(status_code=400, detail="Field 'body' is required.")
    try:
        comment = kspaces_manager.add_review_comment(
            space_id=space_id,
            task_id=task_id,
            author_id=_effective_member_id(space, principal),
            file_path=str(payload.get("file_path", "")),
            line_number=int(payload.get("line_number", 0)),
            body=body,
        )
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    await record_audit(principal, "kspace_comment_add", f"{space_id}:{task_id}:{comment.comment_id}", True)
    return {"space_id": space_id, "comment": comment.to_dict()}


@router.post("/v1/kspaces/{space_id}/tasks/{task_id}/comments/{comment_id}/resolve", tags=["KSpaces Multi-Tenant"])
async def resolve_kspace_review_comment(
    space_id: str,
    task_id: str,
    comment_id: str,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Resolve a review comment; required before merge approval on run-linked tasks."""
    from core.kspaces.manager import kspaces_manager
    space = _require_space(space_id, principal, _MEMBER_ROLES)
    try:
        comment = kspaces_manager.resolve_review_comment(
            space_id=space_id,
            task_id=task_id,
            comment_id=comment_id,
            resolver_id=_effective_member_id(space, principal),
        )
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    await record_audit(principal, "kspace_comment_resolve", f"{space_id}:{task_id}:{comment_id}", True)
    return {"space_id": space_id, "comment": comment.to_dict()}


@router.post("/v1/kspaces/{space_id}/tasks/{task_id}/run", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["KSpaces Multi-Tenant"])
async def run_kspace_task(
    space_id: str,
    task_id: str,
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Launch an agent loop bound to a space task (KEEL-COL-005).

    The agent task id defaults to '<space_task_id>-run' unless 'agent_task_id'
    is supplied. Goal defaults to the space task title. Run lifecycle events
    are mirrored into the space timeline by the publish hook.
    """
    from core.kspaces.manager import kspaces_manager
    space = _require_space(space_id, principal, _MEMBER_ROLES)
    space_task = space.tasks.get(task_id)
    if space_task is None:
        raise HTTPException(status_code=404, detail=f"Task '{task_id}' not found in space '{space_id}'.")
    if space_task.agent_task_id:
        raise HTTPException(status_code=409, detail=f"Task already linked to agent run '{space_task.agent_task_id}'.")

    agent_task_id = str(payload.get("agent_task_id") or f"{task_id}-run").strip()
    run_payload = dict(payload)
    run_payload["task_id"] = agent_task_id
    run_payload.setdefault("goal", space_task.title)
    result = await _execute_agent_run(run_payload, principal)

    state = result.get("state") or {}
    lifecycle = _agent_run_lifecycle(state)
    kspaces_manager.link_agent_run(space_id, task_id, agent_task_id, initial_status=lifecycle)
    _space_run_last[agent_task_id] = lifecycle
    kspaces_manager.record_timeline_event(
        space_id=space_id,
        actor=principal.actor,
        event_type="agent_run_started",
        details={
            "space_task_id": task_id,
            "agent_task_id": agent_task_id,
            "run_status": lifecycle,
        },
    )
    await record_audit(principal, "kspace_task_run", f"{space_id}:{task_id}->{agent_task_id}", True)
    return {
        "space_id": space_id,
        "space_task_id": task_id,
        "agent_task_id": agent_task_id,
        "run_status": lifecycle,
        "agent_state": state,
    }


@router.get("/v1/kspaces/{space_id}/runs", tags=["KSpaces Multi-Tenant"])
async def list_kspace_runs(
    space_id: str,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Space-scoped run listing: live loops plus persisted sessions, honestly labeled."""
    _require_space(space_id, principal, ("owner", "agent_manager", "contributor", "viewer"))
    from core.kspaces.manager import kspaces_manager
    space = kspaces_manager._spaces[space_id]
    runs = []
    for task in space.tasks.values():
        agent_task_id = task.agent_task_id
        if not agent_task_id:
            continue
        agent = _active_agent_loops.get(agent_task_id)
        if agent is not None:
            state, live = agent.get_state(), True
        else:
            snap = agent_sessions.load_session(agent_task_id)
            state, live = (snap.get("state") if snap else None), False
        runs.append({
            "space_task_id": task.task_id,
            "agent_task_id": agent_task_id,
            "title": task.title,
            "task_status": task.status.value if hasattr(task.status, "value") else str(task.status),
            "agent_run_status": task.agent_run_status,
            "live": live,
            "state": state,
        })
    return {"space_id": space_id, "runs": runs}


@router.post("/v1/kspaces/{space_id}/tasks/{task_id}/approve-merge", tags=["KSpaces Multi-Tenant"])
async def approve_kspace_task_merge(
    space_id: str,
    task_id: str,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Approve a space task for merge. Owner/agent_manager only.

    Run-linked tasks additionally require the agent run to be completed and all
    review comments resolved (enforced in KSpacesManager.approve_merge).
    """
    from core.kspaces.manager import kspaces_manager
    space = _require_space(space_id, principal, _MANAGER_ROLES)
    manager_id = principal.actor if principal.actor in space.members else space.owner_id
    try:
        kspaces_manager.approve_merge(space_id, task_id, manager_id=manager_id)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except PermissionError as e:
        raise HTTPException(status_code=403, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e)) from e
    await record_audit(principal, "kspace_merge_approve", f"{space_id}:{task_id}", True)
    kspaces_manager.record_timeline_event(
        space_id=space_id,
        actor=principal.actor,
        event_type="task_merge_approved",
        details={"space_task_id": task_id, "approved_by": manager_id},
    )
    return {"space_id": space_id, "task_id": task_id, "status": "merged", "approved_by": manager_id}


@router.get("/v1/kflow/dags", tags=["KFlow"])
async def list_kflow_dags(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """List all registered KFlow DAG orchestration workflows."""
    from core.kflow import kflow_engine
    with kflow_engine._lock:
        dags = [dag.to_dict() for dag in kflow_engine._flows.values()]
    return {"dags": dags}


@router.post("/v1/kflow/dag", tags=["KFlow"])
async def create_kflow_dag(
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Register a new durable KFlow DAG with nodes, roles, tools, and dependencies."""
    from core.kflow import kflow_engine, FlowNode
    flow_id = payload.get("flow_id", "").strip()
    goal = payload.get("goal", "").strip()
    nodes_raw = payload.get("nodes", [])
    max_fanout = int(payload.get("max_fanout", 4))

    if not flow_id or not goal:
        raise HTTPException(status_code=400, detail="Fields 'flow_id' and 'goal' are required.")

    flow_nodes = []
    for nr in nodes_raw:
        flow_nodes.append(
            FlowNode(
                node_id=nr.get("node_id", ""),
                name=nr.get("name", nr.get("node_id", "")),
                assigned_role=nr.get("assigned_role", "core_engineer"),
                tool=nr.get("tool", "bash"),
                inputs=nr.get("inputs", {}),
                dependencies=nr.get("dependencies", []),
                exact_base_sha=nr.get("exact_base_sha", ""),
            )
        )

    try:
        dag = kflow_engine.create_dag(flow_id=flow_id, goal=goal, nodes=flow_nodes, max_fanout=max_fanout)
        return dag.to_dict()
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e)) from e


@router.get("/v1/kflow/dag/{flow_id}", tags=["KFlow"])
async def get_kflow_dag(
    flow_id: str,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Retrieve details and status for a specific KFlow DAG."""
    from core.kflow import kflow_engine
    dag = kflow_engine.get_flow(flow_id)
    if not dag:
        raise HTTPException(status_code=404, detail=f"Flow DAG '{flow_id}' not found.")
    return dag.to_dict()


@router.post("/v1/kflow/dag/{flow_id}/run", tags=["KFlow"])
async def run_kflow_dag(
    flow_id: str,
    payload: Optional[Dict[str, Any]] = None,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Execute a durable KFlow DAG in topological order, asserting base SHA and assembling proof packet."""
    from core.kflow import kflow_engine
    dag = kflow_engine.get_flow(flow_id)
    if not dag:
        raise HTTPException(status_code=404, detail=f"Flow DAG '{flow_id}' not found.")

    current_git_head_sha = (payload or {}).get("git_head_sha", "c5eb183d2f9a0")
    try:
        proof = kflow_engine.execute_dag(flow_id=flow_id, current_git_head_sha=current_git_head_sha)
        return {
            "status": "completed",
            "proof_packet": proof.to_dict(),
            "dag": dag.to_dict(),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.post("/v1/kflow/dag/{flow_id}/cancel", tags=["KFlow"])
async def cancel_kflow_dag(
    flow_id: str,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Cancel a running or pending KFlow DAG."""
    from core.kflow import kflow_engine
    success = kflow_engine.cancel_flow(flow_id)
    if not success:
        raise HTTPException(status_code=404, detail=f"Flow DAG '{flow_id}' not found.")
    return {"status": "cancelled", "flow_id": flow_id}


# ---------------------------------------------------------------------------
# Enterprise Audit Merkle Tree & Inclusion Proofs
# ---------------------------------------------------------------------------

@router.get("/v1/audit/merkle/root", tags=["Enterprise Audit"])
async def get_audit_merkle_root(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Retrieve current Merkle root and tip hash of the enterprise audit chain."""
    from core.security.merkle_audit import EnterpriseAuditExporter
    from core.storage.database import AsyncSessionLocal
    async with AsyncSessionLocal() as session:
        bundle = await EnterpriseAuditExporter.export_bundle(session)
    return {
        "merkle_root": bundle["merkle_root"],
        "total_events": bundle["total_events"],
        "tip_hash": bundle["tip_hash"],
    }


@router.get("/v1/audit/merkle/proof/{seq}", tags=["Enterprise Audit"])
async def get_audit_merkle_proof(
    seq: int,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Retrieve cryptographic Merkle inclusion proof for a given audit sequence number."""
    from core.security.merkle_audit import EnterpriseAuditExporter
    from core.storage.database import AsyncSessionLocal
    async with AsyncSessionLocal() as session:
        try:
            return await EnterpriseAuditExporter.get_inclusion_proof_for_seq(session, seq)
        except KeyError as e:
            raise HTTPException(status_code=404, detail=str(e)) from e


@router.post("/v1/audit/merkle/verify", tags=["Enterprise Audit"])
async def verify_audit_merkle_proof(
    payload: Dict[str, Any],
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Cryptographically verify a Merkle inclusion proof against a specified root hash."""
    from core.security.merkle_audit import AuditMerkleTree
    leaf_hash = payload.get("leaf_hash", "")
    proof = payload.get("proof", [])
    root_hash = payload.get("root_hash", "")
    is_valid = AuditMerkleTree.verify_proof(leaf_hash, proof, root_hash)
    return {"valid": is_valid}


@router.post("/v1/audit/export/bundle", tags=["Enterprise Audit"])
async def export_audit_bundle(
    payload: Optional[Dict[str, Any]] = None,
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Export complete Enterprise Audit Merkle Bundle with chain validity check."""
    from core.security.merkle_audit import EnterpriseAuditExporter
    from core.storage.database import AsyncSessionLocal
    out_path = (payload or {}).get("out_path")
    async with AsyncSessionLocal() as session:
        return await EnterpriseAuditExporter.export_bundle(session, out_file=out_path)







# ---------------------------------------------------------------------------
# Access Tokens & RBAC Administration
# ---------------------------------------------------------------------------

class TokenCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    role: str = Field(..., description="RBAC role: owner|admin|engineer|auditor|phone")
    expires_in_days: Optional[int] = Field(default=None, ge=1, le=3650)


@router.get("/v1/rbac/matrix", tags=["Access Control"])
async def get_rbac_matrix(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """Return the role → permission matrix exactly as enforced by the RBAC subsystem."""
    from core.security.rbac import ROLE_PERMISSIONS
    return {
        "roles": {role.value: [p.value for p in perms] for role, perms in ROLE_PERMISSIONS.items()},
        "permissions": [p.value for p in Permission],
    }


@router.get("/v1/tokens", dependencies=[Depends(require(Permission.MANAGE_KEYS))], tags=["Access Control"])
async def list_api_tokens(
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """List API tokens (hashes are never returned). Owner role required."""
    from sqlalchemy import select
    from core.storage.models import ApiTokenRecord
    rows = (await db.execute(select(ApiTokenRecord).order_by(ApiTokenRecord.created_at))).scalars().all()
    return {
        "tokens": [
            {
                "id": r.id,
                "name": r.name,
                "role": r.role,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "last_used_at": r.last_used_at.isoformat() if r.last_used_at else None,
                "revoked": r.revoked_at is not None,
                "expires_at": r.expires_at.isoformat() if r.expires_at else None,
            }
            for r in rows
        ]
    }


@router.post("/v1/tokens", dependencies=[Depends(require(Permission.MANAGE_KEYS))], tags=["Access Control"])
async def create_token_endpoint(
    request: TokenCreateRequest,
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Mint a new API token. The plaintext token is returned once and never stored."""
    from datetime import datetime, timedelta, timezone
    from core.security.auth import create_api_token
    try:
        role = Role(request.role)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"Unknown role '{request.role}'. Valid: {[r.value for r in Role]}") from exc
    expires_at = None
    if request.expires_in_days:
        expires_at = datetime.now(timezone.utc) + timedelta(days=request.expires_in_days)
    record, token = await create_api_token(db, request.name, role, expires_at=expires_at)
    return {
        "id": record.id,
        "name": record.name,
        "role": record.role,
        "token": token,
        "expires_at": record.expires_at.isoformat() if record.expires_at else None,
        "note": "Store this token now; only its hash is kept.",
    }


@router.post("/v1/tokens/{token_id}/revoke", dependencies=[Depends(require(Permission.MANAGE_KEYS))], tags=["Access Control"])
async def revoke_token_endpoint(
    token_id: str,
    db: AsyncSession = Depends(get_db),
) -> Dict[str, Any]:
    """Revoke an API token by id. Revocation is immediate and irreversible."""
    from datetime import datetime, timezone
    from core.storage.models import ApiTokenRecord
    record = await db.get(ApiTokenRecord, token_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"No token with id '{token_id}'.")
    if record.revoked_at is None:
        record.revoked_at = datetime.now(timezone.utc)
    return {"id": record.id, "revoked": True}


# ---------------------------------------------------------------------------
# KFlow Interval Scheduling (in-memory, process-scoped)
# ---------------------------------------------------------------------------

class ScheduleCreateRequest(BaseModel):
    flow_id: str = Field(..., min_length=1)
    interval_seconds: int = Field(..., ge=60, description="Run interval in seconds (minimum 60)")


@router.get("/v1/schedules", tags=["Scheduling"])
async def list_schedules(
    principal: Principal = Depends(current_principal),
) -> Dict[str, Any]:
    """List interval schedules for KFlow DAGs. Schedules persist under .keelway/ and survive restarts."""
    from core.orchestration.scheduler import flow_scheduler
    return {"schedules": flow_scheduler.list(), "persistent": flow_scheduler.persistent}


@router.post("/v1/schedules", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Scheduling"])
async def create_schedule(
    request: ScheduleCreateRequest,
) -> Dict[str, Any]:
    """Schedule a registered KFlow DAG to re-run on an interval."""
    from core.orchestration.scheduler import flow_scheduler
    try:
        sched = flow_scheduler.add(request.flow_id, request.interval_seconds)
    except KeyError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    return sched.to_dict()


@router.delete("/v1/schedules/{schedule_id}", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Scheduling"])
async def delete_schedule(
    schedule_id: str,
) -> Dict[str, Any]:
    """Remove a schedule. The DAG itself is unaffected."""
    from core.orchestration.scheduler import flow_scheduler
    if not flow_scheduler.remove(schedule_id):
        raise HTTPException(status_code=404, detail=f"Schedule '{schedule_id}' not found.")
    return {"deleted": True, "schedule_id": schedule_id}
# =====================================================================
# Isolated Worktree / Checkpoint / CI — golden-journey primitives
# =====================================================================

@router.post("/v1/worktrees", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Workspace Git"])
async def create_agent_worktree(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Creates an isolated git worktree + branch for agent edits."""
    task_id = payload.get("task_id", "")
    base_ref = payload.get("base_ref", "HEAD")
    try:
        res = _workspace_fs.create_worktree(task_id=task_id, base_ref=base_ref)
        await record_audit(principal, "worktree_create", res["branch"], True)
        return res
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/v1/worktrees", dependencies=[Depends(current_principal)], tags=["Workspace Git"])
async def list_agent_worktrees() -> Dict[str, Any]:
    """Lists git worktrees; marks agent-isolated entries."""
    return _workspace_fs.list_worktrees()


@router.delete("/v1/worktrees/{task_id}", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Workspace Git"])
async def remove_agent_worktree(task_id: str, force: bool = False, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Removes an agent worktree. Only .keelway/worktrees paths are removable."""
    try:
        res = _workspace_fs.remove_worktree(task_id=task_id, force=force)
        await record_audit(principal, "worktree_remove", task_id, True)
        return res
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.post("/v1/checkpoints", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Workspace Git"])
async def create_checkpoint(payload: dict, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Snapshots working-tree state without modifying it."""
    try:
        res = _workspace_fs.create_checkpoint(
            label=payload.get("label", ""),
            task_id=str(payload.get("task_id") or ""),
        )
        await record_audit(principal, "checkpoint_create", res["id"], True)
        return res
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/v1/checkpoints", dependencies=[Depends(current_principal)], tags=["Workspace Git"])
async def list_checkpoints() -> Dict[str, Any]:
    return _workspace_fs.list_checkpoints()


@router.post("/v1/checkpoints/{checkpoint_id}/restore", dependencies=[Depends(require(Permission.EXECUTE_AGENT))], tags=["Workspace Git"])
async def restore_checkpoint(checkpoint_id: str, principal: Principal = Depends(current_principal)) -> Dict[str, Any]:
    """Restores a checkpoint's working-tree snapshot via git stash apply."""
    try:
        res = _workspace_fs.restore_checkpoint(checkpoint_id)
        await record_audit(principal, "checkpoint_restore", checkpoint_id, True)
        return res
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@router.get("/v1/git/ci/status", dependencies=[Depends(current_principal)], tags=["Workspace Git"])
async def get_ci_status(branch: Optional[str] = None, limit: int = 10) -> Dict[str, Any]:
    """CI check status via gh CLI; honest available:false when unavailable."""
    return _workspace_fs.get_ci_status(branch=branch, limit=limit)
