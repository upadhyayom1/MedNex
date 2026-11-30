"""Symptom triage orchestration service (extended across Phases 2, 4, and 5)."""

from __future__ import annotations

from typing import Any, Mapping, Sequence

from src.symptoms.catalog import SymptomCatalog
from src.symptoms.contracts import ConsentedContext, SymptomEntryInput
from src.symptoms.normalization import NormalizationResult, normalize_symptom_entries


class TriageService:
    """Deterministic symptom normalization, safety triage, and guidance service."""

    def __init__(self, catalog: SymptomCatalog | None = None) -> None:
        self.catalog = catalog or SymptomCatalog.from_json()

    def normalize_symptoms(
        self,
        entries: Sequence[SymptomEntryInput | Mapping[str, Any]],
        *,
        locale: str = "en-US",
        consented_context: ConsentedContext | None = None,
    ) -> NormalizationResult:
        """Normalize incoming symptom entries and assess input quality."""
        return normalize_symptom_entries(
            entries,
            catalog=self.catalog,
            locale=locale,
            consented_context=consented_context,
        )
