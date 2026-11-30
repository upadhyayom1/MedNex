"""Insight service for the Weekly Health Insights feature.

Only deterministic calculations are performed here — the OpenAI integration is
added later (Phase 6).  This service validates the payload, computes adherence,
selects a minimal set of facts, and builds a deterministic weekly summary that
conforms to the contracts defined in ``insights.contracts``.
"""

from __future__ import annotations

from datetime import datetime
from typing import List, Any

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

    WeeklyInsightsRequest,
    WeeklyInsightsData,
    WeeklyInsightsEnvelope,
    WeeklyInsightsMeta,
)
from src.insights.metrics import MetricVerifier, AdherenceResult
from src.symptoms.constants import SERVICE_VERSION, DEFAULT_MODEL_VERSION


    def symptom_risk(self, request: SymptomRiskRequest, request_id: str) -> SymptomRiskEnvelope:
        """Deterministic symptom‑risk analysis (fallback).

        The input ``symptomTrends`` is expected to be a list of opaque objects –
        for the deterministic fallback we simply stringify each entry and flag
        an urgent finding if any entry contains a truthy ``urgent`` key.
        """
        # Validate period (reuse existing helper).
        self.validate_period(request)  # type: ignore[arg-type]
        observations: List[str] = []
        urgent = False
        for entry in request.symptomTrends:
            # ``entry`` may be any mapping; we attempt a safe string conversion.
            try:
                obs = str(entry)
            except Exception:
                obs = "<unrepresentable symptom entry>"
            observations.append(obs)
            # Detect urgent flag – look for a key named ``urgent`` or ``redFlag``.
            if isinstance(entry, dict) and (
                entry.get("urgent") or entry.get("redFlag")
            ):
                urgent = True
        data = SymptomRiskData(
            observations=observations,
            urgentFlag=urgent,
            model=self.MODEL_NAME,
            promptVersion=self.PROMPT_VERSION,
            generatedAt=datetime.utcnow(),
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

    """Core business logic for weekly health insights.

    The service is deliberately pure – it does not perform any I/O, database
    queries, or LLM calls.  Those responsibilities live in later phases.
    """

    REPORT_VERSION = "v1"
    MODEL_NAME = "deterministic-fallback"
    PROMPT_VERSION = "none"  # No prompt used in the deterministic fallback.

    def __init__(self, openai_client: OpenAIClient | None = None) -> None:
        # OpenAI client may be None if LLM disabled; deterministic fallback is always available.
        self.openai_client = openai_client

        # No state needed for the deterministic implementation.
        pass

    # ---------------------------------------------------------------------
    # Helper: period validation – re‑uses the same rules as the request model.
    # ---------------------------------------------------------------------
    @staticmethod
    def validate_period(request: WeeklyInsightsRequest) -> None:
        # The request model already validates the period; this method exists so
        # the service can be called directly without a FastAPI model instance.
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
    # Fact selection – for the deterministic fallback we only surface adherence
    # and any obvious counts that are present.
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
        # Include optional fields only when they are provided.
        if request.upcomingAppointmentCount is not None:
            facts["upcomingAppointments"] = request.upcomingAppointmentCount
        return facts

    # ---------------------------------------------------------------------
    # Weekly summary generation – deterministic fallback.
    # ---------------------------------------------------------------------

    def routine_tips(self, request: RoutineTipsRequest, request_id: str) -> RoutineTipsEnvelope:
        """Deterministic routine‑tips analysis (fallback).

        Generates practical suggestions based on simple heuristics over
        ``dailyAdherence`` and ``topReminderPatterns``.  The logic is deliberately
        lightweight – it does not require any external data.
        """
        # Validate period (reuse helper).
        self.validate_period(request)  # type: ignore[arg-type]

        tips: List[str] = []
        urgent = False

        # Simple adherence‑based tip: if more than 20 % of days have low adherence.
        low_adherence_days = 0
        total_days = 0
        for entry in request.dailyAdherence:
            # Expect a mapping like {"date": "2024‑01‑01", "adherence": 75}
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

        # Reminder‑pattern tip: detect frequent snoozes.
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

        # If no specific tip could be generated, provide a generic encouragement.
        if not tips:
            tips.append("Keep up the good work! Continue tracking your adherence and reminders.")

        data = RoutineTipsData(
            tips=tips,
            urgentFlag=urgent,
            model=self.MODEL_NAME,
            promptVersion=self.PROMPT_VERSION,
            generatedAt=datetime.utcnow(),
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

        # Validate period (defensive) and metrics.
        self.validate_period(request)
        adherence = self.verify_metrics(request)
        facts = self.select_facts(request, adherence)

        # Build deterministic textual pieces.
        summary = f"Adherence this week: {facts['adherence']}."
        highlights: List[str] = []
        if request.upcomingAppointmentCount:
            highlights.append(
                f"You have {request.upcomingAppointmentCount} upcoming appointment(s) this week."
            )
        # For now we do not generate symptom observations or tips – they will be
        # added by the LLM in later phases.
        data = WeeklyInsightsData(
            summary=summary,
            highlights=highlights,
            symptomObservations=[],
            tips=[],
            urgentFlag=False,
            model=self.MODEL_NAME,
            promptVersion=self.PROMPT_VERSION,
            generatedAt=datetime.utcnow(),
            reportVersion=self.REPORT_VERSION,
            fallback=True,  # indicates we used the deterministic fallback.
        )
        meta = WeeklyInsightsMeta(
            requestId=request_id,
            serviceVersion=SERVICE_VERSION,
            modelVersion=DEFAULT_MODEL_VERSION,
            promptVersion=self.PROMPT_VERSION,
            reportVersion=self.REPORT_VERSION,
        )
        return WeeklyInsightsEnvelope(data=data, meta=meta)
