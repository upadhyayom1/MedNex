"""As-of temporal validator and Express-to-ML feature adapter (missed_dose_features_v1)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from zoneinfo import ZoneInfo

from src.features import FeatureValidationError
from src.predictions.contracts import PredictionOccurrenceItem


def _to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _time_of_day_bucket(hour: int) -> str:
    if 5 <= hour <= 11:
        return "morning"
    if 12 <= hour <= 16:
        return "afternoon"
    if 17 <= hour <= 20:
        return "evening"
    return "night"


class FeatureValidator:
    """Enforces strict as-of prediction-time validity to block future-data leakage."""

    @staticmethod
    def validate_as_of(
        as_of: datetime,
        item: PredictionOccurrenceItem,
        *,
        require_future_due: bool = True,
    ) -> None:
        """Reject occurrences whose due time or feature timestamps violate as-of ordering."""
        as_of_utc = _to_utc(as_of)
        due_utc = _to_utc(item.dueAt)
        f = item.features

        if f.latestFeatureEventAt is not None:
            latest_utc = _to_utc(f.latestFeatureEventAt)
            if latest_utc > as_of_utc:
                raise FeatureValidationError(
                    f"Feature timestamp {latest_utc.isoformat()} is after asOf {as_of_utc.isoformat()}."
                )

        if require_future_due and (f.minutesUntilDue < 0 or due_utc < as_of_utc):
            raise FeatureValidationError(
                f"Occurrence '{item.occurrenceId}' dueAt ({due_utc.isoformat()}) cannot precede asOf ({as_of_utc.isoformat()})."
            )


def express_occurrence_to_ml_record(
    item: PredictionOccurrenceItem,
    *,
    as_of: datetime,
    require_future_due: bool = True,
) -> dict[str, Any]:
    """Translate Express camelCase occurrence features into missed_dose_features_v1 dict."""
    FeatureValidator.validate_as_of(as_of, item, require_future_due=require_future_due)

    due_utc = _to_utc(item.dueAt)
    local_due = due_utc.astimezone(ZoneInfo(item.timezone))
    weekday_name = local_due.strftime("%A")
    is_weekend = 1 if local_due.weekday() >= 5 else 0

    f = item.features
    prev_adherence = (f.takenLast30 / f.eligibleLast30) if f.eligibleLast30 > 0 else None
    adh_7 = (f.takenLast7 / f.eligibleLast7) if f.eligibleLast7 > 0 else None
    trend_7_vs_30 = (
        round(adh_7 - prev_adherence, 6)
        if adh_7 is not None and prev_adherence is not None
        else None
    )
    missed_7d = max(0, f.eligibleLast7 - f.takenLast7)
    missed_30d = max(0, f.eligibleLast30 - f.takenLast30)

    # Derive reminder response rate when history exists and caller omitted an explicit rate
    rem_rate = f.reminderResponseRate
    if rem_rate is None and f.historyCount > 0:
        denom = max(f.eligibleLast7, f.recentSnoozes, 1)
        rem_rate = round(max(0.0, min(1.0, 1.0 - (f.recentSnoozes / (denom + 1)))), 4)

    return {
        "occurrenceId": item.occurrenceId,
        "scheduled_datetime": local_due.strftime("%Y-%m-%d %H:%M:%S"),
        "scheduled_time": local_due.strftime("%H:%M:%S"),
        "time_of_day": _time_of_day_bucket(local_due.hour),
        "day_of_week": weekday_name,
        "dose_frequency": f.doseFrequency or "Once daily",
        "previous_adherence": round(prev_adherence, 6) if prev_adherence is not None else None,
        "missed_doses_last_7d": missed_7d,
        "missed_doses_last_30d": missed_30d,
        "snoozes_last_7d": f.recentSnoozes,
        "previous_dose_delay_avg": f.previousDoseDelayAvg,
        "time_since_last_dose": f.timeSinceLastDoseHours,
        "reminder_response_rate": rem_rate,
        "is_weekend": is_weekend,
        "recent_missed_streak": f.consecutiveMisses,
        "adherence_trend_7d_vs_30d": trend_7_vs_30,
        "history_count": f.historyCount,
        "same_hour_miss_rate": f.sameHourMissRate,
        "same_hour_observations": f.historyCount,
    }
