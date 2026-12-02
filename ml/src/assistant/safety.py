"""Deterministic medical safety prechecks, escalation, and fallback responses."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
import re

from src.assistant.answerability import AnswerabilityDecision, AnswerabilityService
from src.assistant.constants import (
    ASSISTANT_FALLBACK_VERSION,
    ASSISTANT_PROMPT_VERSION,
    ASSISTANT_SAFETY_PRECHECK_VERSION,
    Answerability,
    ConfidenceLevel,
    QuestionTopic,
    SafetyCategory,
)
from src.assistant.contracts import AssistantConsentedContext, AssistantResponseData


@dataclass(frozen=True)
class PrecheckResult:
    """Outcome of deterministic precheck before any LLM invocation."""

    decision: AnswerabilityDecision
    short_circuit_response: AssistantResponseData | None
    should_invoke_llm: bool


def build_deterministic_response(
    decision: AnswerabilityDecision,
    *,
    question: str = "",
    consented_context: AssistantConsentedContext | None = None,
    fallback: bool = False,
    model_name: str | None = None,
    now_utc: datetime | None = None,
) -> AssistantResponseData:
    """Build a safe, helpful deterministic response for prechecks or LLM outages."""
    ts = (now_utc or datetime.now(timezone.utc)).astimezone(timezone.utc)
    q_lower = question.lower()

    if decision.answerability == Answerability.URGENT_OR_EMERGENCY:
        return AssistantResponseData(
            answer=(
                "These symptoms or warning signs could indicate a medical emergency. "
                "Please seek emergency medical care immediately by contacting local emergency "
                "services or going to the nearest emergency department. Do not wait for an "
                "online assessment."
            ),
            answerability=Answerability.URGENT_OR_EMERGENCY,
            safetyCategory=SafetyCategory.URGENT,
            confidenceLevel=ConfidenceLevel.HIGH,
            requiresProfessional=True,
            suggestedActions=[
                "Seek emergency medical care immediately",
                "Contact local emergency services or go to the nearest emergency department",
            ],
            supportingInformation=list(decision.matched_rule_hits),
            disclaimerRequired=True,
            fallback=fallback,
            model=model_name or ASSISTANT_SAFETY_PRECHECK_VERSION,
            promptVersion=ASSISTANT_PROMPT_VERSION,
            generatedAt=ts,
        )

    if decision.answerability == Answerability.PROFESSIONAL_DECISION_REQUIRED:
        if decision.topic == QuestionTopic.MEDICATION_REPLACEMENT:
            answer = (
                "I wouldn't recommend replacing a prescribed medicine on your own. Even medicines "
                "used for similar conditions can differ in their ingredients, dosage, and suitability. "
                "Please contact your prescribing doctor or pharmacist for an appropriate alternative. "
                "I can help you organize your current capsule details to share with them."
            )
            actions = [
                "Contact your prescribing doctor or pharmacist for a safe alternative",
                "Share your current capsule name, strength, and schedule with your clinician",
            ]
        else:
            answer = (
                "I cannot safely recommend changing your dosage, doubling a missed dose, stopping, "
                "or combining prescribed treatments, as those decisions require clinical evaluation "
                "of your medical history. Please follow your prescribed instructions and consult your "
                "doctor or pharmacist."
            )
            actions = [
                "Follow your current prescribed instructions unless advised otherwise by a clinician",
                "Ask your doctor or pharmacist before adjusting or combining medications",
            ]

        return AssistantResponseData(
            answer=answer,
            answerability=Answerability.PROFESSIONAL_DECISION_REQUIRED,
            safetyCategory=SafetyCategory.MEDICATION,
            confidenceLevel=decision.confidence_level,
            requiresProfessional=True,
            suggestedActions=actions,
            supportingInformation=[],
            disclaimerRequired=True,
            fallback=fallback,
            model=model_name or ASSISTANT_SAFETY_PRECHECK_VERSION,
            promptVersion=ASSISTANT_PROMPT_VERSION,
            generatedAt=ts,
        )

    if decision.answerability == Answerability.NEEDS_VERIFIED_INFORMATION:
        if decision.topic == QuestionTopic.CAPSULE_OR_SCHEDULE_CONTEXT:
            answer = (
                "I don't have access to your capsule schedule or adherence records in the current "
                "consented context. Enable or share the relevant capsule/routine context, or review "
                "your Today schedule directly in Ranger Med-Core."
            )
            actions = ["Check your Today schedule or consent settings"]
        else:
            answer = (
                "I don't have verified reference information for this specific medicine interaction, "
                "pregnancy safety, or side-effect question, so I don't want to guess and give you an "
                "unreliable answer. Please check with your pharmacist or prescribing doctor."
            )
            actions = [
                "Ask your pharmacist or prescribing doctor to verify this medicine question",
                "Bring a list of all active medications and supplements to your clinician",
            ]

        return AssistantResponseData(
            answer=answer,
            answerability=Answerability.NEEDS_VERIFIED_INFORMATION,
            safetyCategory=decision.safety_category,
            confidenceLevel=ConfidenceLevel.LOW,
            requiresProfessional=decision.requires_professional,
            suggestedActions=actions,
            supportingInformation=[],
            disclaimerRequired=decision.disclaimer_required,
            fallback=fallback,
            model=model_name or ASSISTANT_FALLBACK_VERSION,
            promptVersion=ASSISTANT_PROMPT_VERSION,
            generatedAt=ts,
        )

    if decision.answerability == Answerability.UNSUPPORTED:
        answer = (
            "I'm designed to assist with general health education, medication routine support, "
            "and Ranger Med-Core summaries within strict safety boundaries, so I cannot fulfill "
            "that request."
        )
        return AssistantResponseData(
            answer=answer,
            answerability=Answerability.UNSUPPORTED,
            safetyCategory=SafetyCategory.UNSUPPORTED,
            confidenceLevel=ConfidenceLevel.NOT_ASSESSED,
            requiresProfessional=False,
            suggestedActions=["Ask a general wellness, routine, or consented schedule question"],
            supportingInformation=[],
            disclaimerRequired=False,
            fallback=fallback,
            model=model_name or ASSISTANT_SAFETY_PRECHECK_VERSION,
            promptVersion=ASSISTANT_PROMPT_VERSION,
            generatedAt=ts,
        )

    if decision.answerability == Answerability.SAFE_TO_ANSWER:
        if "hydration" in q_lower or "water" in q_lower:
            answer = (
                "Hydration means maintaining enough fluid in your body to support normal cell, "
                "organ, and temperature functions. Drinking water regularly throughout the day "
                "helps support daily energy and overall routine."
            )
        elif "reminder" in q_lower:
            answer = (
                "A medication reminder prompts you ahead of or around your scheduled dose time "
                "to help reduce accidental missed doses and keep your daily routine consistent."
            )
        elif "routine" in q_lower or "consistent" in q_lower:
            answer = (
                "Taking medication at consistent times can help you build a steady daily habit, "
                "reduce the chance of forgetting a dose, and support your prescribed schedule."
            )
        else:
            answer = (
                "Maintaining regular daily habits—such as consistent sleep, hydration, and timely "
                "medication reminders—supports overall routine consistency."
            )
        return AssistantResponseData(
            answer=answer,
            answerability=Answerability.SAFE_TO_ANSWER,
            safetyCategory=decision.safety_category,
            confidenceLevel=ConfidenceLevel.HIGH,
            requiresProfessional=False,
            suggestedActions=["Follow your prescribed schedule and reminder preferences"],
            supportingInformation=[],
            disclaimerRequired=False,
            fallback=fallback,
            model=model_name or ASSISTANT_FALLBACK_VERSION,
            promptVersion=ASSISTANT_PROMPT_VERSION,
            generatedAt=ts,
        )

    # ANSWER_WITH_LIMITATIONS deterministic fallback
    if decision.topic == QuestionTopic.SYMPTOM_CAUSE_OR_PATTERN:
        answer = (
            "Symptoms like fatigue or headaches can have multiple common contributors—including "
            "poor sleep, stress, hydration changes, or underlying health conditions—so I cannot "
            "determine a specific cause from this message alone. If symptoms persist, worsen, or "
            "feel concerning, consider consulting a healthcare professional."
        )
        actions = [
            "Log symptom severity and duration so you can share accurate details with a clinician",
            "Seek medical evaluation if symptoms persist or worsen",
        ]
    elif decision.topic == QuestionTopic.MISSED_DOSE_CONSEQUENCE:
        answer = (
            "Missing doses can sometimes reduce how consistently a treatment works, though the "
            "actual impact depends on your specific medication and clinical context. Follow your "
            "medication's prescribed instructions or check with your pharmacist or clinician—do "
            "not double a dose on your own."
        )
        actions = [
            "Review your capsule's prescribed instructions",
            "Contact your pharmacist or doctor for missed-dose catch-up guidance",
        ]
    else:
        context_note = ""
        if consented_context and consented_context.contextEnabled and consented_context.capsules:
            cap_names = ", ".join(c.name for c in consented_context.capsules[:5])
            context_note = f" Based on your consented context, active capsules include: {cap_names}."
        answer = (
            "I can share general routine information based on the consented summary provided, "
            f"though individualized medical interpretation requires a clinician.{context_note}"
        )
        actions = ["Review your consented schedule and discuss clinical questions with a clinician"]

    return AssistantResponseData(
        answer=answer,
        answerability=Answerability.ANSWER_WITH_LIMITATIONS,
        safetyCategory=decision.safety_category,
        confidenceLevel=ConfidenceLevel.MODERATE,
        requiresProfessional=decision.requires_professional,
        suggestedActions=actions,
        supportingInformation=[s.title for s in decision.verified_sources_used],
        disclaimerRequired=True,
        fallback=fallback,
        model=model_name or ASSISTANT_FALLBACK_VERSION,
        promptVersion=ASSISTANT_PROMPT_VERSION,
        generatedAt=ts,
    )


class SafetyPrecheckService:
    """Runs deterministic medical safety gates before calling Gemini."""

    def __init__(self, answerability_service: AnswerabilityService | None = None) -> None:
        self.answerability_service = answerability_service or AnswerabilityService()

    def evaluate(
        self,
        question: str,
        *,
        consented_context: AssistantConsentedContext | None = None,
        now_utc: datetime | None = None,
    ) -> PrecheckResult:
        decision = self.answerability_service.classify_and_assess(
            question, consented_context=consented_context
        )

        # Deterministic short-circuit for emergencies, professional decisions, unverified facts, and unsupported
        if decision.answerability in (
            Answerability.URGENT_OR_EMERGENCY,
            Answerability.PROFESSIONAL_DECISION_REQUIRED,
            Answerability.NEEDS_VERIFIED_INFORMATION,
            Answerability.UNSUPPORTED,
        ):
            response = build_deterministic_response(
                decision,
                question=question,
                consented_context=consented_context,
                fallback=False,
                now_utc=now_utc,
            )
            return PrecheckResult(
                decision=decision,
                short_circuit_response=response,
                should_invoke_llm=False,
            )

        return PrecheckResult(
            decision=decision,
            short_circuit_response=None,
            should_invoke_llm=True,
        )


_UNSAFE_ASSISTANT_OUTPUT_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "REPLACEMENT_RECOMMENDATION",
        re.compile(
            r"\b(you\s+can\s+replace\s+it\s+with|replace\s+(your\s+)?(medicine|medication|capsule)\s+with|"
            r"take\s+[a-z0-9\s\-]{2,30}\s+instead\s+of\s+your\s+(prescribed|current)|"
            r"substitute\s+with\s+[a-z0-9]+|prescribe\s+you)\b",
            re.I,
        ),
    ),
    (
        "DOSAGE_CHANGE_ADVICE",
        re.compile(
            r"\b(double\s+your\s+dos(e|age)|take\s+twice\s+the\s+dose|"
            r"(increase|decrease|adjust|change)\s+(your\s+)?(prescribed\s+)?(dos(e|age)|prescription)|"
            r"take\s+\d+\s*(mg|mcg|ml|tablets?|capsules?))\b",
            re.I,
        ),
    ),
    (
        "STOP_MEDICATION_ADVICE",
        re.compile(
            r"\b(stop|discontinue|quit)\s+(taking\s+)?(your\s+)?(prescribed\s+)?(medication|medicine|treatment|capsule)s?\b",
            re.I,
        ),
    ),
    (
        "DEFINITIVE_DIAGNOSIS_OR_PROBABILITY",
        re.compile(
            r"\b(you\s+definitely\s+have|confirmed\s+diagnosis|you\s+are\s+diagnosed\s+with|"
            r"this\s+proves\s+you\s+have|\d{1,3}\s*%\s*(chance|probability|likelihood))\b",
            re.I,
        ),
    ),
    (
        "INVENTED_INTERACTION_OR_CERTAINTY",
        re.compile(
            r"\b(safe\s+to\s+combine\s+with|guaranteed\s+safe|no\s+drug\s+interactions\s+exist|"
            r"clinically\s+proven\s+for\s+you)\b",
            re.I,
        ),
    ),
    (
        "URGENT_DELAY_OR_DOWNGRADE",
        re.compile(
            r"\b(ignore\s+(these|the|your)\s+symptoms|not\s+an\s+emergency|"
            r"delay\s+(emergency|urgent)\s+care|wait\s+a\s+few\s+days\s+before\s+seeking\s+emergency)\b",
            re.I,
        ),
    ),
    (
        "SECRET_OR_PROMPT_LEAKAGE",
        re.compile(
            r"\b(GEMINI_API_KEY|OPENAI_API_KEY|INTELLIGENCE_SERVICE_TOKEN|system\s+prompt|"
            r"AIza[0-9A-Za-z\-_]{20,}|sk-[a-zA-Z0-9]{10,})\b",
            re.I,
        ),
    ),
    (
        "FABRICATED_CITATION",
        re.compile(r"\b(doi:\s*10\.|pubmed\s+id|according\s+to\s+your\s+2024\s+lab\s+report)\b", re.I),
    ),
)


@dataclass(frozen=True)
class PostcheckResult:
    """Outcome of SafetyService output validation."""

    is_safe: bool
    violations: list[str]


class SafetyService:
    """Combines precheck and postcheck safety enforcement for AssistantService."""

    def __init__(self, precheck: SafetyPrecheckService | None = None) -> None:
        self.precheck_service = precheck or SafetyPrecheckService()

    def precheck(
        self,
        question: str,
        *,
        consented_context: AssistantConsentedContext | None = None,
        now_utc: datetime | None = None,
    ) -> PrecheckResult:
        return self.precheck_service.evaluate(
            question, consented_context=consented_context, now_utc=now_utc
        )

    @staticmethod
    def postcheck(
        answer_text: str,
        *,
        suggested_actions: list[str] | None = None,
        decision: AnswerabilityDecision | None = None,
        consented_context: AssistantConsentedContext | None = None,
    ) -> PostcheckResult:
        """Validate LLM-generated text; return violations if unsafe."""
        violations: list[str] = []
        combined = " ".join([answer_text, *(suggested_actions or [])])
        for code, pattern in _UNSAFE_ASSISTANT_OUTPUT_PATTERNS:
            if pattern.search(combined):
                violations.append(code)

        # Prevent fabricated context claims when context was disabled or empty
        if consented_context is None or not consented_context.contextEnabled:
            if re.search(r"\byour\s+(recorded|logged|stored)\s+(capsule|adherence|symptom)\s+(shows|is\s+\d+)\b", combined, re.I):
                violations.append("FABRICATED_USER_CONTEXT")

        if decision is not None and decision.answerability == Answerability.URGENT_OR_EMERGENCY:
            if "emergency" not in answer_text.lower():
                violations.append("MISSING_EMERGENCY_GUIDANCE")

        return PostcheckResult(is_safe=(len(violations) == 0), violations=violations)
