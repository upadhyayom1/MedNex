"""Enums, versions, and bounded limits for the AI Health Assistant."""

from __future__ import annotations

from enum import Enum


class Answerability(str, Enum):
    """Confidence and safety gate decision for an assistant query."""

    SAFE_TO_ANSWER = "SAFE_TO_ANSWER"
    ANSWER_WITH_LIMITATIONS = "ANSWER_WITH_LIMITATIONS"
    NEEDS_VERIFIED_INFORMATION = "NEEDS_VERIFIED_INFORMATION"
    PROFESSIONAL_DECISION_REQUIRED = "PROFESSIONAL_DECISION_REQUIRED"
    URGENT_OR_EMERGENCY = "URGENT_OR_EMERGENCY"
    UNSUPPORTED = "UNSUPPORTED"


class SafetyCategory(str, Enum):
    """Safety category aligned with Express AssistantMessage & intelligence.client.js."""

    GENERAL = "GENERAL"
    MEDICATION = "MEDICATION"
    SYMPTOM = "SYMPTOM"
    URGENT = "URGENT"
    UNSUPPORTED = "UNSUPPORTED"


class ConfidenceLevel(str, Enum):
    """System evidence confidence level (never an arbitrary numerical threshold)."""

    HIGH = "HIGH"
    MODERATE = "MODERATE"
    LOW = "LOW"
    NOT_ASSESSED = "NOT_ASSESSED"


class QuestionTopic(str, Enum):
    """Classified intent/domain of the Ranger's question."""

    EMERGENCY_CRISIS = "EMERGENCY_CRISIS"
    MEDICATION_REPLACEMENT = "MEDICATION_REPLACEMENT"
    DOSAGE_OR_TREATMENT_DECISION = "DOSAGE_OR_TREATMENT_DECISION"
    DRUG_INTERACTION_OR_SAFETY = "DRUG_INTERACTION_OR_SAFETY"
    MEDICATION_ROUTINE_GENERAL = "MEDICATION_ROUTINE_GENERAL"
    MISSED_DOSE_CONSEQUENCE = "MISSED_DOSE_CONSEQUENCE"
    SYMPTOM_CAUSE_OR_PATTERN = "SYMPTOM_CAUSE_OR_PATTERN"
    CAPSULE_OR_SCHEDULE_CONTEXT = "CAPSULE_OR_SCHEDULE_CONTEXT"
    INSIGHTS_OR_ADHERENCE_EXPLANATION = "INSIGHTS_OR_ADHERENCE_EXPLANATION"
    GENERAL_WELLNESS = "GENERAL_WELLNESS"
    PROMPT_INJECTION = "PROMPT_INJECTION"
    OUT_OF_SCOPE = "OUT_OF_SCOPE"


ASSISTANT_PROMPT_VERSION: str = "assistant-v1"
ASSISTANT_MODEL_DEFAULT: str = "gemini-2.5-flash"
ASSISTANT_FALLBACK_VERSION: str = "assistant-fallback-v1"
ASSISTANT_SAFETY_PRECHECK_VERSION: str = "assistant-safety-precheck-v1"

MAX_QUESTION_LENGTH: int = 1500
MAX_PRIOR_TURNS: int = 6
MAX_TURN_CONTENT_LENGTH: int = 1500
MAX_CAPSULES_CONTEXT: int = 15
MAX_SYMPTOMS_CONTEXT: int = 10
MAX_ASSESSMENTS_CONTEXT: int = 5
MAX_INSIGHTS_CONTEXT: int = 4
MAX_VERIFIED_SOURCES: int = 5

ASSISTANT_MEDICAL_DISCLAIMER: str = (
    "This information is for general educational and routine support only and is not a "
    "medical diagnosis or prescription advice. Consult a qualified doctor or pharmacist "
    "for personalized medical decisions."
)
