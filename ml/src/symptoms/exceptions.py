"""Typed exceptions for the Symptom Checker and internal intelligence API."""

from __future__ import annotations

from typing import Any

from src.symptoms.constants import ErrorCode


class SymptomServiceError(Exception):
    """Base error carrying a stable ErrorCode and HTTP status."""

    def __init__(
        self,
        message: str,
        *,
        code: ErrorCode = ErrorCode.INTERNAL_ERROR,
        status_code: int = 500,
        details: Any = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.details = details


class SymptomValidationError(SymptomServiceError):
    """Raised when symptom request data violates schema or domain rules."""

    def __init__(self, message: str, *, details: Any = None) -> None:
        super().__init__(
            message,
            code=ErrorCode.VALIDATION_ERROR,
            status_code=422,
            details=details,
        )


class AssessmentUnavailableError(SymptomServiceError):
    """Raised when deterministic rules assessment cannot be safely completed."""

    def __init__(self, message: str, *, details: Any = None) -> None:
        super().__init__(
            message,
            code=ErrorCode.MODEL_UNAVAILABLE,
            status_code=503,
            details=details,
        )
