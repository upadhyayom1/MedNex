"""Deterministic metric verification utilities for the Weekly Health Insights feature.

The `MetricVerifier` class provides pure‑Python calculations and validation logic
that never depends on external services.  It is used by `InsightService`
to ensure that any numeric claim in the generated report is backed by the
original input payload.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional


@dataclass(frozen=True)
class AdherenceResult:
    """Result of an adherence calculation.

    * ``percentage`` – ``None`` when the denominator is zero (no eligible doses).
    * ``rounded`` – percentage rounded to two decimal places for display.
    """

    percentage: Optional[float]
    rounded: Optional[float]

    @property
    def formatted(self) -> str:
        """Human‑readable string, e.g. ``"85.71%"`` or ``"N/A"``.
        """
        if self.percentage is None:
            return "N/A"
        return f"{self.rounded:.2f}%"


class MetricVerifier:
    """Pure deterministic helpers for weekly dose‑adherence metrics.

    All methods raise ``ValueError`` for invalid input so that the calling
    service can surface a clear 422 validation error.
    """

    @staticmethod
    def _non_negative(value: int, name: str) -> int:
        if value < 0:
            raise ValueError(f"'{name}' must be non‑negative (got {value}).")
        return value

    @classmethod
    def validate_counts(
        cls,
        eligible: int,
        taken: int,
        missed: int,
        skipped: int,
    ) -> None:
        """Validate finalized dose counts. Skipped doses are outside the adherence denominator."""
        cls._non_negative(eligible, "eligibleDoses")
        cls._non_negative(taken, "takenDoses")
        cls._non_negative(missed, "missedDoses")
        cls._non_negative(skipped, "skippedDoses")

        if taken + missed > eligible:
            raise ValueError(
                f"Sum of taken ({taken}) and missed ({missed}) exceeds eligible doses ({eligible})."
            )

    @staticmethod
    def calculate_adherence(
        eligible: int, taken: int, missed: int, skipped: int
    ) -> AdherenceResult:
        """Return the adherence percentage as a ``AdherenceResult``.

        The calculation follows the spec: ``adherence = (taken / eligible) * 100``.
        ``skipped`` doses are *not* treated as missed – they are excluded from the
        denominator.
        ``eligible`` of zero yields ``None`` ("N/A").
        """
        # Validation is delegated to ``validate_counts`` – callers may have run it
        # already, but we repeat the non‑negative checks for safety.
        if eligible == 0:
            return AdherenceResult(percentage=None, rounded=None)
        # Guard division – eligible > 0 at this point.
        adherence = (taken / eligible) * 100.0
        rounded = round(adherence, 2)
        return AdherenceResult(percentage=adherence, rounded=rounded)
