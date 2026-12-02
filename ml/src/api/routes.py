"""Internal FastAPI routes for health checks and Symptom Checker assess/reassess."""

from __future__ import annotations

import time
import uuid

from fastapi import APIRouter, Depends, Header, Request, Response

from src.api.auth import verify_service_token
from src.api.logging import log_internal_event
from src.assistant.contracts import AssistantRespondEnvelope, AssistantRespondRequest
from src.assistant.service import AssistantService
from src.capsules.contracts import CapsuleExplainEnvelope, CapsuleExplainRequest
from src.capsules.service import CapsuleExplanationService
from src.insights.contracts import (
    RoutineTipsEnvelope,
    RoutineTipsRequest,
    SymptomRiskEnvelope,
    SymptomRiskRequest,
    WeeklyInsightsEnvelope,
    WeeklyInsightsRequest,
)
from src.insights.service import InsightService
from src.predictions.contracts import (
    ExplainPredictionRequest,
    MissedDoseBatchRequest,
    MissedDoseSingleRequest,
    ModelMetadataEnvelope,
    PredictionBatchEnvelope,
    PredictionExplainEnvelope,
    PredictionSingleEnvelope,
)
from src.predictions.service import PredictionApiService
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


def _get_insight_service(request: Request) -> InsightService:
    return request.app.state.insight_service


def _get_capsule_service(request: Request) -> CapsuleExplanationService:
    return request.app.state.capsule_service


def _get_prediction_service(request: Request) -> PredictionApiService:
    return request.app.state.prediction_api_service


def _record_route_inference(
    request: Request,
    *,
    endpoint: str,
    model_version: str | None = None,
    fallback: bool = False,
    risk_band: str | None = None,
    probability: float | None = None,
) -> None:
    metrics = getattr(request.app.state, "metrics", None)
    if metrics is not None:
        metrics.record_inference(
            endpoint=endpoint,
            model_version=model_version,
            fallback=fallback,
            risk_band=risk_band,
            probability=probability,
        )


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
    """Readiness status for model registry, ruleset, catalog, and optional Gemini client."""
    req_id = _resolve_request_id(x_request_id)
    response.headers["X-Request-Id"] = req_id
    triage: TriageService = _get_triage_service(request)
    pred_service: PredictionApiService = _get_prediction_service(request)
    gemini = triage.gemini_client
    llm_configured = bool(triage.enable_llm and gemini and gemini.is_configured)
    model_status = pred_service.model_status()
    return {
        "data": {
            "status": "ready",
            "modelStatus": model_status,
            "rulesetVersion": triage.safety_rules.ruleset_version,
            "catalogVersion": triage.catalog.catalog_version,
            "llmConfigured": llm_configured,
            "llmProvider": "gemini",
            "llmModel": gemini.model if llm_configured else None,
        },
        "meta": ResponseMeta(
            requestId=req_id,
            serviceVersion=SERVICE_VERSION,
            rulesetVersion=triage.safety_rules.ruleset_version,
        ).model_dump(mode="json"),
    }


@router.get(
    "/metadata/metrics",
    dependencies=[Depends(verify_service_token)],
)
def intelligence_metrics(
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> dict[str, object]:
    """Return privacy-safe aggregate service metrics (volume, fallback rate, risk bands)."""
    req_id = _resolve_request_id(x_request_id)
    request.state.request_id = req_id
    response.headers["X-Request-Id"] = req_id
    metrics = getattr(request.app.state, "metrics", None)
    snapshot = metrics.snapshot() if metrics is not None else {}
    return {
        "data": snapshot,
        "meta": ResponseMeta(
            requestId=req_id,
            serviceVersion=SERVICE_VERSION,
        ).model_dump(mode="json"),
    }


@router.get(
    "/metadata/models",
    response_model=ModelMetadataEnvelope,
    dependencies=[Depends(verify_service_token)],
)
def model_metadata(
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> ModelMetadataEnvelope:
    """Expose loaded/approved ML model registry metadata, schema version, and fallback state."""
    req_id = _resolve_request_id(x_request_id)
    request.state.request_id = req_id
    response.headers["X-Request-Id"] = req_id
    pred_service = _get_prediction_service(request)
    desc = pred_service.describe_models()
    return ModelMetadataEnvelope(
        data=desc,
        meta=ResponseMeta(
            requestId=req_id,
            serviceVersion=SERVICE_VERSION,
            modelVersion=str(desc.get("active_version") or desc.get("baselineModelVersion")),
        ),
    )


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
    _record_route_inference(
        request,
        endpoint="/internal/v1/assistant/respond",
        model_version=envelope.meta.modelVersion,
        fallback=envelope.data.fallback,
    )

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
    """Generate personalized routine tips using Gemini when enabled, with deterministic fallback."""
    started = time.perf_counter()
    req_id = _resolve_request_id(x_request_id, payload.requestId)
    request.state.request_id = req_id
    insight_service = _get_insight_service(request)
    envelope = insight_service.routine_tips(payload, req_id)
    response.headers["X-Request-Id"] = req_id
    _record_route_inference(
        request,
        endpoint="/internal/v1/insights/routine-tips",
        model_version=envelope.meta.modelVersion,
        fallback=envelope.data.fallback,
    )
    log_internal_event(
        request_id=req_id,
        endpoint="/internal/v1/insights/routine-tips",
        status_code=200,
        latency_ms=(time.perf_counter() - started) * 1000.0,
        model_version=envelope.meta.modelVersion,
        ruleset_version=None,
    )
    return envelope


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
    """Analyze symptom trends with deterministic red-flag safety gating and optional Gemini phrasing."""
    started = time.perf_counter()
    req_id = _resolve_request_id(x_request_id, payload.requestId)
    request.state.request_id = req_id
    insight_service = _get_insight_service(request)
    envelope = insight_service.symptom_risk(payload, req_id)
    response.headers["X-Request-Id"] = req_id
    _record_route_inference(
        request,
        endpoint="/internal/v1/insights/symptom-risk",
        model_version=envelope.meta.modelVersion,
        fallback=envelope.data.fallback,
    )
    log_internal_event(
        request_id=req_id,
        endpoint="/internal/v1/insights/symptom-risk",
        status_code=200,
        latency_ms=(time.perf_counter() - started) * 1000.0,
        model_version=envelope.meta.modelVersion,
        ruleset_version=DEFAULT_RULESET_VERSION,
        urgency=envelope.data.urgency.value,
    )
    return envelope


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
    """Generate a weekly health summary using verified metrics, Gemini when enabled, and deterministic fallback."""
    started = time.perf_counter()
    req_id = _resolve_request_id(x_request_id, payload.requestId)
    request.state.request_id = req_id
    insight_service = _get_insight_service(request)
    envelope = insight_service.generate_weekly(payload, req_id)
    response.headers["X-Request-Id"] = req_id
    _record_route_inference(
        request,
        endpoint="/internal/v1/insights/weekly",
        model_version=envelope.meta.modelVersion,
        fallback=envelope.data.fallback,
    )
    log_internal_event(
        request_id=req_id,
        endpoint="/internal/v1/insights/weekly",
        status_code=200,
        latency_ms=(time.perf_counter() - started) * 1000.0,
        model_version=envelope.meta.modelVersion,
        ruleset_version=DEFAULT_RULESET_VERSION,
    )
    return envelope


@router.post(
    "/capsules/explain",
    response_model=CapsuleExplainEnvelope,
    dependencies=[Depends(verify_service_token)],
)
def explain_capsule(
    payload: CapsuleExplainRequest,
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> CapsuleExplainEnvelope:
    """Explain registered capsule metadata cleanly, distinguishing entered vs verified facts."""
    started = time.perf_counter()
    req_id = _resolve_request_id(x_request_id, payload.requestId)
    request.state.request_id = req_id
    capsule_service = _get_capsule_service(request)
    envelope = capsule_service.explain(payload, req_id)
    response.headers["X-Request-Id"] = req_id
    _record_route_inference(
        request,
        endpoint="/internal/v1/capsules/explain",
        model_version=envelope.meta.modelVersion,
        fallback=envelope.data.fallback,
    )
    log_internal_event(
        request_id=req_id,
        endpoint="/internal/v1/capsules/explain",
        status_code=200,
        latency_ms=(time.perf_counter() - started) * 1000.0,
        model_version=envelope.meta.modelVersion,
        ruleset_version=None,
    )
    return envelope


@router.post(
    "/predictions/missed-dose",
    response_model=PredictionSingleEnvelope,
    dependencies=[Depends(verify_service_token)],
)
def predict_missed_dose_one(
    payload: MissedDoseSingleRequest,
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> PredictionSingleEnvelope:
    """Predict missed-dose probability for one future occurrence using approved model or baseline."""
    started = time.perf_counter()
    req_id = _resolve_request_id(x_request_id, payload.requestId)
    request.state.request_id = req_id
    pred_service = _get_prediction_service(request)
    envelope = pred_service.predict_one(payload, req_id)
    response.headers["X-Request-Id"] = req_id
    _record_route_inference(
        request,
        endpoint="/internal/v1/predictions/missed-dose",
        model_version=envelope.data.modelVersion,
        fallback=(envelope.data.predictionSource == "BASELINE"),
        risk_band=envelope.data.riskBand,
        probability=envelope.data.missProbability,
    )
    log_internal_event(
        request_id=req_id,
        endpoint="/internal/v1/predictions/missed-dose",
        status_code=200,
        latency_ms=(time.perf_counter() - started) * 1000.0,
        model_version=envelope.meta.modelVersion,
    )
    return envelope


@router.post(
    "/predictions/missed-dose/batch",
    response_model=PredictionBatchEnvelope,
    dependencies=[Depends(verify_service_token)],
)
def predict_missed_dose_batch(
    payload: MissedDoseBatchRequest,
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> PredictionBatchEnvelope:
    """Predict missed-dose probabilities for up to 100 occurrences with per-item error isolation."""
    started = time.perf_counter()
    req_id = _resolve_request_id(x_request_id, payload.requestId)
    request.state.request_id = req_id
    pred_service = _get_prediction_service(request)
    envelope = pred_service.predict_batch(payload, req_id)
    response.headers["X-Request-Id"] = req_id
    for item in envelope.data.results:
        if item.status == "OK":
            _record_route_inference(
                request,
                endpoint="/internal/v1/predictions/missed-dose/batch",
                model_version=item.modelVersion,
                fallback=(item.predictionSource == "BASELINE"),
                risk_band=item.riskBand,
                probability=item.missProbability,
            )
    log_internal_event(
        request_id=req_id,
        endpoint="/internal/v1/predictions/missed-dose/batch",
        status_code=200,
        latency_ms=(time.perf_counter() - started) * 1000.0,
        model_version=envelope.meta.modelVersion,
    )
    return envelope


@router.post(
    "/predictions/explain",
    response_model=PredictionExplainEnvelope,
    dependencies=[Depends(verify_service_token)],
)
def explain_missed_dose_prediction(
    payload: ExplainPredictionRequest,
    request: Request,
    response: Response,
    x_request_id: str | None = Header(default=None, alias="X-Request-Id"),
) -> PredictionExplainEnvelope:
    """Return top interpretable risk factors for a new or stored prediction record."""
    started = time.perf_counter()
    req_id = _resolve_request_id(x_request_id, payload.requestId)
    request.state.request_id = req_id
    pred_service = _get_prediction_service(request)
    envelope = pred_service.explain_prediction(payload, req_id)
    response.headers["X-Request-Id"] = req_id
    log_internal_event(
        request_id=req_id,
        endpoint="/internal/v1/predictions/explain",
        status_code=200,
        latency_ms=(time.perf_counter() - started) * 1000.0,
        model_version=envelope.meta.modelVersion,
    )
    return envelope
