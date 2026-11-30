"""Deterministic symptom normalization, measurement checks, and input-quality assessment."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Mapping, Sequence

from pydantic import ValidationError

from src.symptoms.catalog import SymptomCatalog, normalize_lookup_key
from src.symptoms.contracts import ConsentedContext, MeasuredValues, SymptomEntryInput
from src.symptoms.exceptions import SymptomValidationError


@dataclass(frozen=True)
class QualityIssue:
    """Structured input quality or uncertainty finding."""

    code: str
    message: str
    entry_id: str | None = None
    blocking_uncertainty: bool = True


@dataclass(frozen=True)
class NormalizedSymptom:
    """Normalized symptom entry preserving provenance, timestamps, and validated vitals."""

    entry_id: str
    raw_name: str | None
    raw_code: str | None
    canonical_code: str | None
    canonical_name: str | None
    localized_label: str | None
    is_supported: bool
    severity: int
    started_at: datetime | None
    ended_at: datetime | None
    duration_minutes: int | None
    notes: str | None
    measured_values: dict[str, float] = field(default_factory=dict)


@dataclass(frozen=True)
class NormalizationResult:
    """Complete output of TriageService.normalize_symptoms()."""

    catalog_version: str
    normalized_entries: list[NormalizedSymptom]
    quality_issues: list[QualityIssue]
    unsupported_entry_ids: list[str]
    duplicate_codes: list[str]
    has_blocking_uncertainty: bool


def _coerce_entry(raw_entry: SymptomEntryInput | Mapping[str, Any]) -> SymptomEntryInput:
    if isinstance(raw_entry, SymptomEntryInput):
        return raw_entry
    try:
        return SymptomEntryInput.model_validate(dict(raw_entry))
    except ValidationError as exc:
        raise SymptomValidationError(f"Invalid symptom entry payload: {exc}") from exc


def _validate_measurements(
    mv: MeasuredValues | None,
    catalog: SymptomCatalog,
    entry_id: str,
) -> dict[str, float]:
    if mv is None:
        return {}

    numeric_fields = (
        "temperatureC",
        "heartRateBpm",
        "systolicBp",
        "diastolicBp",
        "spo2Pct",
        "respiratoryRate",
    )
    cleaned: dict[str, float] = {}
    for field_name in numeric_fields:
        val = getattr(mv, field_name)
        if val is None:
            continue
        spec = catalog.measurements.get(field_name)
        if spec is None:
            raise SymptomValidationError(
                f"Unsupported measurement '{field_name}' on entry '{entry_id}'."
            )
        if not (spec.min_value <= float(val) <= spec.max_value):
            raise SymptomValidationError(
                f"Measurement '{field_name}'={val} outside valid range "
                f"[{spec.min_value}, {spec.max_value}] on entry '{entry_id}'."
            )
        cleaned[field_name] = float(val)

    if mv.units is not None:
        for field_name, unit_str in mv.units.items():
            spec = catalog.measurements.get(field_name)
            if spec is None:
                raise SymptomValidationError(
                    f"Unit provided for unsupported measurement '{field_name}'."
                )
            if unit_str.strip().lower() not in spec.accepted_units:
                raise SymptomValidationError(
                    f"Invalid unit '{unit_str}' for '{field_name}'. "
                    f"Expected one of {sorted(spec.accepted_units)}."
                )

    return cleaned


def normalize_symptom_entries(
    entries: Sequence[SymptomEntryInput | Mapping[str, Any]],
    *,
    catalog: SymptomCatalog,
    locale: str = "en-US",
    consented_context: ConsentedContext | None = None,
) -> NormalizationResult:
    """Normalize entries against SymptomCatalog and detect quality/contradiction issues."""
    issues: list[QualityIssue] = []

    if consented_context is not None and not consented_context.consentGranted:
        issues.append(
            QualityIssue(
                code="CONSENT_NOT_GRANTED",
                message="Consented context flag is false; assessment cannot rely on user context.",
                blocking_uncertainty=True,
            )
        )

    if not entries:
        issues.append(
            QualityIssue(
                code="EMPTY_SYMPTOMS",
                message="No symptom entries were submitted for assessment.",
                blocking_uncertainty=True,
            )
        )
        return NormalizationResult(
            catalog_version=catalog.catalog_version,
            normalized_entries=[],
            quality_issues=issues,
            unsupported_entry_ids=[],
            duplicate_codes=[],
            has_blocking_uncertainty=True,
        )

    normalized: list[NormalizedSymptom] = []
    unsupported_ids: list[str] = []
    seen_by_code: dict[str, list[NormalizedSymptom]] = {}
    duplicate_codes: list[str] = []

    for raw in entries:
        entry = _coerce_entry(raw)
        measurements = _validate_measurements(entry.measuredValues, catalog, entry.id)

        # Check explicit code vs name contradiction before resolving
        code_hit = (
            catalog._by_code_upper.get(entry.symptomCode.strip().upper())
            if entry.symptomCode
            else None
        )
        name_hit = (
            catalog._by_alias_norm.get(normalize_lookup_key(entry.symptomName))
            if entry.symptomName
            else None
        )
        if code_hit and name_hit and code_hit != name_hit:
            issues.append(
                QualityIssue(
                    code="CONTRADICTORY_ENTRIES",
                    message=(
                        f"Entry '{entry.id}' symptomCode '{entry.symptomCode}' ({code_hit}) "
                        f"conflicts with symptomName '{entry.symptomName}' ({name_hit})."
                    ),
                    entry_id=entry.id,
                    blocking_uncertainty=True,
                )
            )
            resolved = None
        else:
            resolved = catalog.resolve(
                symptom_code=entry.symptomCode,
                symptom_name=entry.symptomName,
            )

        if resolved is None:
            unsupported_ids.append(entry.id)
            if not (code_hit and name_hit and code_hit != name_hit):
                issues.append(
                    QualityIssue(
                        code="UNSUPPORTED_SYMPTOM",
                        message=(
                            f"Symptom on entry '{entry.id}' is not in catalog "
                            f"'{catalog.catalog_version}' and will not be guessed."
                        ),
                        entry_id=entry.id,
                        blocking_uncertainty=True,
                    )
                )

        # Duration checks
        computed_duration = entry.durationMinutes
        if entry.startedAt is None and entry.durationMinutes is None:
            issues.append(
                QualityIssue(
                    code="MISSING_DURATION",
                    message=f"Entry '{entry.id}' is missing both startedAt and durationMinutes.",
                    entry_id=entry.id,
                    blocking_uncertainty=True,
                )
            )
        elif entry.startedAt is not None and entry.endedAt is not None:
            actual_mins = int((entry.endedAt - entry.startedAt).total_seconds() // 60)
            if computed_duration is None:
                computed_duration = actual_mins
            elif abs(computed_duration - actual_mins) > 30:
                issues.append(
                    QualityIssue(
                        code="CONTRADICTORY_DURATION",
                        message=(
                            f"Entry '{entry.id}' durationMinutes ({computed_duration}) disagrees "
                            f"with startedAt/endedAt span ({actual_mins} min)."
                        ),
                        entry_id=entry.id,
                        blocking_uncertainty=True,
                    )
                )

        # Fever vs very low temperature contradiction check
        if (
            resolved is not None
            and resolved.symptom_code == "SYM_FEVER"
            and "temperatureC" in measurements
            and measurements["temperatureC"] < 35.5
            and entry.endedAt is None
            and entry.severity >= 5
        ):
            issues.append(
                QualityIssue(
                    code="CONTRADICTORY_ENTRIES",
                    message=(
                        f"Entry '{entry.id}' reports active moderate/severe fever alongside "
                        f"low temperatureC={measurements['temperatureC']}."
                    ),
                    entry_id=entry.id,
                    blocking_uncertainty=True,
                )
            )

        norm_item = NormalizedSymptom(
            entry_id=entry.id,
            raw_name=entry.symptomName,
            raw_code=entry.symptomCode,
            canonical_code=resolved.symptom_code if resolved else None,
            canonical_name=resolved.canonical_name if resolved else None,
            localized_label=resolved.label_for_locale(locale) if resolved else None,
            is_supported=resolved is not None,
            severity=entry.severity,
            started_at=entry.startedAt,
            ended_at=entry.endedAt,
            duration_minutes=computed_duration,
            notes=entry.notes,
            measured_values=measurements,
        )
        normalized.append(norm_item)

        if resolved is not None:
            seen_by_code.setdefault(resolved.symptom_code, []).append(norm_item)

    # Duplicate symptom detection
    for code, group in seen_by_code.items():
        if len(group) > 1:
            duplicate_codes.append(code)
            severities = [item.severity for item in group]
            if max(severities) - min(severities) >= 4:
                issues.append(
                    QualityIssue(
                        code="CONTRADICTORY_ENTRIES",
                        message=(
                            f"Duplicate symptom '{code}' has conflicting severities "
                            f"({min(severities)} vs {max(severities)})."
                        ),
                        blocking_uncertainty=True,
                    )
                )
            else:
                issues.append(
                    QualityIssue(
                        code="DUPLICATE_SYMPTOM",
                        message=f"Duplicate symptom '{code}' submitted {len(group)} times.",
                        blocking_uncertainty=False,
                    )
                )

    has_blocking = any(issue.blocking_uncertainty for issue in issues)
    return NormalizationResult(
        catalog_version=catalog.catalog_version,
        normalized_entries=normalized,
        quality_issues=issues,
        unsupported_entry_ids=unsupported_ids,
        duplicate_codes=sorted(duplicate_codes),
        has_blocking_uncertainty=has_blocking,
    )
