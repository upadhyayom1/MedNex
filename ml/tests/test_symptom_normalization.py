"""Phase 2 tests for SymptomCatalog, TriageService.normalize_symptoms, and quality checks."""

from __future__ import annotations

import pytest

from src.symptoms.catalog import SymptomCatalog
from src.symptoms.contracts import ConsentedContext
from src.symptoms.exceptions import SymptomValidationError
from src.symptoms.triage import TriageService


def _entry(**overrides: object) -> dict[str, object]:
    item: dict[str, object] = {
        "id": "entry-1",
        "symptomName": "Headache",
        "symptomCode": None,
        "severity": 4,
        "startedAt": "2026-11-30T08:00:00Z",
        "endedAt": None,
        "measuredValues": None,
    }
    item.update(overrides)
    return item


def test_catalog_loads_and_resolves_aliases_and_external_codes() -> None:
    catalog = SymptomCatalog.from_json()
    assert catalog.catalog_version == "symptom-catalog-v1"
    assert catalog.resolve(symptom_code="R51") is not None
    assert catalog.resolve(symptom_code="R51").symptom_code == "SYM_HEADACHE"  # type: ignore[union-attr]
    assert catalog.resolve(symptom_name="  Chest Tightness! ").symptom_code == "SYM_CHEST_PAIN"  # type: ignore[union-attr]
    assert catalog.resolve(symptom_name="shortness of breath").symptom_code == "SYM_BREATHING_DIFFICULTY"  # type: ignore[union-attr]
    assert catalog.resolve(symptom_name="completely unknown xyz symptom") is None


def test_normalize_aliases_and_canonical_recognition() -> None:
    service = TriageService()
    res = service.normalize_symptoms(
        [
            _entry(id="e1", symptomName="Migraine"),
            _entry(id="e2", symptomName=None, symptomCode="SYM_FEVER", measuredValues={"temperatureC": 38.4}),
        ]
    )
    assert res.has_blocking_uncertainty is False
    assert res.normalized_entries[0].canonical_code == "SYM_HEADACHE"
    assert res.normalized_entries[1].canonical_code == "SYM_FEVER"
    assert res.normalized_entries[1].measured_values["temperatureC"] == 38.4


def test_unknown_symptom_never_guessed() -> None:
    service = TriageService()
    res = service.normalize_symptoms([_entry(id="e-unk", symptomName="blinking toe syndrome")])
    assert res.has_blocking_uncertainty is True
    assert res.unsupported_entry_ids == ["e-unk"]
    assert res.normalized_entries[0].is_supported is False
    assert res.normalized_entries[0].canonical_code is None
    assert any(i.code == "UNSUPPORTED_SYMPTOM" for i in res.quality_issues)


def test_duplicate_and_contradictory_symptoms_detected() -> None:
    service = TriageService()
    # Consistent duplicates
    dup = service.normalize_symptoms(
        [
            _entry(id="d1", symptomName="Headache", severity=4),
            _entry(id="d2", symptomName="Migraine", severity=5),
        ]
    )
    assert dup.duplicate_codes == ["SYM_HEADACHE"]
    assert any(i.code == "DUPLICATE_SYMPTOM" for i in dup.quality_issues)

    # Divergent severity duplicates -> contradictory
    conflict = service.normalize_symptoms(
        [
            _entry(id="c1", symptomName="Headache", severity=2),
            _entry(id="c2", symptomName="Migraine", severity=9),
        ]
    )
    assert conflict.has_blocking_uncertainty is True
    assert any(i.code == "CONTRADICTORY_ENTRIES" for i in conflict.quality_issues)


def test_contradictory_code_vs_name_and_fever_vs_temp() -> None:
    service = TriageService()
    res = service.normalize_symptoms(
        [
            _entry(id="x1", symptomCode="SYM_CHEST_PAIN", symptomName="Headache"),
            _entry(id="x2", symptomName="Fever", severity=7, measuredValues={"temperatureC": 34.5}),
        ]
    )
    assert res.has_blocking_uncertainty is True
    codes = [i.code for i in res.quality_issues]
    assert codes.count("CONTRADICTORY_ENTRIES") == 2


def test_invalid_units_and_measurement_ranges_rejected() -> None:
    service = TriageService()
    with pytest.raises(SymptomValidationError, match="Invalid unit"):
        service.normalize_symptoms(
            [_entry(measuredValues={"temperatureC": 38.0, "units": {"temperatureC": "degF"}})]
        )

    with pytest.raises(SymptomValidationError):
        service.normalize_symptoms([_entry(measuredValues={"spo2Pct": 25.0})])


def test_missing_and_contradictory_duration_and_empty_list() -> None:
    service = TriageService()
    missing_dur = service.normalize_symptoms([_entry(startedAt=None, durationMinutes=None)])
    assert missing_dur.has_blocking_uncertainty is True
    assert any(i.code == "MISSING_DURATION" for i in missing_dur.quality_issues)

    conflict_dur = service.normalize_symptoms(
        [
            _entry(
                startedAt="2026-11-30T08:00:00Z",
                endedAt="2026-11-30T12:00:00Z",
                durationMinutes=10,
            )
        ]
    )
    assert conflict_dur.has_blocking_uncertainty is True
    assert any(i.code == "CONTRADICTORY_DURATION" for i in conflict_dur.quality_issues)

    empty_res = service.normalize_symptoms([])
    assert empty_res.has_blocking_uncertainty is True
    assert any(i.code == "EMPTY_SYMPTOMS" for i in empty_res.quality_issues)

    no_consent = service.normalize_symptoms(
        [_entry()],
        consented_context=ConsentedContext(consentGranted=False),
    )
    assert no_consent.has_blocking_uncertainty is True
    assert any(i.code == "CONSENT_NOT_GRANTED" for i in no_consent.quality_issues)
