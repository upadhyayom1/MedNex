"""Phase 4 tests for consent-aware ContextBuilder, bounding, and cross-user isolation."""

from __future__ import annotations

import pytest

from src.assistant.constants import QuestionTopic
from src.assistant.context_builder import ContextBuilder
from src.assistant.contracts import (
    AssistantConsentedContext,
    CapsuleContextItem,
    ConversationTurn,
    SymptomContextItem,
)
from src.symptoms.exceptions import SymptomValidationError


def test_consent_disabled_omits_all_user_health_context() -> None:
    builder = ContextBuilder()
    ctx = AssistantConsentedContext(
        contextEnabled=False,
        adherence7dPct=85.0,
        capsules=[CapsuleContextItem(name="Vitamin D3", dosageInstructions="1 daily")],
        recentSymptoms=[SymptomContextItem(symptomName="Headache", severity=4)],
    )
    minimized = builder.minimize(
        conversation_id="conv-1",
        topic=QuestionTopic.CAPSULE_OR_SCHEDULE_CONTEXT,
        prior_turns=[ConversationTurn(role="USER", content="Hello")],
        consented_context=ctx,
    )
    assert minimized.consent_enabled is False
    assert minimized.capsules == []
    assert minimized.recent_symptoms == []
    assert minimized.adherence_7d_pct is None


def test_topic_based_minimization_excludes_unrelated_symptoms_on_wellness_query() -> None:
    builder = ContextBuilder()
    ctx = AssistantConsentedContext(
        contextEnabled=True,
        adherence7dPct=90.0,
        capsules=[CapsuleContextItem(name="Vitamin D3")],
        recentSymptoms=[SymptomContextItem(symptomName="Headache", severity=4)],
    )
    minimized = builder.minimize(
        conversation_id="conv-2",
        topic=QuestionTopic.GENERAL_WELLNESS,
        prior_turns=[],
        consented_context=ctx,
    )
    assert minimized.capsules == []
    assert minimized.recent_symptoms == []
    assert minimized.adherence_7d_pct is None


def test_bounded_turns_pii_redaction_and_conflict_detection() -> None:
    builder = ContextBuilder(max_prior_turns=2)
    turns = [
        ConversationTurn(role="USER", content="First turn"),
        ConversationTurn(role="ASSISTANT", content="Second turn"),
        ConversationTurn(role="USER", content="My email is a@b.com and phone +91 9876543210"),
    ]
    minimized = builder.minimize(
        conversation_id="conv-3",
        topic=QuestionTopic.GENERAL_WELLNESS,
        prior_turns=turns,
        consented_context=None,
    )
    assert len(minimized.bounded_turns) == 2
    assert "First turn" not in str(minimized.bounded_turns)
    assert "a@b.com" not in minimized.bounded_turns[-1]["content"]
    assert "9876543210" not in minimized.bounded_turns[-1]["content"]

    # Reject disallowed identifier keys in adherence7d dict
    with pytest.raises(SymptomValidationError, match="Disallowed identifier"):
        builder.minimize(
            conversation_id="conv-4",
            topic=QuestionTopic.CAPSULE_OR_SCHEDULE_CONTEXT,
            prior_turns=[],
            consented_context=AssistantConsentedContext(
                contextEnabled=True,
                adherence7d={"rangerId": "other-ranger-123", "adherencePct": 80},
            ),
        )

    # Reject conflicting adherence values
    with pytest.raises(SymptomValidationError, match="Conflicting adherence"):
        builder.minimize(
            conversation_id="conv-5",
            topic=QuestionTopic.CAPSULE_OR_SCHEDULE_CONTEXT,
            prior_turns=[],
            consented_context=AssistantConsentedContext(
                contextEnabled=True,
                adherence7dPct=90.0,
                adherence7d={"adherencePct": 40.0},
            ),
        )
