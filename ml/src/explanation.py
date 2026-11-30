"""Interpretable top-k risk factor explanations for Missed-Dose Logistic Regression."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
from sklearn.pipeline import Pipeline

from src.calibration import CalibratedPredictor

# Map conceptual input feature groups to stable factor codes & non-causal templates
_POSITIVE_TEMPLATES: dict[str, tuple[str, str]] = {
    "previous_adherence": (
        "LOW_PRIOR_ADHERENCE",
        "Lower historical adherence is associated with higher estimated miss risk.",
    ),
    "missed_doses_last_7d": (
        "RECENT_MISSES_7D",
        "Recent missed doses over the past 7 days are associated with higher estimated risk.",
    ),
    "missed_doses_last_30d": (
        "RECENT_MISSES_30D",
        "Elevated missed-dose frequency over the past 30 days increases estimated risk.",
    ),
    "recent_missed_streak": (
        "RECENT_MISS_STREAK",
        "Recent consecutive missed doses are associated with elevated near-term risk.",
    ),
    "adherence_trend_7d_vs_30d": (
        "DECLINING_ADHERENCE_TREND",
        "Recent adherence trend relative to the 30-day baseline is associated with higher risk.",
    ),
    "snoozes_last_7d": (
        "FREQUENT_SNOOZES",
        "Recent reminder snoozes in the past 7 days are associated with higher estimated risk.",
    ),
    "previous_dose_delay_avg": (
        "ELEVATED_DOSE_DELAY",
        "Average prior dose timing delay is associated with higher estimated risk.",
    ),
    "time_since_last_dose": (
        "DOSE_INTERVAL_PATTERN",
        "Elapsed interval since the prior dose is associated with higher estimated risk.",
    ),
    "reminder_response_rate": (
        "LOW_REMINDER_RESPONSE",
        "Lower historical reminder response is associated with higher estimated risk.",
    ),
    "time_of_day": (
        "TIME_OF_DAY_PATTERN",
        "Scheduled time-of-day pattern is associated with higher estimated miss risk.",
    ),
    "day_of_week": (
        "WEEKDAY_PATTERN",
        "Scheduled day-of-week pattern is associated with higher estimated miss risk.",
    ),
    "dose_frequency": (
        "SCHEDULE_FREQUENCY_PATTERN",
        "Prescribed daily dosing frequency is associated with higher estimated miss risk.",
    ),
    "is_weekend": (
        "WEEKEND_SCHEDULE",
        "Weekend schedule timing is associated with higher estimated miss risk.",
    ),
    "clock_time": (
        "CLOCK_TIME_PATTERN",
        "Scheduled clock hour is associated with higher estimated miss risk.",
    ),
    "missing_history": (
        "LIMITED_HISTORY_SIGNALS",
        "Incomplete historical records are associated with higher baseline uncertainty.",
    ),
}

_NEGATIVE_TEMPLATES: dict[str, tuple[str, str]] = {
    "previous_adherence": (
        "STRONG_PRIOR_ADHERENCE",
        "Higher historical adherence is associated with lower estimated miss risk.",
    ),
    "missed_doses_last_7d": (
        "FEW_RECENT_MISSES_7D",
        "Few missed doses in the past 7 days are associated with lower estimated risk.",
    ),
    "missed_doses_last_30d": (
        "FEW_RECENT_MISSES_30D",
        "Low 30-day missed-dose count is associated with lower estimated risk.",
    ),
    "recent_missed_streak": (
        "NO_RECENT_MISS_STREAK",
        "Absence of a recent missed-dose streak is associated with lower estimated risk.",
    ),
    "adherence_trend_7d_vs_30d": (
        "IMPROVING_ADHERENCE_TREND",
        "Recent adherence trend relative to the 30-day baseline is associated with lower risk.",
    ),
    "snoozes_last_7d": (
        "LOW_SNOOZE_COUNT",
        "Low reminder snooze activity in the past 7 days is associated with lower estimated risk.",
    ),
    "previous_dose_delay_avg": (
        "TIMELY_PRIOR_DOSES",
        "Low average prior dose delay is associated with lower estimated risk.",
    ),
    "time_since_last_dose": (
        "REGULAR_DOSE_INTERVAL",
        "Elapsed interval since the prior dose is associated with lower estimated risk.",
    ),
    "reminder_response_rate": (
        "HIGH_REMINDER_RESPONSE",
        "Consistent historical reminder responsiveness is associated with lower estimated risk.",
    ),
    "time_of_day": (
        "FAVORABLE_TIME_OF_DAY",
        "Scheduled time-of-day pattern is associated with lower estimated miss risk.",
    ),
    "day_of_week": (
        "FAVORABLE_WEEKDAY",
        "Scheduled day-of-week pattern is associated with lower estimated miss risk.",
    ),
    "dose_frequency": (
        "FAVORABLE_SCHEDULE_FREQUENCY",
        "Prescribed daily dosing frequency is associated with lower estimated miss risk.",
    ),
    "is_weekend": (
        "WEEKDAY_SCHEDULE",
        "Weekday schedule timing is associated with lower estimated miss risk.",
    ),
    "clock_time": (
        "FAVORABLE_CLOCK_TIME",
        "Scheduled clock hour is associated with lower estimated miss risk.",
    ),
    "missing_history": (
        "COMPLETE_HISTORY_AVAILABLE",
        "Complete recent history signals are associated with lower estimated uncertainty.",
    ),
}


@dataclass(frozen=True)
class ExplanationFactor:
    """Single interpretable factor returned by ExplanationService."""

    code: str
    description: str
    direction: str

    def to_dict(self) -> dict[str, str]:
        return {
            "code": self.code,
            "description": self.description,
            "direction": self.direction,
        }


def _group_for_transformed_feature(transformed_name: str) -> str:
    raw = transformed_name.split("__", 1)[-1]
    if raw in ("scheduled_hour", "scheduled_minute", "hour_sin", "hour_cos"):
        return "clock_time"
    if raw.startswith("time_of_day_"):
        return "time_of_day"
    if raw.startswith("day_of_week_"):
        return "day_of_week"
    if raw.startswith("dose_frequency_"):
        return "dose_frequency"
    if raw.endswith("_missing") or raw in (
        "missing_history_feature_count",
        "has_any_missing_history",
    ):
        return "missing_history"
    return raw


class ExplanationService:
    """Computes up to top-k non-causal log-odds factor explanations for Logistic Regression."""

    def __init__(self, max_factors: int = 3) -> None:
        if max_factors < 1:
            raise ValueError("max_factors must be >= 1.")
        self.max_factors = max_factors

    def top_factors(
        self,
        model_or_pipeline: Pipeline | CalibratedPredictor,
        X_row: pd.DataFrame,
    ) -> list[dict[str, str]]:
        """Return up to `max_factors` strongest feature-group contributions for 1 row."""
        if len(X_row) != 1:
            raise ValueError("ExplanationService.top_factors expects a single-row DataFrame.")

        pipeline = (
            model_or_pipeline.base_pipeline
            if isinstance(model_or_pipeline, CalibratedPredictor)
            else model_or_pipeline
        )
        if not isinstance(pipeline, Pipeline):
            return []

        preprocessor = pipeline.named_steps.get("preprocessor")
        classifier = pipeline.named_steps.get("classifier")
        if preprocessor is None or classifier is None or not hasattr(classifier, "coef_"):
            return []

        transformed = preprocessor.transform(X_row)
        if hasattr(transformed, "toarray"):
            values = transformed.toarray()[0]
        else:
            values = np.asarray(transformed, dtype="float64")[0]

        feature_names = list(preprocessor.get_feature_names_out())
        coefs = np.asarray(classifier.coef_[0], dtype="float64")
        contributions = values * coefs

        grouped_contribs: dict[str, float] = {}
        for fname, contrib in zip(feature_names, contributions):
            group = _group_for_transformed_feature(fname)
            grouped_contribs[group] = grouped_contribs.get(group, 0.0) + float(contrib)

        ranked = sorted(
            grouped_contribs.items(),
            key=lambda item: abs(item[1]),
            reverse=True,
        )

        factors: list[dict[str, str]] = []
        for group, total_contrib in ranked:
            if abs(total_contrib) < 1e-9:
                continue
            if total_contrib > 0:
                code, desc = _POSITIVE_TEMPLATES.get(
                    group,
                    ("MODEL_RISK_DRIVER", "Observed pattern is associated with higher estimated risk."),
                )
                direction = "INCREASES_RISK"
            else:
                code, desc = _NEGATIVE_TEMPLATES.get(
                    group,
                    ("MODEL_PROTECTIVE_PATTERN", "Observed pattern is associated with lower estimated risk."),
                )
                direction = "DECREASES_RISK"
            factors.append(
                ExplanationFactor(
                    code=code,
                    description=desc,
                    direction=direction,
                ).to_dict()
            )
            if len(factors) >= self.max_factors:
                break
        return factors
