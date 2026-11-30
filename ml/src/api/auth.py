"""Constant-time X-Service-Token authentication for internal intelligence routes."""

from __future__ import annotations

import hmac
from fastapi import Header, Request

from src.symptoms.constants import ErrorCode
from src.symptoms.exceptions import SymptomServiceError


def verify_service_token(
    request: Request,
    x_service_token: str | None = Header(default=None, alias="X-Service-Token"),
) -> None:
    """Reject missing or invalid X-Service-Token using constant-time comparison."""
    expected: str = getattr(request.app.state, "service_token", "")
    if not expected:
        raise SymptomServiceError(
            "Internal service authentication is not configured.",
            code=ErrorCode.UNAUTHORIZED,
            status_code=401,
        )
    if not x_service_token:
        raise SymptomServiceError(
            "Missing X-Service-Token header.",
            code=ErrorCode.UNAUTHORIZED,
            status_code=401,
        )
    if not hmac.compare_digest(x_service_token.encode("utf-8"), expected.encode("utf-8")):
        raise SymptomServiceError(
            "Invalid X-Service-Token.",
            code=ErrorCode.FORBIDDEN,
            status_code=403,
        )
