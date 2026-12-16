"""
Keelway Model Gateway & Hybrid Policy Router.

Coordinates unified inference across Open-Weight (local/self-hosted runtimes)
and Closed commercial providers (OpenAI, Anthropic, Google Gemini).
Enforces security guardrails, deterministic privacy containment, air-gap zero-egress,
automated failover, explainable routing, and cost accounting.
"""

from __future__ import annotations

import asyncio
import logging
import time
from typing import Any, AsyncIterator, Dict, List, Optional, Tuple, Union

from core.api.schemas import CompletionRequestSchema, CompletionResponseSchema, Provider, MessageSchema
from core.models.adapters.base import ModelAdapter
from core.models.adapters.open_weight import OpenWeightProviderAdapter
from core.models.adapters.openai_provider import OpenAIProviderAdapter
from core.models.adapters.anthropic_provider import AnthropicProviderAdapter
from core.models.adapters.gemini_provider import GeminiProviderAdapter
from core.models.registry import model_registry, ModelCategory
from core.models.provider import (
    BaseModelProvider,
    ChatCompletionRequest,
    ChatCompletionResponse,
    ProviderAuthenticationError,
    StreamChunk,
)
from core.security.firewall import SecurityGateway
from core.security.airgap import AirGapEnforcer
from core.security.style import StyleEngine
from core.models.cost_ledger import cost_ledger
from core.models.outcome_telemetry import (
    DEMOTION_SUCCESS_RATE,
    MIN_SAMPLES_FOR_ROUTING,
    OutcomeTelemetry,
    default_outcome_telemetry,
    task_class_for,
)

logger = logging.getLogger(__name__)

# USD per million tokens (input, output)
PRICE_PER_MTOK: Dict[Provider, Tuple[float, float]] = {
    Provider.ANTHROPIC: (3.0, 15.0),
    Provider.OPENAI: (2.50, 10.0),
    Provider.GOOGLE: (0.075, 0.30),
    Provider.GEMINI: (0.075, 0.30),
    Provider.LOCAL: (0.0, 0.0),
}
FRONTIER_CAPABILITIES = {"complex_reasoning", "long_context", "vision"}


class ModelGateway:
    """Multi-provider model gateway with policy-based routing, automated failover,
    air-gap zero-egress, and style de-slopping."""

    def __init__(
        self,
        adapters: Optional[Dict[Provider, Union[ModelAdapter, BaseModelProvider]]] = None,
        security_gateway: Optional[SecurityGateway] = None,
        air_gap_enforcer: Optional[AirGapEnforcer] = None,
        outcome_telemetry: Optional[OutcomeTelemetry] = None,
    ):
        # Outcome telemetry is opt-in (KEELWAY_OUTCOME_TELEMETRY=1 on the default
        # singleton); when disabled, routing is byte-identical to static policy.
        self._outcomes = default_outcome_telemetry if outcome_telemetry is None else outcome_telemetry
        if adapters is not None:
            self.adapters = adapters
        else:
            self.adapters = {
                Provider.ANTHROPIC: AnthropicProviderAdapter(),
                Provider.GOOGLE: GeminiProviderAdapter(),
                Provider.GEMINI: GeminiProviderAdapter(),
                Provider.OPENAI: OpenAIProviderAdapter(),
                Provider.LOCAL: OpenWeightProviderAdapter(),
            }
        self.security = security_gateway or SecurityGateway(block_on_injection=True, redact_secrets=True)
        self.air_gap = air_gap_enforcer or AirGapEnforcer(enabled=False)

    def register_adapter(self, provider: Provider, adapter: Union[ModelAdapter, BaseModelProvider]) -> None:
        self.adapters[provider] = adapter

    def estimate_cost_usd(self, provider: Provider, request: Any) -> float:
        """Upper-bound cost: one token per prompt byte plus the full max_tokens budget; unpriced cloud providers cost inf."""
        unpriced = (0.0, 0.0) if provider == Provider.LOCAL else (float("inf"), float("inf"))
        price_in, price_out = PRICE_PER_MTOK.get(provider, unpriced)
        prompt_tokens = sum(len(m.content.encode("utf-8")) for m in request.messages)
        return (prompt_tokens * price_in + request.max_tokens * price_out) / 1_000_000

    def explain_route(self, request: Any) -> Tuple[List[Provider], str]:
        """Local-first cost arbitrage: $0 local models by default, the cheapest in-budget cloud model only when needed.
        Respects explicit model IDs, category preference, capabilities, and privacy containment."""
        req_model = getattr(request, "model", None)
        category_pref = getattr(request, "category_preference", None)

        # Check if an explicit model was requested
        explicit_provider: Optional[Provider] = None
        if req_model:
            meta = model_registry.get(req_model)
            if meta:
                explicit_provider = meta.provider
            else:
                norm_model = req_model.lower().removeprefix("models/")
                if norm_model.startswith(("gemini-", "gemma-4-")):
                    explicit_provider = Provider.GEMINI
                elif norm_model.startswith("claude-"):
                    explicit_provider = Provider.ANTHROPIC
                elif norm_model.startswith(("gpt-", "o1", "o3", "o4")):
                    explicit_provider = Provider.OPENAI
                elif norm_model.startswith(("keelway-", "qwen", "llama", "mistral", "deepseek")):
                    explicit_provider = Provider.LOCAL

        needs_frontier = sorted(set(request.required_capabilities) & FRONTIER_CAPABILITIES)
        cloud: List[Provider] = [p for p in self.adapters if p != Provider.LOCAL]

        # Category preference filter
        if category_pref == ModelCategory.OPEN_WEIGHT:
            cloud = []
        elif category_pref == ModelCategory.CLOSED_PROPRIETARY:
            local: List[Provider] = []

        if request.max_cost_usd is not None and cloud:
            cloud = [p for p in cloud if self.estimate_cost_usd(p, request) <= request.max_cost_usd]
        cloud.sort(key=lambda p: self.estimate_cost_usd(p, request))
        local = (
            [Provider.LOCAL]
            if Provider.LOCAL in self.adapters and category_pref != ModelCategory.CLOSED_PROPRIETARY
            else []
        )

        # Privacy invariant: private requests NEVER egress to cloud
        if request.privacy_level == "private":
            if explicit_provider and explicit_provider != Provider.LOCAL:
                return [], "private: requested cloud provider rejected by privacy policy (zero-egress)"
            return local, "private: local models only, nothing leaves this machine"

        if needs_frontier:
            order, reason = cloud + local, f"escalated to cloud for {', '.join(needs_frontier)}"
        else:
            order, reason = local + cloud, "local-first: $0.00 inference"

        # Explicit model preference or requested provider preference — an explicit
        # choice always wins over learned outcome signals.
        pref = explicit_provider or request.preferred_provider
        if pref in order:
            order.remove(pref)
            order.insert(0, pref)
            reason = f"preferred {pref.value}" + (f" ({req_model})" if req_model else "")
        elif pref and pref not in order and request.privacy_level != "private" and pref in self.adapters:
            order.insert(0, pref)
            reason = f"explicit {pref.value} ({req_model})"
        elif self._outcomes is not None:
            order, reason = self._apply_outcome_signal(order, reason, request)

        return order, reason

    def _apply_outcome_signal(self, order: List[Provider], reason: str, request: Any) -> Tuple[List[Provider], str]:
        """Outcome-aware routing (KEEL-MOAT-001 M2): demote providers whose observed
        success rate in this task class is poor, and annotate the reason with the
        top candidate's recorded outcomes. Deterministic for a given telemetry
        state; a no-op until MIN_SAMPLES_FOR_ROUTING attempts exist."""
        task_class = task_class_for(request)
        stats = {p: self._outcomes.provider_stats(p, task_class) for p in order}  # type: ignore[union-attr]

        def _demotable(p: Provider) -> bool:
            s = stats[p]
            return (
                s["attempts"] >= MIN_SAMPLES_FOR_ROUTING
                and (s["success_rate"] or 0.0) < DEMOTION_SUCCESS_RATE
            )

        healthy = any(
            s["attempts"] >= MIN_SAMPLES_FOR_ROUTING and (s["success_rate"] or 0.0) >= DEMOTION_SUCCESS_RATE
            for s in stats.values()
        )
        demoted = [p for p in order if healthy and _demotable(p)]
        if demoted:
            order = [p for p in order if p not in demoted] + demoted
            reason = f"{reason}; outcomes demoted {', '.join(p.value for p in demoted)}"

        if order:
            top = stats.get(order[0])
            if top and top["attempts"]:
                reason = (
                    f"{reason}; observed {order[0].value}: "
                    f"{top['successes']}/{top['attempts']} ok, "
                    f"p50={top['latency_p50_ms']}ms"
                )
        return order, reason

    def _record_outcome(
        self,
        provider: Provider,
        model: str,
        request: Any,
        success: bool,
        latency_ms: float,
        cost_usd: float = 0.0,
        error_class: Optional[str] = None,
        usage: Optional[Dict[str, int]] = None,
    ) -> None:
        """Append one routing outcome to local telemetry; never raises, never egresses."""
        tel = self._outcomes
        if tel is None:
            return
        usage = usage or {}
        try:
            tel.record(
                provider=provider,
                model=model,
                task_class=task_class_for(request),
                success=success,
                latency_ms=latency_ms,
                cost_usd=cost_usd,
                error_class=error_class,
                prompt_tokens=usage.get("prompt_tokens", 0),
                completion_tokens=usage.get("completion_tokens", 0),
            )
        except Exception as exc:
            logger.warning(f"Failed to record routing outcome: {exc}")

    def resolve_provider_order(self, request: Any) -> List[Provider]:
        return self.explain_route(request)[0]

    async def _provider_ready(self, provider: Provider, adapter: Any, request: Any) -> bool:
        """Return True if adapter is ready or if request targets an in-process Keelway OpenCore model."""
        if not adapter:
            return False
        req_model = getattr(request, "model", None) or ""
        if provider == Provider.LOCAL and isinstance(adapter, OpenWeightProviderAdapter) and req_model.startswith("keelway-"):
            return True
        return await asyncio.to_thread(adapter.is_available)

    async def complete(self, request: CompletionRequestSchema) -> CompletionResponseSchema:
        """Execute request with automated failover across available providers after security sanitization."""
        # Security Guardrail Inspection & Sanitization
        sanitized_messages: List[MessageSchema] = []
        for msg in request.messages:
            sec_res = self.security.inspect_and_sanitize(msg.content)
            if not sec_res.is_safe:
                logger.error(f"Request blocked by Security Gateway: {sec_res.blocked_reason}")
                raise ValueError(f"Security Gateway Violation: {sec_res.blocked_reason}")
            sanitized_messages.append(MessageSchema(role=msg.role, content=sec_res.sanitized_text))

        sanitized_request = request.model_copy(update={"messages": sanitized_messages})
        provider_order, reason = self.explain_route(sanitized_request)
        chat_request = ChatCompletionRequest.model_validate(sanitized_request.model_dump())
        last_error: Optional[Exception] = None
        auth_error: Optional[Exception] = None

        for provider in provider_order:
            # Enforce Air-Gap Zero-Egress restriction if enabled
            if self.air_gap.enabled and provider != Provider.LOCAL:
                logger.warning(f"Air-Gap Mode Active: Dropping outbound request to {provider.value}")
                continue

            adapter = self.adapters.get(provider)
            if adapter is None or not await self._provider_ready(provider, adapter, sanitized_request):
                continue

            t0 = time.monotonic()
            try:
                logger.info(f"Routing request to provider: {provider.value}")
                if isinstance(adapter, BaseModelProvider):
                    response = CompletionResponseSchema.model_validate(
                        (await adapter.complete(chat_request)).model_dump()
                    )
                else:
                    response = await adapter.complete(sanitized_request)

                elapsed_ms = (time.monotonic() - t0) * 1000
                # De-slop output text
                clean_content, slop_found = StyleEngine.de_slop(response.content)
                if slop_found:
                    logger.info(f"StyleEngine pruned {len(slop_found)} AI slop tokens from output")
                if provider != provider_order[0]:
                    reason = f"{reason}; fell back to {provider.value}"

                try:
                    cost_ledger.record_completion(
                        provider=provider,
                        model=response.model,
                        usage=response.usage,
                        latency_ms=response.latency_ms,
                        cost_usd=response.cost_usd,
                        routing_reason=reason,
                    )
                except Exception as rec_err:
                    logger.warning(f"Failed to record in cost ledger: {rec_err}")

                self._record_outcome(
                    provider, response.model, sanitized_request, True, elapsed_ms,
                    cost_usd=response.cost_usd or 0.0, usage=response.usage,
                )
                return response.model_copy(update={"content": clean_content, "routing_reason": reason})
            except Exception as e:
                self._record_outcome(
                    provider, getattr(sanitized_request, "model", None) or "unknown",
                    sanitized_request, False, (time.monotonic() - t0) * 1000,
                    error_class=type(e).__name__,
                )
                logger.warning(f"Provider {provider.value} failed: {e}. Attempting fallback...")
                last_error = e
                if auth_error is None and isinstance(e, ProviderAuthenticationError):
                    auth_error = e

        if not provider_order:
            raise RuntimeError("No model provider allowed for this request.")
        if auth_error is not None:
            logger.warning("Provider authentication failure surfaced to caller.")
            raise auth_error
        if last_error is not None:
            logger.warning("All model providers failed or unavailable. Last error: %s", last_error)
        raise RuntimeError("All model providers failed or unavailable.")

    async def chat_complete(self, request: ChatCompletionRequest) -> ChatCompletionResponse:
        """Unified chat completion supporting open-weight & closed providers."""
        # Sanitize messages
        sanitized_messages: List[MessageSchema] = []
        for msg in request.messages:
            sec_res = self.security.inspect_and_sanitize(msg.content)
            if not sec_res.is_safe:
                raise ValueError(f"Security Gateway Violation: {sec_res.blocked_reason}")
            sanitized_messages.append(MessageSchema(role=msg.role, content=sec_res.sanitized_text))

        sanitized_request = request.model_copy(update={"messages": sanitized_messages})
        provider_order, reason = self.explain_route(sanitized_request)
        last_error: Optional[Exception] = None
        auth_error: Optional[Exception] = None

        for provider in provider_order:
            if self.air_gap.enabled and provider != Provider.LOCAL:
                logger.warning(f"Air-Gap Mode Active: Dropping outbound request to {provider.value}")
                continue

            adapter = self.adapters.get(provider)
            if adapter is None or not await self._provider_ready(provider, adapter, sanitized_request):
                continue

            t0 = time.monotonic()
            try:
                if isinstance(adapter, BaseModelProvider):
                    resp = await adapter.complete(sanitized_request)
                else:
                    # Legacy ModelAdapter interface (CompletionRequestSchema)
                    legacy_req = CompletionRequestSchema(
                        messages=sanitized_request.messages,
                        temperature=sanitized_request.temperature,
                        max_tokens=sanitized_request.max_tokens,
                    )
                    leg_resp = await adapter.complete(legacy_req)
                    cat = ModelCategory.OPEN_WEIGHT if provider == Provider.LOCAL else ModelCategory.CLOSED_PROPRIETARY
                    resp = ChatCompletionResponse(
                        model=leg_resp.model,
                        provider=provider,
                        category=cat,
                        content=leg_resp.content,
                        usage=leg_resp.usage,
                        latency_ms=leg_resp.latency_ms,
                        cost_usd=leg_resp.cost_usd or 0.0,
                        routing_reason=reason,
                    )

                clean_content, _ = StyleEngine.de_slop(resp.content)
                if provider != provider_order[0]:
                    reason = f"{reason}; fell back to {provider.value}"

                try:
                    cost_ledger.record_completion(
                        provider=provider,
                        model=resp.model,
                        usage=resp.usage,
                        latency_ms=resp.latency_ms,
                        cost_usd=resp.cost_usd,
                        routing_reason=reason,
                    )
                except Exception as rec_err:
                    logger.warning(f"Failed to record in cost ledger: {rec_err}")

                self._record_outcome(
                    provider, resp.model, sanitized_request, True,
                    (time.monotonic() - t0) * 1000,
                    cost_usd=resp.cost_usd or 0.0, usage=resp.usage,
                )
                return resp.model_copy(update={"content": clean_content, "routing_reason": reason})
            except Exception as e:
                self._record_outcome(
                    provider, getattr(sanitized_request, "model", None) or "unknown",
                    sanitized_request, False, (time.monotonic() - t0) * 1000,
                    error_class=type(e).__name__,
                )
                logger.warning(f"Provider {provider.value} failed: {e}. Attempting fallback...")
                last_error = e
                if auth_error is None and isinstance(e, ProviderAuthenticationError):
                    auth_error = e

        if not provider_order:
            raise RuntimeError("No model provider allowed for this request.")
        if auth_error is not None:
            logger.warning("Provider authentication failure surfaced to caller.")
            raise auth_error
        if last_error is not None:
            logger.warning("All model providers failed or unavailable. Last error: %s", last_error)
        raise RuntimeError("All model providers failed or unavailable.")

    async def stream_chat(self, request: ChatCompletionRequest) -> AsyncIterator[StreamChunk]:
        """Unified streaming chat completion yielding SSE chunks."""
        # Sanitize messages
        sanitized_messages: List[MessageSchema] = []
        for msg in request.messages:
            sec_res = self.security.inspect_and_sanitize(msg.content)
            if not sec_res.is_safe:
                raise ValueError(f"Security Gateway Violation: {sec_res.blocked_reason}")
            sanitized_messages.append(MessageSchema(role=msg.role, content=sec_res.sanitized_text))

        sanitized_request = request.model_copy(update={"messages": sanitized_messages})
        provider_order, reason = self.explain_route(sanitized_request)

        selected_provider: Optional[Provider] = None
        selected_adapter: Optional[Any] = None

        for provider in provider_order:
            if self.air_gap.enabled and provider != Provider.LOCAL:
                continue
            adapter = self.adapters.get(provider)
            if await self._provider_ready(provider, adapter, sanitized_request):
                selected_provider = provider
                selected_adapter = adapter
                break

        if selected_adapter is None or selected_provider is None:
            raise RuntimeError("No available model provider reachable for streaming.")

        if hasattr(selected_adapter, "stream_complete"):
            async for chunk in selected_adapter.stream_complete(sanitized_request):
                yield chunk
        else:
            # Emulate streaming chunk if provider lacks native streaming
            if isinstance(selected_adapter, BaseModelProvider):
                resp = await selected_adapter.complete(sanitized_request)
            else:
                legacy_req = CompletionRequestSchema(
                    messages=sanitized_request.messages,
                    temperature=sanitized_request.temperature,
                    max_tokens=sanitized_request.max_tokens,
                )
                resp = await selected_adapter.complete(legacy_req)
            yield StreamChunk(
                model=resp.model,
                provider=selected_provider,
                delta_content=resp.content,
                finish_reason="stop",
                usage=resp.usage,
            )


gateway = ModelGateway()
