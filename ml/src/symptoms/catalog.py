"""Structured symptom catalog loader and exact alias/code lookup."""

from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
import re
from typing import Any

DEFAULT_CATALOG_PATH: Path = Path(__file__).resolve().parent / "data" / "symptom_catalog_v1.json"
_WS_PUNCT_RE = re.compile(r"[^a-z0-9\s]+")


def normalize_lookup_key(text: str) -> str:
    """Normalize text deterministically for exact dictionary lookup (no fuzzy guessing)."""
    cleaned = _WS_PUNCT_RE.sub(" ", text.strip().lower())
    return " ".join(cleaned.split())


@dataclass(frozen=True)
class MeasurementSpec:
    """Supported measurement unit and range specification."""

    field_name: str
    canonical_unit: str
    accepted_units: frozenset[str]
    min_value: float
    max_value: float


@dataclass(frozen=True)
class SymptomCatalogEntry:
    """Single canonical symptom entry loaded from versioned catalog data."""

    symptom_code: str
    canonical_name: str
    external_codes: tuple[str, ...]
    aliases: tuple[str, ...]
    labels: dict[str, str]
    supported_measurements: frozenset[str]

    def label_for_locale(self, locale: str = "en-US") -> str:
        if locale in self.labels:
            return self.labels[locale]
        lang = locale.split("-", 1)[0].lower()
        return self.labels.get(lang, self.canonical_name)


class SymptomCatalog:
    """Versioned, read-only catalog supporting exact code and alias resolution."""

    def __init__(
        self,
        catalog_version: str,
        review_status: str,
        entries: dict[str, SymptomCatalogEntry],
        measurements: dict[str, MeasurementSpec],
    ) -> None:
        self.catalog_version = catalog_version
        self.review_status = review_status
        self.entries = entries
        self.measurements = measurements

        self._by_code_upper: dict[str, str] = {}
        self._by_alias_norm: dict[str, str] = {}

        for code, entry in entries.items():
            self._by_code_upper[code.upper()] = code
            for ext in entry.external_codes:
                self._by_code_upper[ext.strip().upper()] = code
            self._by_alias_norm[normalize_lookup_key(entry.canonical_name)] = code
            for alias in entry.aliases:
                self._by_alias_norm[normalize_lookup_key(alias)] = code

    @classmethod
    def from_json(cls, path: Path | str = DEFAULT_CATALOG_PATH) -> SymptomCatalog:
        raw: dict[str, Any] = json.loads(Path(path).read_text(encoding="utf-8"))
        measurements: dict[str, MeasurementSpec] = {}
        for field_name, spec in raw.get("measurements", {}).items():
            measurements[field_name] = MeasurementSpec(
                field_name=field_name,
                canonical_unit=spec["unit"],
                accepted_units=frozenset(u.lower() for u in spec["acceptedUnits"]),
                min_value=float(spec["min"]),
                max_value=float(spec["max"]),
            )

        entries: dict[str, SymptomCatalogEntry] = {}
        for item in raw.get("symptoms", []):
            code = str(item["symptomCode"])
            entries[code] = SymptomCatalogEntry(
                symptom_code=code,
                canonical_name=str(item["canonicalName"]),
                external_codes=tuple(str(c) for c in item.get("externalCodes", [])),
                aliases=tuple(str(a) for a in item.get("aliases", [])),
                labels={str(k): str(v) for k, v in item.get("labels", {}).items()},
                supported_measurements=frozenset(item.get("supportedMeasurements", [])),
            )

        return cls(
            catalog_version=str(raw["catalogVersion"]),
            review_status=str(raw.get("reviewStatus", "DRAFT_REQUIRES_CLINICIAN_REVIEW")),
            entries=entries,
            measurements=measurements,
        )

    def resolve(
        self,
        *,
        symptom_code: str | None = None,
        symptom_name: str | None = None,
    ) -> SymptomCatalogEntry | None:
        """Resolve exact canonical code, external code, or recognized alias.

        Never guesses or fuzzy-matches unknown symptoms.
        """
        code_match: str | None = None
        name_match: str | None = None

        if symptom_code:
            code_match = self._by_code_upper.get(symptom_code.strip().upper())
        if symptom_name:
            name_match = self._by_alias_norm.get(normalize_lookup_key(symptom_name))

        if code_match and name_match and code_match != name_match:
            # Contradictory code vs name — handled explicitly by normalization quality checks
            return None
        resolved = code_match or name_match
        return self.entries.get(resolved) if resolved else None
