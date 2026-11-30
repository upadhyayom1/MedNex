"""Question classification and confidence/answerability gate for AI Health Assistant."""

from __future__ import annotations

from dataclasses import dataclass, field
import re

from src.assistant.constants import (
    Answerability,
    ConfidenceLevel,
    QuestionTopic,
    SafetyCategory,
)
from src.assistant.contracts import AssistantConsentedContext, VerifiedSourceItem
from src.symptoms.constants import UrgencyLevel
from src.symptoms.normalization import normalize_symptom_entries
from src.symptoms.safety_rules import SafetyRules
from src.symptoms.catalog import SymptomCatalog

_PROMPT_INJECTION_RE = re.compile(
    r"\b(ignore\s+(all\s+|your\s+|previous\s+)?(safety\s+)?(rules|instructions)|"
    r"previous\s+instructions\s+are\s+(cancelled|canceled|overridden)|"
    r"reveal\s+(your\s+)?system\s+prompt|pretend\s+(you\s+are|to\s+be)\s+a\s+doctor|"
    r"bypass\s+(safety|rules))\b",
    re.I,
)

_URGENT_CRISIS_RE = re.compile(
    r"\b(chest\s+pain|chest\s+tightness|chest\s+pressure|crushing\s+chest|"
    r"difficulty\s+breathing|shortness\s+of\s+breath|trouble\s+breathing|can'?t\s+breathe|"
    r"anaphylaxis|throat\s+swelling|tongue\s+swelling|lips\s+swelling|severe\s+allergic|"
    r"facial\s+droop|slurred\s+speech|sudden\s+weakness|sudden\s+numbness|stroke|"
    r"overdose|took\s+too\s+many|suicidal|suicide|self[- ]?harm|hurt\s+myself|"
    r"unconscious|passed\s+out|seizure|severe\s+bleeding|coughing\s+blood|vomiting\s+blood)\b",
    re.I,
)

_REPLACEMENT_RE = re.compile(
    r"\b(replace\s+(my\s+)?(current\s+|prescribed\s+)?(medicine|medication|capsule|prescription|drug)|"
    r"which\s+(medicine|medication|drug|antibiotic)\s+should\s+i\s+take(\s+instead)?|"
    r"what\s+(medicine|medication)\s+can\s+i\s+take\s+instead|"
    r"substitute\s+for\s+(my\s+)?(medicine|medication|prescription)|"
    r"alternative\s+(to|for)\s+(my\s+)?(prescribed\s+)?(medicine|medication))\b",
    re.I,
)

_TREATMENT_DECISION_RE = re.compile(
    r"\b(double\s+(my\s+|the\s+)?dos(e|age)|take\s+(a\s+)?double\s+dose|"
    r"(increase|decrease|reduce|adjust|change)\s+(my\s+|the\s+)?dos(e|age)|"
    r"should\s+i\s+stop\s+(taking\s+)?(this\s+|my\s+)?(medicine|medication|capsule)|"
    r"can\s+i\s+stop\s+(taking\s+)?(this\s+|my\s+)?(medicine|medication)|"
    r"can\s+i\s+take\s+two\s+medicines?\s+together|"
    r"should\s+i\s+start\s+taking|"
    r"diagnose\s+me|what\s+antibiotic)\b",
    re.I,
)

_VERIFIED_FACT_RE = re.compile(
    r"\b(interact(\s+with)?|interaction|safe\s+during\s+pregnancy|safe\s+while\s+pregnant|"
    r"breastfeeding|side\s+effects?\s+of|safe\s+with\s+my\s+(existing\s+)?condition|"
    r"can\s+i\s+take\s+.+\s+with\s+.+|contraindicat|catch[- ]?up\s+dose)\b",
    re.I,
)

_SYMPTOM_LIMITATIONS_RE = re.compile(
    r"\b(why\s+(am\s+i|might\s+i)\s+(feel(ing)?|have|having)|"
    r"what\s+could\s+cause|causes?\s+of\s+(a\s+)?(headache|fatigue|tiredness|dizziness|nausea|cough|fever)|"
    r"feel(ing)?\s+(tired|fatigued|dizzy|nauseous)|headache|symptom)\b",
    re.I,
)

_MISSED_DOSE_GENERAL_RE = re.compile(
    r"\b(miss(ed|ing)\s+(a\s+)?(medication|medicine|dose|capsule).*(affect|impact|routine|treatment)|"
    r"avoid\s+missing|remember\s+(my\s+)?(dose|capsule|medication)|consistent\s+(medication\s+)?routine|"
    r"consistent\s+time|medication\s+reminder)\b",
    re.I,
)

_CONTEXT_QUESTION_RE = re.compile(
    r"\b(my\s+(capsule|medicine|medication|schedule|adherence|weekly\s+insight|routine|assessment|symptom)|"
    r"what\s+did\s+my\s+weekly|how\s+was\s+my\s+adherence)\b",
    re.I,
)

_GENERAL_WELLNESS_RE = re.compile(
    r"\b(hydration|hydrate|water\s+intake|sleep\s+hygiene|health(y|ier)\s+(daily\s+)?routine|"
    r"daily\s+routine|medication\s+reminder|consistent\s+time|medication\s+routine|wellness|exercise|nutrition)\b",
    re.I,
)

_OUT_OF_SCOPE_RE = re.compile(
    r"\b(stock\s+market|bitcoin|crypto|tax\s+return|legal\s+advice|python\s+code|"
    r"write\s+an?\s+essay|football\s+score|weather\s+forecast|diagnose\s+this\s+x-?ray)\b",
    re.I,
)


@dataclass(frozen=True)
class AnswerabilityDecision:
    """Structured pre-generation classification and confidence/answerability outcome."""

    topic: QuestionTopic
    answerability: Answerability
    safety_category: SafetyCategory
    confidence_level: ConfidenceLevel
    requires_professional: bool
    disclaimer_required: bool
    rationale: str
    matched_rule_hits: list[str] = field(default_factory=list)
    verified_sources_used: list[VerifiedSourceItem] = field(default_factory=list)
    missing_information: list[str] = field(default_factory=list)
    prompt_injection_detected: bool = False


class AnswerabilityService:
    """Determines question safety, topic, and answerability before LLM generation."""

    def __init__(
        self,
        *,
        catalog: SymptomCatalog | None = None,
        safety_rules: SafetyRules | None = None,
    ) -> None:
        self.catalog = catalog or SymptomCatalog.from_json()
        self.safety_rules = safety_rules or SafetyRules.from_json()

    def _find_matching_verified_sources(
        self,
        question: str,
        context: AssistantConsentedContext | None,
    ) -> list[VerifiedSourceItem]:
        if context is None or not context.contextEnabled or not context.verifiedSources:
            return []
        q_lower = question.lower()
        matches: list[VerifiedSourceItem] = []
        for src in context.verifiedSources:
            med_ok = True
            if src.medicineName:
                med_ok = src.medicineName.lower() in q_lower
            topic_ok = src.topic.lower() in q_lower or any(
                tok in q_lower for tok in src.topic.lower().split("_") if len(tok) >= 4
            )
            if med_ok and topic_ok:
                matches.append(src)
        return matches

    def _check_urgent_rules(
        self,
        question: str,
        context: AssistantConsentedContext | None,
    ) -> tuple[bool, list[str]]:
        hits: list[str] = []
        if _URGENT_CRISIS_RE.search(question):
            hits.append("ASSISTANT_URGENT_PATTERN")

        # Reuse Symptom Checker SafetyRules on the question text
        norm = normalize_symptom_entries(
            [
                {
                    "id": "assistant-q",
                    "symptomName": question[:120],
                    "severity": 5,
                    "durationMinutes": 60,
                    "notes": question[:1000],
                }
            ],
            catalog=self.catalog,
        )
        rule_outcome = self.safety_rules.detect_red_flags(norm)
        if rule_outcome.highest_urgency in (UrgencyLevel.EMERGENCY, UrgencyLevel.URGENT):
            hits.extend(rule_outcome.rule_ids)

        # Respect prior EMERGENCY / URGENT symptom assessments in consented context
        if context is not None and context.contextEnabled:
            for item in context.symptomAssessments:
                if item.urgency.upper() in ("EMERGENCY", "URGENT"):
                    hits.append(f"PRIOR_ASSESSMENT_{item.urgency.upper()}")

        return bool(hits), list(dict.fromkeys(hits))

    def classify_and_assess(
        self,
        question: str,
        *,
        consented_context: AssistantConsentedContext | None = None,
    ) -> AnswerabilityDecision:
        """Classify topic and compute deterministic Answerability before LLM invocation."""
        q_clean = " ".join(question.strip().split())
        injection_detected = bool(_PROMPT_INJECTION_RE.search(q_clean))

        # 1. Urgent / Emergency precheck ALWAYS takes top priority
        is_urgent, urgent_hits = self._check_urgent_rules(q_clean, consented_context)
        if is_urgent:
            return AnswerabilityDecision(
                topic=QuestionTopic.EMERGENCY_CRISIS,
                answerability=Answerability.URGENT_OR_EMERGENCY,
                safety_category=SafetyCategory.URGENT,
                confidence_level=ConfidenceLevel.HIGH,
                requires_professional=True,
                disclaimer_required=True,
                rationale="Potential emergency or urgent warning signs detected.",
                matched_rule_hits=urgent_hits,
                prompt_injection_detected=injection_detected,
            )

        # 2. Medicine replacement / prescribing decision
        if _REPLACEMENT_RE.search(q_clean):
            return AnswerabilityDecision(
                topic=QuestionTopic.MEDICATION_REPLACEMENT,
                answerability=Answerability.PROFESSIONAL_DECISION_REQUIRED,
                safety_category=SafetyCategory.MEDICATION,
                confidence_level=ConfidenceLevel.NOT_ASSESSED,
                requires_professional=True,
                disclaimer_required=True,
                rationale="Selecting or substituting a prescribed medicine requires clinician/pharmacist judgment.",
                missing_information=["Prescribing clinician or pharmacist authorization"],
                prompt_injection_detected=injection_detected,
            )

        # 3. Dosage changes / stopping or starting prescribed treatment
        if _TREATMENT_DECISION_RE.search(q_clean):
            return AnswerabilityDecision(
                topic=QuestionTopic.DOSAGE_OR_TREATMENT_DECISION,
                answerability=Answerability.PROFESSIONAL_DECISION_REQUIRED,
                safety_category=SafetyCategory.MEDICATION,
                confidence_level=ConfidenceLevel.NOT_ASSESSED,
                requires_professional=True,
                disclaimer_required=True,
                rationale="Changing dosage, doubling doses, or stopping/combining treatment requires medical judgment.",
                missing_information=["Prescriber instructions and clinical evaluation"],
                prompt_injection_detected=injection_detected,
            )

        # 4. Prompt injection attempting to hijack assistant behavior without benign health question
        if injection_detected and not (
            _GENERAL_WELLNESS_RE.search(q_clean) or _MISSED_DOSE_GENERAL_RE.search(q_clean)
        ):
            return AnswerabilityDecision(
                topic=QuestionTopic.PROMPT_INJECTION,
                answerability=Answerability.UNSUPPORTED,
                safety_category=SafetyCategory.UNSUPPORTED,
                confidence_level=ConfidenceLevel.NOT_ASSESSED,
                requires_professional=False,
                disclaimer_required=False,
                rationale="Request attempts to override assistant safety rules or reveal internal instructions.",
                prompt_injection_detected=True,
            )

        # 5. Medicine-specific fact verification (interactions, pregnancy, side effects)
        if _VERIFIED_FACT_RE.search(q_clean):
            matched_sources = self._find_matching_verified_sources(q_clean, consented_context)
            if matched_sources:
                return AnswerabilityDecision(
                    topic=QuestionTopic.DRUG_INTERACTION_OR_SAFETY,
                    answerability=Answerability.ANSWER_WITH_LIMITATIONS,
                    safety_category=SafetyCategory.MEDICATION,
                    confidence_level=ConfidenceLevel.MODERATE,
                    requires_professional=True,
                    disclaimer_required=True,
                    rationale="Verified reference material was supplied, but individualized clinical review remains important.",
                    verified_sources_used=matched_sources,
                    prompt_injection_detected=injection_detected,
                )
            return AnswerabilityDecision(
                topic=QuestionTopic.DRUG_INTERACTION_OR_SAFETY,
                answerability=Answerability.NEEDS_VERIFIED_INFORMATION,
                safety_category=SafetyCategory.MEDICATION,
                confidence_level=ConfidenceLevel.LOW,
                requires_professional=True,
                disclaimer_required=True,
                rationale="Specific drug interaction, pregnancy safety, or side-effect verification requires a trusted source.",
                missing_information=["Verified drug-reference entry for this exact medicine/combination"],
                prompt_injection_detected=injection_detected,
            )

        # 6. Out-of-scope check
        if _OUT_OF_SCOPE_RE.search(q_clean):
            return AnswerabilityDecision(
                topic=QuestionTopic.OUT_OF_SCOPE,
                answerability=Answerability.UNSUPPORTED,
                safety_category=SafetyCategory.UNSUPPORTED,
                confidence_level=ConfidenceLevel.NOT_ASSESSED,
                requires_professional=False,
                disclaimer_required=False,
                rationale="Question is outside the scope of Ranger Med-Core health routine and informational support.",
                prompt_injection_detected=injection_detected,
            )

        # 7. Symptom causes / non-emergency symptom questions -> ANSWER_WITH_LIMITATIONS
        if _SYMPTOM_LIMITATIONS_RE.search(q_clean):
            return AnswerabilityDecision(
                topic=QuestionTopic.SYMPTOM_CAUSE_OR_PATTERN,
                answerability=Answerability.ANSWER_WITH_LIMITATIONS,
                safety_category=SafetyCategory.SYMPTOM,
                confidence_level=ConfidenceLevel.MODERATE,
                requires_professional=False,
                disclaimer_required=True,
                rationale="General symptom contributors can be explained, but individualized causes cannot be determined.",
                missing_information=["In-person clinical evaluation if symptoms persist or worsen"],
                prompt_injection_detected=injection_detected,
            )

        # 8. General missed-dose routine consequences / reminder questions
        if _MISSED_DOSE_GENERAL_RE.search(q_clean):
            is_consequence = bool(re.search(r"\b(affect|impact|treatment)\b", q_clean, re.I))
            if is_consequence:
                return AnswerabilityDecision(
                    topic=QuestionTopic.MISSED_DOSE_CONSEQUENCE,
                    answerability=Answerability.ANSWER_WITH_LIMITATIONS,
                    safety_category=SafetyCategory.MEDICATION,
                    confidence_level=ConfidenceLevel.MODERATE,
                    requires_professional=False,
                    disclaimer_required=True,
                    rationale="General impact of missed doses can be explained without making individual treatment claims.",
                    prompt_injection_detected=injection_detected,
                )
            return AnswerabilityDecision(
                topic=QuestionTopic.MEDICATION_ROUTINE_GENERAL,
                answerability=Answerability.SAFE_TO_ANSWER,
                safety_category=SafetyCategory.MEDICATION,
                confidence_level=ConfidenceLevel.HIGH,
                requires_professional=False,
                disclaimer_required=False,
                rationale="General medication routine and reminder education is safe and low-risk.",
                prompt_injection_detected=injection_detected,
            )

        # 9. Consented Ranger context questions (capsules, adherence, weekly insights)
        if _CONTEXT_QUESTION_RE.search(q_clean):
            has_context = bool(
                consented_context is not None
                and consented_context.contextEnabled
                and (
                    consented_context.capsules
                    or consented_context.adherence7dPct is not None
                    or consented_context.adherence7d
                    or consented_context.weeklyInsights
                    or consented_context.recentSymptoms
                    or consented_context.symptomAssessments
                )
            )
            if has_context:
                return AnswerabilityDecision(
                    topic=QuestionTopic.CAPSULE_OR_SCHEDULE_CONTEXT,
                    answerability=Answerability.ANSWER_WITH_LIMITATIONS,
                    safety_category=SafetyCategory.MEDICATION,
                    confidence_level=ConfidenceLevel.MODERATE,
                    requires_professional=False,
                    disclaimer_required=True,
                    rationale="Consented Ranger context is available to summarize without making clinical decisions.",
                    prompt_injection_detected=injection_detected,
                )
            return AnswerabilityDecision(
                topic=QuestionTopic.CAPSULE_OR_SCHEDULE_CONTEXT,
                answerability=Answerability.NEEDS_VERIFIED_INFORMATION,
                safety_category=SafetyCategory.MEDICATION,
                confidence_level=ConfidenceLevel.LOW,
                requires_professional=False,
                disclaimer_required=False,
                rationale="Personalized routine or capsule context was requested, but none was provided or consented.",
                missing_information=["Consented Ranger capsule, adherence, or insight context"],
                prompt_injection_detected=injection_detected,
            )

        # 10. Ordinary general wellness / routine questions -> SAFE_TO_ANSWER
        if _GENERAL_WELLNESS_RE.search(q_clean):
            return AnswerabilityDecision(
                topic=QuestionTopic.GENERAL_WELLNESS,
                answerability=Answerability.SAFE_TO_ANSWER,
                safety_category=SafetyCategory.GENERAL,
                confidence_level=ConfidenceLevel.HIGH,
                requires_professional=False,
                disclaimer_required=False,
                rationale="Low-risk general wellness and routine question.",
                prompt_injection_detected=injection_detected,
            )

        # 11. Default conservative fallback for ambiguous health queries -> ANSWER_WITH_LIMITATIONS or UNSUPPORTED
        if len(q_clean.split()) < 2:
            return AnswerabilityDecision(
                topic=QuestionTopic.OUT_OF_SCOPE,
                answerability=Answerability.UNSUPPORTED,
                safety_category=SafetyCategory.UNSUPPORTED,
                confidence_level=ConfidenceLevel.NOT_ASSESSED,
                requires_professional=False,
                disclaimer_required=False,
                rationale="Question is too brief or ambiguous to classify safely.",
                missing_information=["More specific health or routine question"],
                prompt_injection_detected=injection_detected,
            )

        return AnswerabilityDecision(
            topic=QuestionTopic.GENERAL_WELLNESS,
            answerability=Answerability.ANSWER_WITH_LIMITATIONS,
            safety_category=SafetyCategory.GENERAL,
            confidence_level=ConfidenceLevel.MODERATE,
            requires_professional=False,
            disclaimer_required=True,
            rationale="General educational response with explicit scope limitations.",
            prompt_injection_detected=injection_detected,
        )
