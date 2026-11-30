"""Phase 1 tests for Symptom Checker contracts, enums, and strict validation."""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path

from pydantic import ValidationError
import pytest

from src.symptoms.constants import (
    DEFAULT_RULESET_VERSION,
    MAX_SYMPTOM_ENTRIES,
    NON_DIAGNOSTIC_DISCLAIMER,
    URGENCY_PRECEDENCE,
    AssessmentStatus,
    ErrorCode,
    UrgencyLevel,
)
from src.symptoms.contracts import (
    ErrorDetail,
    ErrorEnvelope,
    ResponseMeta,
    SymptomAssessEnvelope,
    SymptomAssessmentData,
    SymptomAssessRequest,
    SymptomReassessRequest,
)


def _valid_request_payload(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "requestId": "33333333-3333-4333-8333-333333333333",
        "assessmentId": "44444444-4444-4444-8444-444444444444",
        "ageBand": "18_34",
        "locale": "en-US",
        "entries": [
            {
                "id": "55555555-5555-4555-8555-555555555555",
                "symptomName": "Headache",
                "symptomCode": "R51",
                "severity": 4,
                "startedAt": "2026-11-30T08:00:00.000Z",
                "endedAt": None,
                "measuredValues": {"temperatureC": 37.2},
            }
        ],
    }
    payload.update(overrides)
    return payload


def test_valid_request_and_shared_contract_fixture() -> None:
    req = SymptomAssessRequest.model_validate(_valid_request_payload())
    assert req.assessmentId == "44444444-4444-4444-8444-444444444444"
    assert len(req.entries) == 1
    assert req.entries[0].severity == 4
    assert req.entries[0].startedAt is not None
    assert req.entries[0].startedAt.tzinfo == timezone.utc

    # Validate against shared repository fixture if present
    fixture_path = (
        Path(__file__).resolve().parents[2]
        / "packages"
        / "contracts"
        / "v1"
        / "internal-intelligence.examples.json"
    )
    if fixture_path.exists():
        contract = json.loads(fixture_path.read_text(encoding="utf-8"))
        sym_req = contract["endpoints"]["symptomsAssess"]["requestExample"]
        parsed = SymptomAssessRequest.model_validate(sym_req)
        assert parsed.entries[0].symptomCode == "R51"


def test_urgency_precedence_values() -> None:
    assert URGENCY_PRECEDENCE[UrgencyLevel.EMERGENCY] > URGENCY_PRECEDENCE[UrgencyLevel.URGENT]
    assert URGENCY_PRECEDENCE[UrgencyLevel.URGENT] > URGENCY_PRECEDENCE[UrgencyLevel.ROUTINE]
    assert URGENCY_PRECEDENCE[UrgencyLevel.ROUTINE] > URGENCY_PRECEDENCE[UrgencyLevel.SELF_CARE]
    assert UrgencyLevel.UNCERTAIN not in URGENCY_PRECEDENCE


@pytest.mark.parametrize("missing_key", ["requestId", "assessmentId", "entries"])
def test_missing_required_fields_rejected(missing_key: str) -> None:
    payload = _valid_request_payload()
    payload.pop(missing_key)
    with pytest.raises(ValidationError):
        SymptomAssessRequest.model_validate(payload)


@pytest.mark.parametrize("bad_severity", [0, 11, -1, True, 4.5, "high"])
def test_invalid_severity_rejected(bad_severity: object) -> None:
    payload = _valid_request_payload()
    payload["entries"][0]["severity"] = bad_severity  # type: ignore[index]
    with pytest.raises(ValidationError):
        SymptomAssessRequest.model_validate(payload)


@pytest.mark.parametrize(
    "entry_override",
    [
        {"startedAt": "not-a-timestamp"},
        {"startedAt": "2026-11-30T08:00:00"},  # missing timezone offset
        {"startedAt": "2026-11-30T10:00:00Z", "endedAt": "2026-11-30T09:00:00Z"},
    ],
)
def test_invalid_timestamps_rejected(entry_override: dict[str, object]) -> None:
    payload = _valid_request_payload()
    payload["entries"][0].update(entry_override)  # type: ignore[index]
    with pytest.raises(ValidationError):
        SymptomAssessRequest.model_validate(payload)


@pytest.mark.parametrize(
    "override",
    [
        {"ageBand": "toddler"},
        {"locale": "english-united-states-invalid"},
        {"unexpectedExtraField": "disallowed"},
        {"consentedContext": {"email": "pii@example.com"}},
    ],
)
def test_unsupported_top_level_and_pii_fields_rejected(override: dict[str, object]) -> None:
    payload = _valid_request_payload(**override)
    with pytest.raises(ValidationError):
        SymptomAssessRequest.model_validate(payload)


@pytest.mark.parametrize(
    "bad_measurements",
    [
        {"temperatureC": 49.0},
        {"spo2Pct": 40.0},
        {"systolicBp": 100, "diastolicBp": 120},
        {"unknownUnitField": 42},
        {"heartRateBpm": 72.5},
    ],
)
def test_unsupported_measurements_rejected(bad_measurements: dict[str, object]) -> None:
    payload = _valid_request_payload()
    payload["entries"][0]["measuredValues"] = bad_measurements  # type: ignore[index]
    with pytest.raises(ValidationError):
        SymptomAssessRequest.model_validate(payload)


def test_oversized_request_and_invalid_symptom_list_rejected() -> None:
    # Empty entries
    with pytest.raises(ValidationError):
        SymptomAssessRequest.model_validate(_valid_request_payload(entries=[]))

    # Too many entries (> MAX_SYMPTOM_ENTRIES)
    entry = _valid_request_payload()["entries"][0]  # type: ignore[index]
    with pytest.raises(ValidationError):
        SymptomAssessRequest.model_validate(
            _valid_request_payload(entries=[entry] * (MAX_SYMPTOM_ENTRIES + 1))
        )

    # Entry missing both symptomName and symptomCode
    bad_entry = dict(entry)
    bad_entry["symptomName"] = None
    bad_entry["symptomCode"] = None
    with pytest.raises(ValidationError):
        SymptomAssessRequest.model_validate(_valid_request_payload(entries=[bad_entry]))

    # Notes exceeding max length
    long_notes_entry = dict(entry)
    long_notes_entry["notes"] = "x" * 1001
    with pytest.raises(ValidationError):
        SymptomAssessRequest.model_validate(_valid_request_payload(entries=[long_notes_entry]))


def test_reassess_requires_prior_assessment_id() -> None:
    with pytest.raises(ValidationError):
        SymptomReassessRequest.model_validate(_valid_request_payload())

    ok = SymptomReassessRequest.model_validate(
        _valid_request_payload(priorAssessmentId="prior-assess-1")
    )
    assert ok.priorAssessmentId == "prior-assess-1"


def test_response_and_error_envelopes_validate() -> None:
    envelope = SymptomAssessEnvelope(
        data=SymptomAssessmentData(
            assessmentId="44444444-4444-4444-8444-444444444444",
            inputSymptomIds=["55555555-5555-4555-8555-555555555555"],
            urgency=UrgencyLevel.ROUTINE,
            possibleExplanations=[{"label": "Tension-type pattern (not a diagnosis)"}],
            guidance="Monitor symptoms and schedule a routine clinical check-in.",
            ruleHits=[],
            disclaimer=NON_DIAGNOSTIC_DISCLAIMER,
            seekCareWithin="24-48 hours if worsening",
            rulesetVersion=DEFAULT_RULESET_VERSION,
            generatedAt=datetime.now(timezone.utc),
            status=AssessmentStatus.COMPLETED,
        ),
        meta=ResponseMeta(
            requestId="33333333-3333-4333-8333-333333333333",
            rulesetVersion=DEFAULT_RULESET_VERSION,
        ),
    )
    dumped = envelope.model_dump(mode="json")
    assert dumped["data"]["urgency"] == "ROUTINE"
    assert dumped["meta"]["requestId"] == "33333333-3333-4333-8333-333333333333"

    err = ErrorEnvelope(
        error=ErrorDetail(code=ErrorCode.VALIDATION_ERROR, message="Invalid payload"),
        requestId="33333333-3333-4333-8333-333333333333",
    )
    assert err.model_dump(mode="json")["error"]["code"] == "VALIDATION_ERROR"
