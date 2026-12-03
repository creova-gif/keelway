"""Tests for KEEL-MOAT-001 M2 outcome telemetry and outcome-aware routing.

Covers:
- OutcomeTelemetry record/stats/persistence round-trip
- content-free task classification
- gateway demotion of providers with poor observed success rates
- explicit provider preference always beats learned signals
- privacy fail-closed path is never influenced by telemetry
- opt-in default: no telemetry -> byte-identical static routing
- success/failure recording through chat_complete
"""

from __future__ import annotations

import pytest

from core.api.schemas import MessageSchema, Provider
from core.models.outcome_telemetry import (
    DEMOTION_SUCCESS_RATE,
    MIN_SAMPLES_FOR_ROUTING,
    OutcomeTelemetry,
    task_class_for,
)
from core.models.provider import (
    ChatCompletionRequest,
    ChatCompletionResponse,
)
from core.models.registry import ModelCategory
from core.models.gateway import ModelGateway


class _FakeAdapter:
    """Minimal legacy ModelAdapter: is_available + async complete."""

    def __init__(self, model: str, fail: bool = False):
        self.model = model
        self.fail = fail
        self.calls = 0

    def is_available(self) -> bool:
        return True

    async def complete(self, request):
        self.calls += 1
        if self.fail:
            raise RuntimeError("simulated provider failure")
        return ChatCompletionResponse(
            model=self.model,
            provider=Provider.LOCAL if self.model.startswith("local") else Provider.OPENAI,
            category=ModelCategory.OPEN_WEIGHT,
            content="ok",
            usage={"prompt_tokens": 3, "completion_tokens": 2, "total_tokens": 5},
            latency_ms=12.0,
            cost_usd=0.0,
        )


def _req(**kwargs) -> ChatCompletionRequest:
    return ChatCompletionRequest(
        messages=[MessageSchema(role="user", content="hello")],
        **kwargs,
    )


# ---------------------------------------------------------------------------
# OutcomeTelemetry store
# ---------------------------------------------------------------------------

def test_telemetry_record_and_stats():
    tel = OutcomeTelemetry()
    tel.record(Provider.LOCAL, "qwen", "any:general", True, latency_ms=100.0, cost_usd=0.0,
               prompt_tokens=10, completion_tokens=5)
    tel.record(Provider.OPENAI, "gpt-4o", "any:general", False, latency_ms=50.0,
               error_class="RuntimeError")
    local = tel.provider_stats(Provider.LOCAL, "any:general")
    assert local["attempts"] == 1 and local["successes"] == 1 and local["success_rate"] == 1.0
    oai = tel.provider_stats(Provider.OPENAI)
    assert oai["attempts"] == 1 and oai["successes"] == 0 and oai["last_error_class"] == "RuntimeError"


def test_telemetry_persistence_round_trip(tmp_path):
    path = tmp_path / "outcomes.jsonl"
    tel = OutcomeTelemetry(persistence_path=path)
    tel.record(Provider.LOCAL, "qwen", "any:general", True, latency_ms=5.0)
    tel2 = OutcomeTelemetry(persistence_path=path)
    assert tel2.provider_stats(Provider.LOCAL)["attempts"] == 1


def test_task_class_is_content_free():
    req = _req(required_capabilities=["reasoning", "code"])
    tc = task_class_for(req)
    assert "reasoning" in tc and "code" in tc and "hello" not in tc
    assert task_class_for(_req()) == "any:general"


# ---------------------------------------------------------------------------
# Outcome-aware routing
# ---------------------------------------------------------------------------

def _gateway_with_telemetry(tel: OutcomeTelemetry) -> ModelGateway:
    return ModelGateway(
        adapters={Provider.LOCAL: _FakeAdapter("local-qwen"), Provider.OPENAI: _FakeAdapter("gpt-4o")},
        outcome_telemetry=tel,
    )


def _seed_demotable(tel: OutcomeTelemetry) -> None:
    """OPENAI: enough failures to demote. LOCAL: enough successes to stay healthy."""
    for _ in range(MIN_SAMPLES_FOR_ROUTING):
        tel.record(Provider.OPENAI, "gpt-4o", "any:complex_reasoning", False, error_class="RuntimeError")
        tel.record(Provider.LOCAL, "local-qwen", "any:complex_reasoning", True, latency_ms=10.0)


def test_outcome_signal_demotes_failing_provider_for_frontier_task():
    tel = OutcomeTelemetry()
    _seed_demotable(tel)
    gw = _gateway_with_telemetry(tel)
    # Frontier capability -> static policy puts cloud first; outcomes must flip it.
    order, reason = gw.explain_route(_req(required_capabilities=["complex_reasoning"]))
    assert order[0] == Provider.LOCAL
    assert Provider.OPENAI in order
    assert "demoted" in reason and "observed" in reason


def test_outcome_signal_noop_below_min_samples():
    tel = OutcomeTelemetry()
    tel.record(Provider.OPENAI, "gpt-4o", "any:reasoning", False, error_class="RuntimeError")
    gw = _gateway_with_telemetry(tel)
    order, _ = gw.explain_route(_req(required_capabilities=["complex_reasoning"]))
    assert order[0] == Provider.OPENAI  # static policy unchanged with thin data


def test_explicit_provider_preference_beats_outcomes():
    tel = OutcomeTelemetry()
    _seed_demotable(tel)
    gw = _gateway_with_telemetry(tel)
    order, reason = gw.explain_route(
        _req(model="gpt-4o", required_capabilities=["complex_reasoning"])
    )
    assert order[0] == Provider.OPENAI
    assert "preferred" in reason or "explicit" in reason


def test_private_request_never_uses_outcome_signal():
    tel = OutcomeTelemetry()
    _seed_demotable(tel)
    gw = _gateway_with_telemetry(tel)
    order, reason = gw.explain_route(_req(privacy_level="private", required_capabilities=["complex_reasoning"]))
    assert order == [Provider.LOCAL]
    assert "private" in reason


def test_disabled_telemetry_is_identical_to_static_policy():
    gw = ModelGateway(
        adapters={Provider.LOCAL: _FakeAdapter("local-qwen"), Provider.OPENAI: _FakeAdapter("gpt-4o")},
        outcome_telemetry=None,
    )
    # Env flag unset in tests -> default_outcome_telemetry is None -> static routing.
    assert gw._outcomes is None
    order, _ = gw.explain_route(_req(required_capabilities=["complex_reasoning"]))
    assert order[0] == Provider.OPENAI


# ---------------------------------------------------------------------------
# Recording through the gateway
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_chat_complete_records_success_and_failure():
    tel = OutcomeTelemetry()
    bad = _FakeAdapter("gpt-4o", fail=True)
    gw = ModelGateway(
        adapters={Provider.OPENAI: bad},
        outcome_telemetry=tel,
    )
    # Explicit cloud model, sole adapter fails -> RuntimeError after recording.
    req = _req(model="gpt-4o")
    with pytest.raises(RuntimeError):
        await gw.chat_complete(req)

    stats = tel.routing_summary()
    assert stats[Provider.OPENAI.value]["attempts"] == 1
    assert stats[Provider.OPENAI.value]["successes"] == 0
    assert stats[Provider.OPENAI.value]["last_error_class"] == "RuntimeError"


@pytest.mark.asyncio
async def test_chat_complete_records_success_outcome():
    tel = OutcomeTelemetry()
    gw = ModelGateway(
        adapters={Provider.LOCAL: _FakeAdapter("local-qwen")},
        outcome_telemetry=tel,
    )
    resp = await gw.chat_complete(_req(model="qwen2.5-coder:7b"))
    assert resp.content == "ok"
    stats = tel.provider_stats(Provider.LOCAL)
    assert stats["attempts"] == 1 and stats["successes"] == 1
    assert stats["latency_p50_ms"] > 0


# ---------------------------------------------------------------------------
# API surface
# ---------------------------------------------------------------------------

def test_outcomes_endpoint_reports_disabled_by_default(monkeypatch):
    """GET /v1/models/outcomes is honest when telemetry is off (the default)."""
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from core.api.routes import router
    from core.config import settings

    monkeypatch.setattr(settings, "auth_required", False)
    app = FastAPI()
    app.include_router(router)
    client = TestClient(app)
    resp = client.get("/v1/models/outcomes")
    assert resp.status_code == 200
    body = resp.json()
    assert body["enabled"] is False
    assert "KEELWAY_OUTCOME_TELEMETRY" in body["message"]
