"""FastAPI application entry point for Ranger Med-Core Intelligence Service (inside ml/)."""

from __future__ import annotations

import uuid

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from src.api.config import ApiSettings
from src.api.logging import log_internal_event
from src.api.routes import router as internal_router
from src.assistant.service import AssistantService
from src.capsules.service import CapsuleExplanationService
from src.features import FeatureValidationError
from src.insights.service import InsightService
from src.monitoring import InMemoryRateLimiter, IntelligenceMetricsTracker
from src.predictions.service import PredictionApiService
from src.symptoms.constants import ErrorCode
from src.symptoms.contracts import ErrorDetail, ErrorEnvelope
from src.symptoms.exceptions import SymptomServiceError
from src.symptoms.gemini_client import GeminiClient
from src.symptoms.triage import TriageService


def _request_id_from_request(request: Request) -> str:
    state_id = getattr(request.state, "request_id", None)
    if state_id:
        return str(state_id)
    header_id = request.headers.get("X-Request-Id")
    if header_id and header_id.strip():
        return header_id.strip()
    return str(uuid.uuid4())


def _error_response(
    *,
    request: Request,
    status_code: int,
    code: ErrorCode,
    message: str,
    details: object = None,
) -> JSONResponse:
    req_id = _request_id_from_request(request)
    envelope = ErrorEnvelope(
        error=ErrorDetail(code=code, message=message, details=details),
        requestId=req_id,
    )
    return JSONResponse(
        status_code=status_code,
        content=envelope.model_dump(mode="json"),
        headers={"X-Request-Id": req_id},
    )


class _RequestSizeAndIdMiddleware:
    """Pure ASGI middleware enforcing max request body bytes, rate limit, and X-Request-Id propagation."""

    def __init__(
        self,
        app,
        *,
        max_request_bytes: int,
        rate_limiter: InMemoryRateLimiter | None = None,
        metrics: IntelligenceMetricsTracker | None = None,
    ) -> None:
        self.app = app
        self.max_request_bytes = max_request_bytes
        self.rate_limiter = rate_limiter
        self.metrics = metrics

    async def __call__(self, scope, receive, send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        raw_headers = dict(scope.get("headers", []))
        req_id_bytes = raw_headers.get(b"x-request-id", b"")
        req_id = req_id_bytes.decode("utf-8", errors="ignore").strip() or str(uuid.uuid4())
        scope.setdefault("state", {})["request_id"] = req_id
        path = scope.get("path", "")

        if self.rate_limiter is not None and not path.endswith("/health/live"):
            client_info = scope.get("client")
            caller_key = str(client_info[0]) if client_info else "internal"
            if not self.rate_limiter.allow(caller_key):
                if self.metrics is not None:
                    self.metrics.record_http(endpoint=path, status_code=429)
                resp = JSONResponse(
                    status_code=429,
                    content=ErrorEnvelope(
                        error=ErrorDetail(
                            code=ErrorCode.RATE_LIMITED,
                            message="Intelligence service rate limit exceeded.",
                        ),
                        requestId=req_id,
                    ).model_dump(mode="json"),
                    headers={"X-Request-Id": req_id},
                )
                await resp(scope, receive, send)
                return

        method = scope.get("method", "GET")
        if method in ("POST", "PUT", "PATCH"):
            content_len = raw_headers.get(b"content-length")
            if content_len and int(content_len.decode("ascii", errors="ignore") or "0") > self.max_request_bytes:
                if self.metrics is not None:
                    self.metrics.record_http(endpoint=path, status_code=422)
                resp = JSONResponse(
                    status_code=422,
                    content=ErrorEnvelope(
                        error=ErrorDetail(
                            code=ErrorCode.VALIDATION_ERROR,
                            message=f"Request body exceeds maximum size of {self.max_request_bytes} bytes.",
                        ),
                        requestId=req_id,
                    ).model_dump(mode="json"),
                    headers={"X-Request-Id": req_id},
                )
                await resp(scope, receive, send)
                return

        async def send_with_request_id(message) -> None:
            if message["type"] == "http.response.start":
                if self.metrics is not None:
                    self.metrics.record_http(endpoint=path, status_code=int(message.get("status", 200)))
                headers = list(message.get("headers", []))
                if not any(k.lower() == b"x-request-id" for k, _ in headers):
                    headers.append((b"x-request-id", req_id.encode("utf-8")))
                message["headers"] = headers
            await send(message)

        await self.app(scope, receive, send_with_request_id)


def create_app(
    *,
    triage_service: TriageService | None = None,
    assistant_service: AssistantService | None = None,
    insight_service: InsightService | None = None,
    capsule_service: CapsuleExplanationService | None = None,
    prediction_api_service: PredictionApiService | None = None,
    service_token: str | None = None,
    enable_llm: bool | None = None,
    rate_limit_max_requests: int | None = None,
    rate_limit_window_seconds: int | None = None,
) -> FastAPI:
    """Create the configured FastAPI app using envelope error handlers and internal routes."""
    settings = ApiSettings.from_env(service_token_override=service_token)
    llm_enabled = settings.enable_llm_explanations if enable_llm is None else enable_llm
    metrics = IntelligenceMetricsTracker()
    limiter = InMemoryRateLimiter(
        max_requests=(
            rate_limit_max_requests
            if rate_limit_max_requests is not None
            else settings.rate_limit_max_requests
        ),
        window_seconds=(
            rate_limit_window_seconds
            if rate_limit_window_seconds is not None
            else settings.rate_limit_window_seconds
        ),
    )

    app = FastAPI(
        title="Ranger Med-Core Intelligence Service",
        version=settings.service_version,
        docs_url=None,
        redoc_url=None,
    )
    app.state.service_token = settings.service_token
    app.state.max_request_bytes = settings.max_request_bytes
    app.state.metrics = metrics
    shared_gemini_client = (
        GeminiClient(model=settings.gemini_model) if llm_enabled else None
    )
    app.state.triage_service = triage_service or TriageService(
        gemini_client=shared_gemini_client,
        enable_llm=llm_enabled,
    )
    app.state.assistant_service = assistant_service or AssistantService(
        gemini_client=shared_gemini_client,
        enable_llm=llm_enabled,
    )
    app.state.insight_service = insight_service or InsightService(
        gemini_client=shared_gemini_client,
        enable_llm=llm_enabled,
    )
    app.state.capsule_service = capsule_service or CapsuleExplanationService(
        gemini_client=shared_gemini_client,
        enable_llm=llm_enabled,
    )
    app.state.prediction_api_service = prediction_api_service or PredictionApiService()
    app.add_middleware(
        _RequestSizeAndIdMiddleware,
        max_request_bytes=settings.max_request_bytes,
        rate_limiter=limiter,
        metrics=metrics,
    )

    @app.exception_handler(SymptomServiceError)
    async def handle_symptom_service_error(request: Request, exc: SymptomServiceError) -> JSONResponse:
        req_id = _request_id_from_request(request)
        log_internal_event(
            request_id=req_id,
            endpoint=request.url.path,
            status_code=exc.status_code,
            latency_ms=0.0,
            error_code=exc.code.value,
        )
        return _error_response(
            request=request,
            status_code=exc.status_code,
            code=exc.code,
            message=exc.message,
            details=exc.details,
        )

    @app.exception_handler(FeatureValidationError)
    async def handle_feature_validation_error(
        request: Request, exc: FeatureValidationError
    ) -> JSONResponse:
        req_id = _request_id_from_request(request)
        log_internal_event(
            request_id=req_id,
            endpoint=request.url.path,
            status_code=422,
            latency_ms=0.0,
            error_code=ErrorCode.VALIDATION_ERROR.value,
        )
        return _error_response(
            request=request,
            status_code=422,
            code=ErrorCode.VALIDATION_ERROR,
            message=str(exc),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
        req_id = _request_id_from_request(request)
        safe_fields = [
            {"loc": [str(part) for part in err.get("loc", ())], "type": err.get("type")}
            for err in exc.errors()
        ]
        log_internal_event(
            request_id=req_id,
            endpoint=request.url.path,
            status_code=422,
            latency_ms=0.0,
            error_code=ErrorCode.VALIDATION_ERROR.value,
        )
        return _error_response(
            request=request,
            status_code=422,
            code=ErrorCode.VALIDATION_ERROR,
            message="Invalid symptom request payload.",
            details={"fields": safe_fields},
        )

    @app.exception_handler(HTTPException)
    async def handle_http_exception(request: Request, exc: HTTPException) -> JSONResponse:
        code = ErrorCode.UNAUTHORIZED if exc.status_code == 401 else ErrorCode.INTERNAL_ERROR
        return _error_response(
            request=request,
            status_code=exc.status_code,
            code=code,
            message=str(exc.detail),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, _exc: Exception) -> JSONResponse:
        req_id = _request_id_from_request(request)
        log_internal_event(
            request_id=req_id,
            endpoint=request.url.path,
            status_code=500,
            latency_ms=0.0,
            error_code=ErrorCode.INTERNAL_ERROR.value,
        )
        return _error_response(
            request=request,
            status_code=500,
            code=ErrorCode.INTERNAL_ERROR,
            message="Internal intelligence service error.",
        )

    app.include_router(internal_router)
    return app


app = create_app()
