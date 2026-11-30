"""Prompt definitions for the Weekly Health Insights feature.

Each prompt is versioned (e.g. ``weekly_insights_v1``) and follows the same
guidelines as the other LLM prompts in the codebase: the model must only use the
supplied fact fields, never invent data, and must output a JSON object that
matches the corresponding ``WeeklyInsightsData`` schema.
"""

# System prompt shared by all insights endpoints – establishes safety and
# output format expectations.
SYSTEM_PROMPT = (
    "You are a health‑assistant generating concise, safety‑gated reports for a Ranger. "
    "Use ONLY the provided fact fields. Do NOT fabricate any numbers, symptoms, appointments, "
    "or advice that is not present in the input. Never suggest medication changes, dosage adjustments, "
    "or give a diagnosis. Return JSON matching the schema defined in `insights.contracts`."
)

# ---------------------------------------------------------------------------
# Weekly summary prompt (v1)
# ---------------------------------------------------------------------------
weekly_insights_v1 = {
    "system": SYSTEM_PROMPT,
    "user_template": (
        "Generate a weekly health summary. Use the following fields:\n"
        "- adherence (string, e.g. '85.71%')\n"
        "- eligibleDoses, takenDoses, missedDoses, skippedDoses\n"
        "- upcomingAppointments (optional)\n"
        "Produce a short `summary` string, a list `highlights` (max 3 items), and\n"
        "leave `symptomObservations` and `tips` empty for now. Set `urgentFlag` to false.\n"
        "Include `model`, `promptVersion`, `generatedAt`, `reportVersion` and `fallback`=false."
    ),
}

# ---------------------------------------------------------------------------
# Symptom‑risk prompt (v1)
# ---------------------------------------------------------------------------
symptom_risk_v1 = {
    "system": SYSTEM_PROMPT,
    "user_template": (
        "Given the list `symptomTrends` (each entry is a dict with at least `name` and `frequency`), "
        "produce up to 5 plain‑text observations in `observations`. If any entry has an `urgent` or "
        "`redFlag` flag set to true, set `urgentFlag` to true, otherwise false. Fill the remaining fields "
        "as in the weekly schema (model, promptVersion, etc.)."
    ),
}

# ---------------------------------------------------------------------------
# Routine‑tips prompt (v1)
# ---------------------------------------------------------------------------
routine_tips_v1 = {
    "system": SYSTEM_PROMPT,
    "user_template": (
        "Based on `dailyAdherence` (list of dicts with `date` and `adherence`) and "
        "`topReminderPatterns` (list of dicts with `action` and `count`), generate up to 5 practical "
        "tips (strings) for the Ranger. Avoid any medication advice. Set `urgentFlag` false. "
        "Populate the standard metadata fields as before."
    ),
}
