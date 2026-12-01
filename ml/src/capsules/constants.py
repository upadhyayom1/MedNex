"""Versioned constants and safety defaults for Capsule / Medicine Explanation."""

from __future__ import annotations

CAPSULE_PROMPT_VERSION: str = "capsule-explain-v1"
CAPSULE_FALLBACK_VERSION: str = "capsule-fallback-v1"

DEFAULT_UNKNOWN_FACTS_WARNING: str = (
    "Specific active ingredients, drug interactions, contraindications, side effects, "
    "and catch-up dosing decisions are not independently verified here. Confirm clinical "
    "details with your prescribing doctor or pharmacist."
)

DEFAULT_UNVERIFIED_PURPOSE_NOTE: str = (
    "Any stated purpose or schedule reflects what was entered in the app and has not "
    "been independently verified against a clinical drug reference."
)
