"""Internal FastAPI routes for health checks and Symptom Checker assess/reassess."""

from __future__ import annotations

import time
import uuid

from fastapi import APIRouter, Depends, Header, Request, Response

from src.api.auth import verify_service_token
from src.api.logging import log_internal_event
from src.assistant.contracts import AssistantRespondEnvelope, AssistantRespondRequest
from src.assistant.service import AssistantService
from src.symptoms.constants import DEFAULT_RULESET_VERSION, SERVICE_VERSION
from src.symptoms.contracts import (
    ResponseMeta,
    SymptomAssessEnvelope,
    SymptomAssessRequest,
    SymptomReassessRequest,
)
from src.symptoms.triage import TriageService

router = APIRouter(prefix="/internal/v1", tags=["internal-intelligence"])


def _get_triage_service(request: Request) -> TriageService:
    return request.app.state.triage_service


def _get_assistant_service(request: Request) -> AssistantService:
    return request.app.state.assistant_service


def _resolve_request_id(
    header_request_id: str | None,
    body_request_id: str | None = None,
) -> str:
    if header_request_id and header_request_id.strip():
        return header_request_id.strip()
    if body_request_id and body_request_id.strip():
        return body_request_id.strip()
    return str(uuid.uuid4())


@router.get("/health/live")
def live() -> dict[str, object]:
    """Liveness check exposing no secrets or dependency internals."""
    return {
        "data": {"status": "alive"},
        "meta": {
            "requestId": str(uuid.uuid4()),
            "serviceVersion": SERVICE_VERSION,
        },
    }


@router.get("/health/ready", dependencies=[Depends(verify_service_token)])
def ready(
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> dict[str, object]:
    """Readiness status for ruleset, catalog, and optional OpenAI client."""
    req_id = _resolve_request_id(x_request_id)
    response.headers["X-Request-Id"] = req_id
    triage: TriageService = _get_triage_service(request)
    llm_configured = bool(triage.openai_client and triage.openai_client.is_configured)
    return {
        "data": {
            "status": "ready",
            "rulesetVersion": triage.safety_rules.ruleset_version,
            "catalogVersion": triage.catalog.catalog_version,
            "llmConfigured": llm_configured,
        },
        "meta": ResponseMeta(
            requestId=req_id,
            serviceVersion=SERVICE_VERSION,
            rulesetVersion=triage.safety_rules.ruleset_version,
        ).model_dump(mode="json"),
    }


def _run_symptom_triage(
    *,
    request: Request,
    response: Response,
    payload: SymptomAssessRequest,
    endpoint_path: str,
    x_request_id: str | None,
) -> SymptomAssessEnvelope:
    started = time.perf_counter()
    req_id = _resolve_request_id(x_request_id, payload.requestId)
    request.state.request_id = req_id

    triage = _get_triage_service(request)
    # Keep header request ID authoritative if provided
    effective_payload = (
        payload.model_copy(update={"requestId": req_id})
        if payload.requestId != req_id
        else payload
    )
    envelope = triage.assess(effective_payload)
    response.headers["X-Request-Id"] = req_id

    latency_ms = (time.perf_counter() - started) * 1000.0
    log_internal_event(
        request_id=req_id,
        endpoint=endpoint_path,
        status_code=200,
        latency_ms=latency_ms,
        ruleset_version=envelope.data.rulesetVersion or DEFAULT_RULESET_VERSION,
        model_version=envelope.meta.modelVersion,
        urgency=envelope.data.urgency.value,
    )
    return envelope


@router.post(
    "/symptoms/assess",
    response_model=SymptomAssessEnvelope,
    dependencies=[Depends(verify_service_token)],
)
def assess_symptoms(
    payload: SymptomAssessRequest,
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> SymptomAssessEnvelope:
    """Assess structured symptoms with deterministic red-flag rules and optional safe phrasing."""
    return _run_symptom_triage(
        request=request,
        response=response,
        payload=payload,
        endpoint_path="/internal/v1/symptoms/assess",
        x_request_id=x_request_id,
    )


@router.post(
    "/symptoms/reassess",
    response_model=SymptomAssessEnvelope,
    dependencies=[Depends(verify_service_token)],
)
def reassess_symptoms(
    payload: SymptomReassessRequest,
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> SymptomAssessEnvelope:
    """Statelessly reassess an updated symptom payload referencing priorAssessmentId."""
    return _run_symptom_triage(
        request=request,
        response=response,
        payload=payload,
        endpoint_path="/internal/v1/symptoms/reassess",
        x_request_id=x_request_id,
    )


@router.post(
    "/assistant/respond",
    response_model=AssistantRespondEnvelope,
    dependencies=[Depends(verify_service_token)],
)
def respond_assistant(
    payload: AssistantRespondRequest,
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> AssistantRespondEnvelope:
    """Respond to a Ranger health question with confidence-based safety and pre/postchecks."""
    started = time.perf_counter()
    req_id = _resolve_request_id(x_request_id, payload.requestId)
    request.state.request_id = req_id

    assistant = _get_assistant_service(request)
    effective_payload = (
        payload.model_copy(update={"requestId": req_id})
        if payload.requestId != req_id
        else payload
    )
    envelope = assistant.respond(effective_payload)
    response.headers["X-Request-Id"] = req_id

    latency_ms = (time.perf_counter() - started) * 1000.0
    log_internal_event(
        request_id=req_id,
        endpoint="/internal/v1/assistant/respond",
        status_code=200,
        latency_ms=latency_ms,
        ruleset_version=DEFAULT_RULESET_VERSION,
        model_version=envelope.meta.modelVersion,
        urgency=envelope.data.safetyCategory.value,
    )
    return envelope



# ---------------------------------------------------------------------------
# Routine‑tips insights endpoint (deterministic fallback – Phase 5)
# ---------------------------------------------------------------------------

from src.insights.contracts import RoutineTipsRequest, RoutineTipsEnvelope

@router.post(
    "/insights/routine-tips",
    response_model=RoutineTipsEnvelope,
    dependencies=[Depends(verify_service_token)],
)
def generate_routine_tips_insights(
    payload: RoutineTipsRequest,
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> RoutineTipsEnvelope:
    """Generate deterministic routine‑tips based on adherence and reminder patterns.

    This fallback does not call the LLM – it returns heuristic suggestions only.
    """
    req_id = _resolve_request_id(x_request_id, getattr(payload, "requestId", None))
    request.state.request_id = req_id
    insight_service: InsightService = request.app.state.insight_service
    envelope = insight_service.routine_tips(payload, req_id)
    response.headers["X-Request-Id"] = req_id
    log_internal_event(
        request_id=req_id,
        endpoint="/internal/v1/insights/routine-tips",
        status_code=200,
        latency_ms=0.0,
        model_version=envelope.meta.modelVersion,
        ruleset_version=None,
    )
    return envelope


from src.insights.contracts import SymptomRiskRequest, SymptomRiskEnvelope

@router.post(
    "/insights/symptom-risk",
    response_model=SymptomRiskEnvelope,
    dependencies=[Depends(verify_service_token)],
)
def generate_symptom_risk_insights(
    payload: SymptomRiskRequest,
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> SymptomRiskEnvelope:
    """Generate deterministic symptom‑risk observations.

    This fallback simply echoes the supplied ``symptomTrends`` entries and flags
    an urgent finding when any entry contains a truthy ``urgent`` or ``redFlag``
    key.
    """
    req_id = _resolve_request_id(x_request_id, getattr(payload, "requestId", None))
    request.state.request_id = req_id
    insight_service: InsightService = request.app.state.insight_service
    envelope = insight_service.symptom_risk(payload, req_id)
    response.headers["X-Request-Id"] = req_id
    log_internal_event(
        request_id=req_id,
        endpoint="/internal/v1/insights/symptom-risk",
        status_code=200,
        latency_ms=0.0,
        model_version=envelope.meta.modelVersion,
        ruleset_version=None,
    )
    return envelope


from src.insights.service import InsightService
from src.insights.contracts import WeeklyInsightsRequest, WeeklyInsightsEnvelope

@router.post(
    "/insights/weekly",
    response_model=WeeklyInsightsEnvelope,
    dependencies=[Depends(verify_service_token)],
)
def generate_weekly_insights(
    payload: WeeklyInsightsRequest,
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> WeeklyInsightsEnvelope:
    """Generate a deterministic weekly health summary.

    This implementation (Phase 3) does not call the LLM – it returns a fallback
    report based on verified metrics only.
    """
    # Resolve request ID (header takes precedence).
    req_id = _resolve_request_id(x_request_id, getattr(payload, "requestId", None))
    request.state.request_id = req_id

    insight_service: InsightService = request.app.state.insight_service
    envelope = insight_service.generate_weekly(payload, req_id)
    response.headers["X-Request-Id"] = req_id

    # Log the internal event – similar to other endpoints.
    log_internal_event(
        request_id=req_id,
        endpoint="/internal/v1/insights/weekly",
        status_code=200,
        latency_ms=0.0,
        model_version=envelope.meta.modelVersion,
        ruleset_version=None,
    )
    return envelope
