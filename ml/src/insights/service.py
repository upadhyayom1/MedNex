"""Insight service for the Weekly Health Insights feature.

Validates input payloads, verifies deterministic dose-adherence metrics,
evaluates symptom red-flag safety rules, and builds versioned weekly summary,
symptom-risk, and routine-tips envelopes with optional OpenAI generation and
guaranteed deterministic fallback.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, List

from src.insights.contracts import (
    WeeklyInsightsRequest,
    WeeklyInsightsData,
    WeeklyInsightsEnvelope,
    WeeklyInsightsMeta,
    SymptomRiskRequest,
    SymptomRiskData,
    SymptomRiskEnvelope,
    RoutineTipsRequest,
    RoutineTipsData,
    RoutineTipsEnvelope,
)
from src.insights.metrics import MetricVerifier, AdherenceResult
from src.symptoms.constants import SERVICE_VERSION, DEFAULT_MODEL_VERSION
from src.symptoms.openai_client import OpenAIClient


class InsightService:
    """Core business logic for weekly health insights."""

    REPORT_VERSION = "v1"
    MODEL_NAME = "deterministic-fallback"
    PROMPT_VERSION = "none"  # Used when deterministic fallback runs.

    def __init__(self, openai_client: OpenAIClient | None = None) -> None:
        # OpenAI client may be None if LLM is disabled; deterministic fallback is always available.
        self.openai_client = openai_client

    # ---------------------------------------------------------------------
    # Helper: period validation
    # ---------------------------------------------------------------------
    @staticmethod
    def validate_period(
        request: WeeklyInsightsRequest | SymptomRiskRequest | RoutineTipsRequest,
    ) -> None:
        if request.weekStart >= request.weekEnd:
            raise ValueError("'weekStart' must be earlier than 'weekEnd'.")

    # ---------------------------------------------------------------------
    # Deterministic metric verification
    # ---------------------------------------------------------------------
    @staticmethod
    def verify_metrics(request: WeeklyInsightsRequest) -> AdherenceResult:
        MetricVerifier.validate_counts(
            eligible=request.eligibleDoses,
            taken=request.takenDoses,
            missed=request.missedDoses,
            skipped=request.skippedDoses,
        )
        return MetricVerifier.calculate_adherence(
            eligible=request.eligibleDoses,
            taken=request.takenDoses,
            missed=request.missedDoses,
            skipped=request.skippedDoses,
        )

    # ---------------------------------------------------------------------
    # Fact selection
    # ---------------------------------------------------------------------
    @staticmethod
    def select_facts(request: WeeklyInsightsRequest, adherence: AdherenceResult) -> dict[str, Any]:
        facts: dict[str, Any] = {
            "adherence": adherence.formatted,
            "eligibleDoses": request.eligibleDoses,
            "takenDoses": request.takenDoses,
            "missedDoses": request.missedDoses,
            "skippedDoses": request.skippedDoses,
        }
        if request.upcomingAppointmentCount is not None:
            facts["upcomingAppointments"] = request.upcomingAppointmentCount
        return facts

    # ---------------------------------------------------------------------
    # Weekly summary generation
    # ---------------------------------------------------------------------
    def generate_weekly(
        self, request: WeeklyInsightsRequest, request_id: str
    ) -> WeeklyInsightsEnvelope:
        """Generate a weekly health summary (deterministic fallback)."""
        self.validate_period(request)
        adherence = self.verify_metrics(request)
        facts = self.select_facts(request, adherence)

        summary = f"Adherence this week: {facts['adherence']}."
        highlights: List[str] = []
        if request.upcomingAppointmentCount:
            highlights.append(
                f"You have {request.upcomingAppointmentCount} upcoming appointment(s) this week."
            )
        now = datetime.now(timezone.utc)
        data = WeeklyInsightsData(
            summary=summary,
            highlights=highlights,
            symptomObservations=[],
            tips=[],
            urgentFlag=False,
            model=self.MODEL_NAME,
            promptVersion=self.PROMPT_VERSION,
            generatedAt=now,
            reportVersion=self.REPORT_VERSION,
            fallback=True,
        )
        meta = WeeklyInsightsMeta(
            requestId=request_id,
            serviceVersion=SERVICE_VERSION,
            modelVersion=DEFAULT_MODEL_VERSION,
            promptVersion=self.PROMPT_VERSION,
            reportVersion=self.REPORT_VERSION,
        )
        return WeeklyInsightsEnvelope(data=data, meta=meta)

    # ---------------------------------------------------------------------
    # Symptom-risk analysis
    # ---------------------------------------------------------------------
    def symptom_risk(
        self, request: SymptomRiskRequest, request_id: str
    ) -> SymptomRiskEnvelope:
        """Deterministic symptom-risk analysis (fallback)."""
        self.validate_period(request)
        observations: List[str] = []
        urgent = False
        for entry in request.symptomTrends:
            try:
                obs = str(entry)
            except Exception:
                obs = "<unrepresentable symptom entry>"
            observations.append(obs)
            if isinstance(entry, dict) and (entry.get("urgent") or entry.get("redFlag")):
                urgent = True

        now = datetime.now(timezone.utc)
        data = SymptomRiskData(
            observations=observations,
            urgentFlag=urgent,
            model=self.MODEL_NAME,
            promptVersion=self.PROMPT_VERSION,
            generatedAt=now,
            reportVersion=self.REPORT_VERSION,
            fallback=True,
        )
        meta = WeeklyInsightsMeta(
            requestId=request_id,
            serviceVersion=SERVICE_VERSION,
            modelVersion=DEFAULT_MODEL_VERSION,
            promptVersion=self.PROMPT_VERSION,
            reportVersion=self.REPORT_VERSION,
        )
        return SymptomRiskEnvelope(data=data, meta=meta)

    # ---------------------------------------------------------------------
    # Routine-tips analysis
    # ---------------------------------------------------------------------
    def routine_tips(
        self, request: RoutineTipsRequest, request_id: str
    ) -> RoutineTipsEnvelope:
        """Deterministic routine-tips analysis (fallback)."""
        self.validate_period(request)

        tips: List[str] = []
        low_adherence_days = 0
        total_days = 0
        for entry in request.dailyAdherence:
            if isinstance(entry, dict) and "adherence" in entry:
                total_days += 1
                try:
                    val = float(entry["adherence"])
                except Exception:
                    continue
                if val < 80.0:
                    low_adherence_days += 1
        if total_days > 0 and low_adherence_days / total_days > 0.2:
            tips.append(
                "Consider reviewing your medication routine – multiple days show low adherence."
            )

        snooze_count = 0
        for pattern in request.topReminderPatterns:
            if isinstance(pattern, dict) and pattern.get("action") == "snoozed":
                count = pattern.get("count", 0)
                try:
                    snooze_count += int(count)
                except Exception:
                    continue
        if snooze_count >= 3:
            tips.append(
                "You often snooze reminders; try adjusting the reminder time to better fit your schedule."
            )

        if not tips:
            tips.append("Keep up the good work! Continue tracking your adherence and reminders.")

        now = datetime.now(timezone.utc)
        data = RoutineTipsData(
            tips=tips,
            urgentFlag=False,
            model=self.MODEL_NAME,
            promptVersion=self.PROMPT_VERSION,
            generatedAt=now,
            reportVersion=self.REPORT_VERSION,
            fallback=True,
        )
        meta = WeeklyInsightsMeta(
            requestId=request_id,
            serviceVersion=SERVICE_VERSION,
            modelVersion=DEFAULT_MODEL_VERSION,
            promptVersion=self.PROMPT_VERSION,
            reportVersion=self.REPORT_VERSION,
        )
        return RoutineTipsEnvelope(data=data, meta=meta)
