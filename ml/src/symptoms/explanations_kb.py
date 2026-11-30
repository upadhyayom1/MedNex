"""Curated educational symptom explanation knowledge base (non-diagnostic)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from src.symptoms.contracts import PossibleExplanationItem

DEFAULT_KB_PATH: Path = (
    Path(__file__).resolve().parent / "data" / "educational_possibilities_v1.json"
)


class EducationalKnowledgeBase:
    """Read-only curated educational possibilities separated from triage logic."""

    def __init__(
        self,
        version: str,
        review_status: str,
        entries: dict[str, list[PossibleExplanationItem]],
    ) -> None:
        self.version = version
        self.review_status = review_status
        self.entries = entries

    @classmethod
    def from_json(cls, path: Path | str = DEFAULT_KB_PATH) -> EducationalKnowledgeBase:
        raw: dict[str, Any] = json.loads(Path(path).read_text(encoding="utf-8"))
        entries: dict[str, list[PossibleExplanationItem]] = {}
        for code, items in raw.get("entries", {}).items():
            entries[str(code)] = [
                PossibleExplanationItem(label=str(item["label"]), note=item.get("note"))
                for item in items
            ]
        return cls(
            version=str(raw["knowledgeBaseVersion"]),
            review_status=str(raw.get("reviewStatus", "DRAFT_REQUIRES_CLINICIAN_REVIEW")),
            entries=entries,
        )

    def lookup(self, canonical_code: str) -> list[PossibleExplanationItem]:
        return list(self.entries.get(canonical_code, []))
