"""Insight service for Weekly Health Insights, Symptom Risk, and Routine Tips.

Combines deterministic metric verification and red-flag safety checks with
optional structured Gemini generation (`GeminiClient.generate_json`) and
post-generation safety validation (`SafetyService.postcheck`), always falling back
deterministically when Gemini is disabled, unconfigured, unavailable, or unsafe.
"""

from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Any, List, Optional

from src.assistant.safety import SafetyService
from src.insights.contracts import (
    RoutineTipsData,
    RoutineTipsEnvelope,
    RoutineTipsLLMOutput,
    RoutineTipsRequest,
    SymptomRiskData,
    SymptomRiskEnvelope,
    SymptomRiskLLMOutput,
    SymptomRiskRequest,
    WeeklyInsightsData,
    WeeklyInsightsEnvelope,
    WeeklyInsightsLLMOutput,
    WeeklyInsightsMeta,
    WeeklyInsightsRequest,
    _validate_optional_period,
)
from src.insights.metrics import AdherenceResult, MetricVerifier
from src.insights.prompts import (
    ROUTINE_TIPS_PROMPT_VERSION,
    SYMPTOM_RISK_PROMPT_VERSION,
    WEEKLY_PROMPT_VERSION,
    routine_tips_v1,
    symptom_risk_v1,
    weekly_insights_v1,
)
from src.symptoms.constants import (
    DEFAULT_MODEL_VERSION,
    SERVICE_VERSION,
    URGENCY_PRECEDENCE,
    UrgencyLevel,
)
from src.symptoms.gemini_client import GeminiClient
from src.symptoms.safety_rules import SafetyRules

_DEFAULT_UNCERTAINTY = (
    "Symptom trend observations are derived from self-reported logs only "
    "and are not a medical diagnosis."
)
_FALSE_ADHERENCE_PCT_RE = re.compile(r"\b\d{1,3}(?:\.\d+)?\s*%\s*adherence\b", re.I)


class InsightService:
    """Core business logic for weekly health insights, symptom risk, and routine tips."""

    REPORT_VERSION = "v1"
    MODEL_NAME = "deterministic-fallback"
    PROMPT_VERSION = "none"

    def __init__(
        self,
        gemini_client: GeminiClient | None = None,
        *,
        enable_llm: bool = True,
        safety_rules: SafetyRules | None = None,
    ) -> None:
        self.gemini_client = gemini_client
        self.enable_llm = enable_llm
        self.safety_rules = safety_rules or SafetyRules.from_json()

    # ------------------------------------------------------------------
    # Validation & helper utilities
    # ------------------------------------------------------------------
    @staticmethod
    def validate_period(
        request: WeeklyInsightsRequest | SymptomRiskRequest | RoutineTipsRequest,
    ) -> None:
        _validate_optional_period(request.weekStart, request.weekEnd)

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

    @staticmethod
    def select_facts(request: WeeklyInsightsRequest, adherence: AdherenceResult) -> dict[str, Any]:
        facts: dict[str, Any] = {
            "adherence": adherence.formatted,
            "eligibleDoses": request.eligibleDoses,
            "takenDoses": request.takenDoses,
            "missedDoses": request.missedDoses,
            "skippedDoses": request.skippedDoses,
        }
        appt_count = request.effective_appointment_count
        if appt_count is not None:
            facts["upcomingAppointments"] = appt_count
        if request.missedStreak is not None:
            facts["missedStreak"] = request.missedStreak
        if request.symptomCount is not None:
            facts["symptomCount"] = request.symptomCount
        if request.averageSeverity is not None:
            facts["averageSeverity"] = request.averageSeverity
        return facts

    def _is_llm_available(self, consent_flags: dict[str, Any] | None = None) -> bool:
        if consent_flags:
            for key in ("insightsEnabled", "aiInsightsEnabled", "healthInsights", "enabled"):
                if consent_flags.get(key) is False:
                    return False
        return bool(self.enable_llm and self.gemini_client is not None and self.gemini_client.is_configured)

    def _detect_symptom_red_flags(
        self,
        entries: List[Any],
        *,
        average_severity: float | None = None,
    ) -> tuple[bool, UrgencyLevel]:
        """Run deterministic urgent/red-flag checks over symptom trend entries."""
        if not entries:
            if average_severity is not None and average_severity >= 8.0:
                return True, UrgencyLevel.URGENT
            return False, UrgencyLevel.UNCERTAIN

        highest: UrgencyLevel | None = None
        for entry in entries:
            text_parts: list[str] = []
            severity_val: float | None = None

            if isinstance(entry, dict):
                if entry.get("urgent") or entry.get("redFlag"):
                    candidate = UrgencyLevel.URGENT
                    if highest is None or URGENCY_PRECEDENCE[candidate] > URGENCY_PRECEDENCE[highest]:
                        highest = candidate

                raw_urgency = entry.get("urgency")
                if isinstance(raw_urgency, str) and raw_urgency.upper() in ("EMERGENCY", "URGENT"):
                    candidate = UrgencyLevel(raw_urgency.upper())
                    if highest is None or URGENCY_PRECEDENCE[candidate] > URGENCY_PRECEDENCE[highest]:
                        highest = candidate

                for k in ("name", "symptomName", "symptom", "label", "notes"):
                    val = entry.get(k)
                    if isinstance(val, str) and val.strip():
                        text_parts.append(val.strip())

                for sev_key in ("severity", "maxSeverity", "averageSeverity"):
                    raw_sev = entry.get(sev_key)
                    if isinstance(raw_sev, (int, float)) and not isinstance(raw_sev, bool):
                        severity_val = float(raw_sev)
                        break
            elif isinstance(entry, str) and entry.strip():
                text_parts.append(entry.strip())

            combined_entry_text = " ".join(text_parts)
            if combined_entry_text:
                for rule in self.safety_rules.rules:
                    if rule.phrase_patterns and any(p.search(combined_entry_text) for p in rule.phrase_patterns):
                        if severity_val is None or severity_val >= rule.min_severity:
                            if highest is None or URGENCY_PRECEDENCE[rule.urgency] > URGENCY_PRECEDENCE[highest]:
                                highest = rule.urgency

            if severity_val is not None and severity_val >= 8.0:
                candidate = UrgencyLevel.URGENT
                if highest is None or URGENCY_PRECEDENCE[candidate] > URGENCY_PRECEDENCE[highest]:
                    highest = candidate

        if average_severity is not None and average_severity >= 8.0:
            candidate = UrgencyLevel.URGENT
            if highest is None or URGENCY_PRECEDENCE[candidate] > URGENCY_PRECEDENCE[highest]:
                highest = candidate

        if highest is None:
            highest = UrgencyLevel.ROUTINE

        urgent_flag = highest in (UrgencyLevel.EMERGENCY, UrgencyLevel.URGENT)
        return urgent_flag, highest

    @staticmethod
    def _is_llm_output_safe(
        texts: list[str],
        *,
        deterministic_urgent: bool,
        llm_urgent: bool,
        deterministic_urgency: UrgencyLevel | None = None,
        llm_urgency: UrgencyLevel | None = None,
        eligible_doses: int | None = None,
    ) -> bool:
        combined = " ".join(t for t in texts if t)
        if not combined.strip():
            return False

        postcheck = SafetyService.postcheck(combined)
        if not postcheck.is_safe:
            return False

        if deterministic_urgent and not llm_urgent:
            return False

        if deterministic_urgency is not None and llm_urgency is not None:
            if URGENCY_PRECEDENCE[llm_urgency] < URGENCY_PRECEDENCE[deterministic_urgency]:
                return False

        if eligible_doses == 0 and _FALSE_ADHERENCE_PCT_RE.search(combined):
            return False

        return True

    @staticmethod
    def _build_meta(
        *,
        request_id: str,
        model_version: str,
        prompt_version: str,
        report_version: str,
    ) -> WeeklyInsightsMeta:
        return WeeklyInsightsMeta(
            requestId=request_id,
            serviceVersion=SERVICE_VERSION,
            modelVersion=model_version,
            promptVersion=prompt_version,
            reportVersion=report_version,
        )

    @staticmethod
    def _format_symptom_entry(entry: Any) -> str:
        if isinstance(entry, dict):
            name = entry.get("name") or entry.get("symptomName") or entry.get("symptom")
            date_val = entry.get("date")
            freq = entry.get("frequency") or entry.get("count")
            sev = entry.get("severity") or entry.get("averageSeverity")
            parts: list[str] = []
            if name:
                parts.append(str(name))
            elif date_val:
                parts.append(f"Entries on {date_val}")
            if freq is not None:
                parts.append(f"count: {freq}")
            if sev is not None:
                parts.append(f"severity: {sev}/10")
            if parts:
                return " — ".join(parts)
        try:
            return str(entry)
        except Exception:
            return "<unrepresentable symptom entry>"

    # ------------------------------------------------------------------
    # Weekly summary generation
    # ------------------------------------------------------------------
    def generate_weekly(
        self, request: WeeklyInsightsRequest, request_id: str
    ) -> WeeklyInsightsEnvelope:
        """Generate a weekly health summary using Gemini when available, else deterministic fallback."""
        self.validate_period(request)
        adherence = self.verify_metrics(request)
        facts = self.select_facts(request, adherence)
        det_urgent, _ = self._detect_symptom_red_flags(
            request.symptomTrends,
            average_severity=request.averageSeverity,
        )
        now = datetime.now(timezone.utc)

        if self._is_llm_available(request.consentFlags):
            assert self.gemini_client is not None
            llm_payload = {
                "instruction": weekly_insights_v1["user_template"],
                "facts": facts,
                "dailyAdherence": request.dailyAdherence[:14],
                "symptomTrends": request.symptomTrends[:15],
                "topReminderPatterns": request.topReminderPatterns[:10],
                "deterministicUrgentFlag": det_urgent,
            }
            res = self.gemini_client.generate_json(
                system_prompt=weekly_insights_v1["system"],
                user_payload=llm_payload,
                response_model=WeeklyInsightsLLMOutput,
                prompt_version=WEEKLY_PROMPT_VERSION,
            )
            if res.succeeded and isinstance(res.parsed, WeeklyInsightsLLMOutput):
                out = res.parsed
                if self._is_llm_output_safe(
                    [out.summary, *out.highlights, *out.symptomObservations, *out.tips],
                    deterministic_urgent=det_urgent,
                    llm_urgent=out.urgentFlag,
                    eligible_doses=request.eligibleDoses,
                ):
                    model_id = res.model_identifier or DEFAULT_MODEL_VERSION
                    prompt_ver = res.prompt_version or WEEKLY_PROMPT_VERSION
                    data = WeeklyInsightsData(
                        summary=out.summary,
                        highlights=out.highlights[:10],
                        symptomObservations=out.symptomObservations[:10],
                        tips=out.tips[:10],
                        urgentFlag=bool(det_urgent or out.urgentFlag),
                        model=model_id,
                        promptVersion=prompt_ver,
                        generatedAt=now,
                        reportVersion=self.REPORT_VERSION,
                        fallback=False,
                    )
                    return WeeklyInsightsEnvelope(
                        data=data,
                        meta=self._build_meta(
                            request_id=request_id,
                            model_version=model_id,
                            prompt_version=prompt_ver,
                            report_version=self.REPORT_VERSION,
                        ),
                    )

        # Deterministic fallback
        if request.eligibleDoses == 0:
            summary = "Insufficient finalized dose data for this week to compute an adherence percentage."
        else:
            summary = (
                f"Adherence this week: {facts['adherence']} "
                f"({request.takenDoses} of {request.eligibleDoses} eligible doses taken)."
            )

        highlights: List[str] = []
        appt_count = request.effective_appointment_count
        if appt_count:
            highlights.append(f"You have {appt_count} upcoming or scheduled appointment(s) this week.")
        if request.missedStreak and request.missedStreak >= 2:
            highlights.append(f"Longest consecutive missed streak recorded: {request.missedStreak} dose(s).")

        symptom_observations: List[str] = [
            self._format_symptom_entry(entry) for entry in request.symptomTrends[:5]
        ]
        if not symptom_observations and request.symptomCount is not None:
            if request.symptomCount > 0:
                sev_txt = f" (avg severity {request.averageSeverity}/10)" if request.averageSeverity is not None else ""
                symptom_observations.append(
                    f"{request.symptomCount} self-reported symptom entry(ies) logged{sev_txt}."
                )
            else:
                symptom_observations.append(
                    "No self-reported symptoms logged during this period (missing logs do not imply clinical status)."
                )

        tips: List[str] = []
        if request.missedDoses > 0:
            tips.append("Consider reviewing your reminder lead times to help reduce missed doses.")
        else:
            tips.append("Keep up your current reminder routine and follow your prescribed schedule.")

        data = WeeklyInsightsData(
            summary=summary,
            highlights=highlights,
            symptomObservations=symptom_observations,
            tips=tips,
            urgentFlag=det_urgent,
            model=self.MODEL_NAME,
            promptVersion=self.PROMPT_VERSION,
            generatedAt=now,
            reportVersion=self.REPORT_VERSION,
            fallback=True,
        )
        return WeeklyInsightsEnvelope(
            data=data,
            meta=self._build_meta(
                request_id=request_id,
                model_version=DEFAULT_MODEL_VERSION,
                prompt_version=self.PROMPT_VERSION,
                report_version=self.REPORT_VERSION,
            ),
        )

    # ------------------------------------------------------------------
    # Symptom-risk analysis
    # ------------------------------------------------------------------
    def symptom_risk(
        self, request: SymptomRiskRequest, request_id: str
    ) -> SymptomRiskEnvelope:
        """Analyze recurring symptom trends with deterministic red-flag gating and optional Gemini phrasing."""
        self.validate_period(request)
        trends = request.combined_trends
        det_urgent, det_urgency = self._detect_symptom_red_flags(trends)
        now = datetime.now(timezone.utc)

        if self._is_llm_available():
            assert self.gemini_client is not None
            llm_payload = {
                "instruction": symptom_risk_v1["user_template"],
                "symptomTrends": trends[:20],
                "assessmentCount": len(request.assessmentIds),
                "deterministicUrgentFlag": det_urgent,
                "deterministicUrgency": det_urgency.value,
            }
            res = self.gemini_client.generate_json(
                system_prompt=symptom_risk_v1["system"],
                user_payload=llm_payload,
                response_model=SymptomRiskLLMOutput,
                prompt_version=SYMPTOM_RISK_PROMPT_VERSION,
            )
            if res.succeeded and isinstance(res.parsed, SymptomRiskLLMOutput):
                out = res.parsed
                effective_urgency = out.urgency or det_urgency
                if URGENCY_PRECEDENCE[det_urgency] > URGENCY_PRECEDENCE[effective_urgency]:
                    effective_urgency = det_urgency
                uncertainty_text = out.uncertainty or _DEFAULT_UNCERTAINTY
                if self._is_llm_output_safe(
                    [*out.observations, uncertainty_text],
                    deterministic_urgent=det_urgent,
                    llm_urgent=out.urgentFlag,
                    deterministic_urgency=det_urgency,
                    llm_urgency=out.urgency,
                ):
                    model_id = res.model_identifier or DEFAULT_MODEL_VERSION
                    prompt_ver = res.prompt_version or SYMPTOM_RISK_PROMPT_VERSION
                    data = SymptomRiskData(
                        observations=out.observations[:10],
                        urgentFlag=bool(det_urgent or out.urgentFlag),
                        urgency=effective_urgency,
                        uncertainty=uncertainty_text,
                        model=model_id,
                        promptVersion=prompt_ver,
                        generatedAt=now,
                        reportVersion=self.REPORT_VERSION,
                        fallback=False,
                    )
                    return SymptomRiskEnvelope(
                        data=data,
                        meta=self._build_meta(
                            request_id=request_id,
                            model_version=model_id,
                            prompt_version=prompt_ver,
                            report_version=self.REPORT_VERSION,
                        ),
                    )

        # Deterministic fallback
        observations: List[str] = [self._format_symptom_entry(entry) for entry in trends[:10]]
        if not observations:
            observations.append(
                "No self-reported symptom trends were provided for this period; missing logs do not rule out symptoms."
            )
        if det_urgent:
            observations.append(
                "Urgent or high-severity pattern detected in logged entries; contact a clinician or seek urgent medical care promptly."
            )

        data = SymptomRiskData(
            observations=observations[:10],
            urgentFlag=det_urgent,
            urgency=det_urgency,
            uncertainty=_DEFAULT_UNCERTAINTY,
            model=self.MODEL_NAME,
            promptVersion=self.PROMPT_VERSION,
            generatedAt=now,
            reportVersion=self.REPORT_VERSION,
            fallback=True,
        )
        return SymptomRiskEnvelope(
            data=data,
            meta=self._build_meta(
                request_id=request_id,
                model_version=DEFAULT_MODEL_VERSION,
                prompt_version=self.PROMPT_VERSION,
                report_version=self.REPORT_VERSION,
            ),
        )

    # ------------------------------------------------------------------
    # Routine-tips analysis
    # ------------------------------------------------------------------
    def routine_tips(
        self, request: RoutineTipsRequest, request_id: str
    ) -> RoutineTipsEnvelope:
        """Generate practical routine and reminder tips with optional Gemini generation and deterministic fallback."""
        self.validate_period(request)
        now = datetime.now(timezone.utc)

        if self._is_llm_available():
            assert self.gemini_client is not None
            llm_payload = {
                "instruction": routine_tips_v1["user_template"],
                "dailyAdherence": request.dailyAdherence[:14],
                "topReminderPatterns": request.topReminderPatterns[:10],
                "adherence7dPct": request.adherence7dPct,
                "adherence30dPct": request.adherence30dPct,
                "peakMissHours": request.peakMissHours[:5],
            }
            res = self.gemini_client.generate_json(
                system_prompt=routine_tips_v1["system"],
                user_payload=llm_payload,
                response_model=RoutineTipsLLMOutput,
                prompt_version=ROUTINE_TIPS_PROMPT_VERSION,
            )
            if res.succeeded and isinstance(res.parsed, RoutineTipsLLMOutput):
                out = res.parsed
                if self._is_llm_output_safe(
                    out.tips,
                    deterministic_urgent=False,
                    llm_urgent=out.urgentFlag,
                ):
                    model_id = res.model_identifier or DEFAULT_MODEL_VERSION
                    prompt_ver = res.prompt_version or ROUTINE_TIPS_PROMPT_VERSION
                    data = RoutineTipsData(
                        tips=out.tips[:10],
                        urgentFlag=False,
                        model=model_id,
                        promptVersion=prompt_ver,
                        generatedAt=now,
                        reportVersion=self.REPORT_VERSION,
                        fallback=False,
                    )
                    return RoutineTipsEnvelope(
                        data=data,
                        meta=self._build_meta(
                            request_id=request_id,
                            model_version=model_id,
                            prompt_version=prompt_ver,
                            report_version=self.REPORT_VERSION,
                        ),
                    )

        # Deterministic fallback heuristics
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

        if (total_days > 0 and low_adherence_days / total_days > 0.2) or (
            request.adherence7dPct is not None and request.adherence7dPct < 80.0
        ):
            tips.append(
                "Consider reviewing your medication routine – recent days show adherence below 80%."
            )

        if request.peakMissHours:
            hours_str = ", ".join(f"{h:02d}:00" for h in request.peakMissHours[:3])
            tips.append(
                f"Most missed doses occurred around {hours_str}; consider adjusting reminder lead times around those hours."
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

        data = RoutineTipsData(
            tips=tips[:10],
            urgentFlag=False,
            model=self.MODEL_NAME,
            promptVersion=self.PROMPT_VERSION,
            generatedAt=now,
            reportVersion=self.REPORT_VERSION,
            fallback=True,
        )
        return RoutineTipsEnvelope(
            data=data,
            meta=self._build_meta(
                request_id=request_id,
                model_version=DEFAULT_MODEL_VERSION,
                prompt_version=self.PROMPT_VERSION,
                report_version=self.REPORT_VERSION,
            ),
        )
