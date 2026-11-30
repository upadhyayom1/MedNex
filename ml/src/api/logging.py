"""Privacy-safe structured logging (never logs symptom prose, notes, or secrets)."""

from __future__ import annotations

import json
import logging
from typing import Any

_logger = logging.getLogger("mednex.intelligence")


def log_internal_event(
    *,
    request_id: str,
    endpoint: str,
    status_code: int,
    latency_ms: float,
    ruleset_version: str | None = None,
    model_version: str | None = None,
    urgency: str | None = None,
    error_code: str | None = None,
) -> None:
    """Emit a metadata-only structured log record without clinical prose or PII."""
    payload: dict[str, Any] = {
        "requestId": request_id,
        "endpoint": endpoint,
        "statusCode": status_code,
        "latencyMs": round(latency_ms, 2),
    }
    if ruleset_version:
        payload["rulesetVersion"] = ruleset_version
    if model_version:
        payload["modelVersion"] = model_version
    if urgency:
        payload["urgency"] = urgency
    if error_code:
        payload["errorCode"] = error_code
    _logger.info(json.dumps(payload))
