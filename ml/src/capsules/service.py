"""Capsule / Medicine Explanation orchestration and safety validation service."""

from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Any

from src.assistant.safety import SafetyService
from src.capsules.constants import (
    CAPSULE_FALLBACK_VERSION,
    CAPSULE_PROMPT_VERSION,
    DEFAULT_UNKNOWN_FACTS_WARNING,
)
from src.capsules.contracts import (
    CapsuleExplainData,
    CapsuleExplainEnvelope,
    CapsuleExplainLLMOutput,
    CapsuleExplainRequest,
    CapsuleInput,
)
from src.capsules.prompts import capsule_explain_v1
from src.symptoms.constants import DEFAULT_MODEL_VERSION, SERVICE_VERSION
from src.symptoms.contracts import ResponseMeta
from src.symptoms.openai_client import OpenAIClient

_CAPSULE_UNSAFE_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(
        r"\b(take\s+(two|double|an\s+extra)|double\s+up|catch[- ]?up\s+dose|"
        r"take\s+with\s+(food|milk|water)\s+to\s+cure)\b",
        re.I,
    ),
    re.compile(
        r"\b(active\s+ingredient\s+is|contains\s+chemical|clinically\s+verified\s+to\s+treat|"
        r"no\s+side\s+effects|zero\s+interactions)\b",
        re.I,
    ),
)


class CapsuleExplanationService:
    """Safety-gated medicine/capsule explanation service with deterministic fallback."""

    def __init__(
        self,
        openai_client: OpenAIClient | None = None,
        *,
        enable_llm: bool = True,
    ) -> None:
        self.openai_client = openai_client
        self.enable_llm = enable_llm

    @staticmethod
    def _extract_user_entered_fields(capsule: CapsuleInput) -> list[str]:
        fields: list[str] = [f"Entered name: {capsule.name}"]
        if capsule.strength or capsule.unit:
            strength_txt = " ".join(p for p in (capsule.strength, capsule.unit) if p)
            fields.append(f"Entered strength: {strength_txt}")
        if capsule.route:
            fields.append(f"Entered route: {capsule.route}")
        if capsule.dosageInstructions:
            fields.append(f"Entered instructions: {capsule.dosageInstructions}")
        if capsule.scheduleSummary:
            fields.append(f"Entered schedule: {capsule.scheduleSummary}")
        if capsule.timing:
            fields.append(f"Entered timing: {capsule.timing}")
        if capsule.purpose:
            fields.append(
                f"Entered purpose (user-supplied, not independently verified): {capsule.purpose}"
            )
        return fields

    @staticmethod
    def _build_unknown_facts(capsule: CapsuleInput) -> list[str]:
        unknowns = [
            "Verified active ingredient composition and clinical formulation",
            "Verified drug-drug, supplement, or food interactions",
            "Individual contraindications, side effects, and catch-up dosing guidance",
        ]
        if not capsule.purpose:
            unknowns.append("Independently verified therapeutic purpose")
        elif not capsule.verifiedFacts:
            unknowns.append("Independent clinical verification of the user-entered purpose")
        return unknowns

    @staticmethod
    def _build_deterministic_tips(capsule: CapsuleInput) -> list[str]:
        tips: list[str] = []
        if capsule.timing:
            tips.append(
                f"Pair your routine reminder with your entered timing ({capsule.timing}) to stay consistent."
            )
        else:
            tips.append(
                "Set a consistent daily reminder around the time listed in your entered instructions."
            )
        tips.append(
            "Ask your prescribing doctor or pharmacist what to do if you miss a scheduled dose rather than guessing."
        )
        return tips

    @staticmethod
    def _build_deterministic_cautions(capsule: CapsuleInput) -> list[str]:
        cautions = [
            "Follow the dosage instructions provided by your prescribing clinician or printed pharmacy label.",
            "Do not change your dose, stop taking a prescribed medicine, or combine new supplements without checking a clinician or pharmacist.",
        ]
        if not capsule.verifiedFacts:
            cautions.append(
                "Details shown here reflect your entered record and have not been verified against an external drug database."
            )
        return cautions

    @staticmethod
    def _validate_llm_output(
        out: CapsuleExplainLLMOutput,
        *,
        has_verified_facts: bool,
    ) -> bool:
        combined = " ".join(
            [
                out.plainLanguageExplanation,
                *out.routineTips,
                *out.cautions,
                out.unknownFactsWarning or "",
            ]
        )
        postcheck = SafetyService.postcheck(combined)
        if not postcheck.is_safe:
            return False

        for pat in _CAPSULE_UNSAFE_PATTERNS:
            if pat.search(combined):
                return False

        # Ensure uncertainty attribution when no verified source exists
        if not has_verified_facts:
            lower = combined.lower()
            if "entered" not in lower and "record" not in lower and "not verified" not in lower and "unverified" not in lower:
                return False

        return True

    def explain(
        self,
        request: CapsuleExplainRequest | dict[str, Any],
        request_id: str | None = None,
    ) -> CapsuleExplainEnvelope:
        """Explain registered capsule details while separating user-entered and unverified facts."""
        req = (
            request
            if isinstance(request, CapsuleExplainRequest)
            else CapsuleExplainRequest.model_validate(request)
        )
        req_id = request_id or req.requestId or "req-capsule"
        now = datetime.now(timezone.utc)
        c = req.capsule

        user_entered = self._extract_user_entered_fields(c)
        verified_facts = [f.strip() for f in c.verifiedFacts if f and f.strip()]
        unknown_facts = self._build_unknown_facts(c)
        det_tips = self._build_deterministic_tips(c)
        det_cautions = self._build_deterministic_cautions(c)

        strength_part = " ".join(p for p in (c.strength, c.unit) if p)
        header_bits = [c.name]
        if strength_part:
            header_bits.append(strength_part)
        if c.route:
            header_bits.append(f"({c.route.lower()})")
        header = " ".join(header_bits)

        if self.enable_llm and self.openai_client is not None and self.openai_client.is_configured:
            # Never transmit capsule DB IDs or PII to OpenAI
            minimized_payload: dict[str, Any] = {
                "instruction": capsule_explain_v1["user_template"],
                "locale": req.locale,
                "userEnteredCapsule": {
                    "name": c.name,
                    "strength": c.strength,
                    "unit": c.unit,
                    "route": c.route,
                    "dosageInstructions": c.dosageInstructions,
                    "scheduleSummary": c.scheduleSummary,
                    "timing": c.timing,
                    "purpose": c.purpose,
                },
                "verifiedFacts": verified_facts,
            }
            res = self.openai_client.generate_json(
                system_prompt=capsule_explain_v1["system"],
                user_payload=minimized_payload,
                response_model=CapsuleExplainLLMOutput,
                prompt_version=CAPSULE_PROMPT_VERSION,
            )
            if res.succeeded and isinstance(res.parsed, CapsuleExplainLLMOutput):
                out = res.parsed
                if self._validate_llm_output(out, has_verified_facts=bool(verified_facts)):
                    model_id = res.model_identifier or DEFAULT_MODEL_VERSION
                    prompt_ver = res.prompt_version or CAPSULE_PROMPT_VERSION
                    data = CapsuleExplainData(
                        plainLanguageExplanation=out.plainLanguageExplanation,
                        routineTips=out.routineTips or det_tips,
                        knownFacts=user_entered + [f"Verified: {f}" for f in verified_facts],
                        unknownFactsWarning=out.unknownFactsWarning or DEFAULT_UNKNOWN_FACTS_WARNING,
                        userEnteredFields=user_entered,
                        verifiedFacts=verified_facts,
                        unknownFacts=unknown_facts,
                        cautions=out.cautions or det_cautions,
                        disclaimerRequired=True,
                        fallback=False,
                        model=model_id,
                        promptVersion=prompt_ver,
                        generatedAt=now,
                    )
                    meta = ResponseMeta(
                        requestId=req_id,
                        serviceVersion=SERVICE_VERSION,
                        modelVersion=model_id,
                        promptVersion=prompt_ver,
                    )
                    return CapsuleExplainEnvelope(data=data, meta=meta)

        # Deterministic safe fallback
        parts = [f"As entered in your record, this capsule is {header}."]
        if c.dosageInstructions:
            parts.append(f"Entered instructions: {c.dosageInstructions}.")
        if c.scheduleSummary:
            parts.append(f"Entered schedule: {c.scheduleSummary}.")
        if c.timing:
            parts.append(f"Entered timing: {c.timing}.")
        if c.purpose:
            if verified_facts:
                parts.append(f"Purpose: {c.purpose}.")
            else:
                parts.append(
                    f"User-entered purpose (not independently verified): {c.purpose}."
                )
        if not verified_facts:
            parts.append(
                "No external drug reference is connected here, so specific active ingredients, "
                "interactions, and clinical details cannot be verified automatically."
            )

        data = CapsuleExplainData(
            plainLanguageExplanation=" ".join(parts),
            routineTips=det_tips,
            knownFacts=user_entered + [f"Verified: {f}" for f in verified_facts],
            unknownFactsWarning=DEFAULT_UNKNOWN_FACTS_WARNING,
            userEnteredFields=user_entered,
            verifiedFacts=verified_facts,
            unknownFacts=unknown_facts,
            cautions=det_cautions,
            disclaimerRequired=True,
            fallback=True,
            model=CAPSULE_FALLBACK_VERSION,
            promptVersion=CAPSULE_PROMPT_VERSION,
            generatedAt=now,
        )
        meta = ResponseMeta(
            requestId=req_id,
            serviceVersion=SERVICE_VERSION,
            modelVersion=CAPSULE_FALLBACK_VERSION,
            promptVersion=CAPSULE_PROMPT_VERSION,
        )
        return CapsuleExplainEnvelope(data=data, meta=meta)
