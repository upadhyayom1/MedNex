"""Deterministic cold-start baseline and reference baselines for Missed-Dose ML.

This module implements:
1. `DeterministicRulesBaseline` — the configurable, non-learned cold-start and
   rules-based predictor returning `predictionSource="BASELINE"` and
   `riskBand="INSUFFICIENT_DATA"` when history is below threshold.
2. `RecentMissRateBaseline` — deterministic `1 - previous_adherence` reference.
3. `MajorityClassBaseline` — training-prevalence reference classifier for Phase 4+.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
import math
from typing import Any, Literal, Mapping, Sequence

import numpy as np
import pandas as pd

from src.config import FEATURE_SCHEMA_VERSION
from src.features import FeatureTransformConfig, FeatureValidationError, transform_features

RiskBand = Literal["LOW", "MODERATE", "HIGH", "INSUFFICIENT_DATA"]
BASELINE_VERSION: str = "missed-dose-baseline-v1"


@dataclass(frozen=True)
class BaselineConfig:
    """Configurable thresholds and weights for the deterministic rules baseline."""

    version: str = BASELINE_VERSION
    min_history_count: int = 5
    min_time_pattern_evidence: int = 5
    cold_start_fallback_probability: float = 0.50

    # Deterministic risk-scoring weights and thresholds (not learned from data)
    recent_miss_rate_weight: float = 0.55
    recent_7d_boost_per_dose: float = 0.03
    max_recent_7d_boost: float = 0.21
    streak_threshold: int = 2
    streak_step_boost: float = 0.06
    max_streak_boost: float = 0.24
    low_reminder_response_threshold: float = 0.70
    low_reminder_response_weight: float = 0.15
    snooze_threshold: int = 5
    snooze_boost_per_unit: float = 0.01
    max_snooze_boost: float = 0.08
    high_delay_threshold_minutes: float = 60.0
    high_delay_boost: float = 0.06
    time_pattern_weight: float = 0.12

    # Risk-band boundaries
    low_max_probability: float = 0.30
    high_min_probability: float = 0.60
    classification_threshold: float = 0.50
    max_factors: int = 3

    def __post_init__(self) -> None:
        if self.min_history_count < 1:
            raise ValueError("min_history_count must be >= 1.")
        if self.min_time_pattern_evidence < 1:
            raise ValueError("min_time_pattern_evidence must be >= 1.")
        if not (0.0 <= self.cold_start_fallback_probability <= 1.0):
            raise ValueError("cold_start_fallback_probability must be in [0, 1].")
        if not (0.0 < self.low_max_probability < self.high_min_probability < 1.0):
            raise ValueError("Risk band thresholds must satisfy 0 < low_max < high_min < 1.")
        if not (0.0 < self.classification_threshold < 1.0):
            raise ValueError("classification_threshold must be in (0, 1).")


@dataclass(frozen=True)
class BaselineFactor:
    """Single interpretable factor contributing to a baseline risk estimate."""

    code: str
    description: str
    direction: Literal["INCREASES_RISK", "DECREASES_RISK", "NEUTRAL"]
    magnitude: float = 0.0

    def to_public_dict(self) -> dict[str, str]:
        return {
            "code": self.code,
            "description": self.description,
            "direction": self.direction,
        }


@dataclass(frozen=True)
class BaselinePrediction:
    """Structured prediction returned by DeterministicRulesBaseline."""

    occurrenceId: str
    missProbability: float | None
    riskBand: RiskBand
    factors: list[dict[str, str]]
    predictionSource: Literal["BASELINE"]
    modelVersion: str
    featureSchemaVersion: str

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _is_missing(value: Any) -> bool:
    if value is None:
        return True
    if isinstance(value, (float, np.floating)):
        return bool(np.isnan(value))
    return bool(pd.isna(value))


def _clamp_probability(value: float) -> float:
    if not math.isfinite(value):
        raise ValueError(f"Non-finite probability encountered: {value}")
    return float(min(1.0, max(0.0, value)))


def _resolve_risk_band(prob: float, config: BaselineConfig) -> RiskBand:
    if prob >= config.high_min_probability:
        return "HIGH"
    if prob >= config.low_max_probability:
        return "MODERATE"
    return "LOW"


class DeterministicRulesBaseline:
    """Non-learned, deterministic cold-start and rules-based missed-dose baseline."""

    is_learned: bool = False

    def __init__(self, config: BaselineConfig | None = None) -> None:
        self.config = config or BaselineConfig()

    def fit(self, X: pd.DataFrame, y: Any = None) -> DeterministicRulesBaseline:
        """No-op fit for sklearn-style compatibility; baseline never learns from targets."""
        return self

    def _has_sufficient_history(self, row: Mapping[str, Any]) -> tuple[bool, str | None]:
        """Check whether enough historical observations exist for a rule estimate."""
        history_count = row.get("history_count", row.get("historyCount"))
        if not _is_missing(history_count):
            count_val = float(history_count)
            if count_val < 0 or not math.isfinite(count_val):
                raise FeatureValidationError("history_count must be a finite non-negative number.")
            if count_val < self.config.min_history_count:
                return (
                    False,
                    f"Only {int(count_val)} historical observations available "
                    f"(minimum {self.config.min_history_count} required).",
                )

        if _is_missing(row.get("previous_adherence")) or _is_missing(
            row.get("reminder_response_rate")
        ):
            return (
                False,
                "Prior adherence or reminder response history is unavailable (cold-start state).",
            )

        return True, None

    def _score_row(
        self,
        row: Mapping[str, Any],
        occurrence_id: str,
    ) -> tuple[BaselinePrediction, float]:
        """Evaluate deterministic rules on one record.

        Returns `(BaselinePrediction, numeric_score_for_eval)`. For insufficient history,
        `BaselinePrediction.missProbability` is `None` and `riskBand` is `INSUFFICIENT_DATA`
        to avoid fabricating a misleadingly precise probability, while `numeric_score_for_eval`
        is the documented uninformative `cold_start_fallback_probability` for offline batch
        evaluation.
        """
        sufficient, reason = self._has_sufficient_history(row)
        if not sufficient:
            factors = [
                BaselineFactor(
                    code="INSUFFICIENT_HISTORY",
                    description=reason
                    or "Insufficient historical observations to estimate missed-dose risk.",
                    direction="NEUTRAL",
                    magnitude=0.0,
                ).to_public_dict()
            ]
            prediction = BaselinePrediction(
                occurrenceId=occurrence_id,
                missProbability=None,
                riskBand="INSUFFICIENT_DATA",
                factors=factors,
                predictionSource="BASELINE",
                modelVersion=self.config.version,
                featureSchemaVersion=FEATURE_SCHEMA_VERSION,
            )
            return prediction, self.config.cold_start_fallback_probability

        cfg = self.config
        prev_adh = float(row["previous_adherence"])
        missed_7d = float(row["missed_doses_last_7d"])
        streak = float(row["recent_missed_streak"])
        snoozes_7d = float(row["snoozes_last_7d"])
        reminder_resp = float(row["reminder_response_rate"])
        delay_avg = row.get("previous_dose_delay_avg")

        factors: list[BaselineFactor] = []

        # 1. Base risk from recent adherence complement
        prior_miss_rate = 1.0 - prev_adh
        score = cfg.recent_miss_rate_weight * prior_miss_rate
        if prior_miss_rate >= 0.35:
            factors.append(
                BaselineFactor(
                    code="LOW_PRIOR_ADHERENCE",
                    description=(
                        f"Historical adherence ({prev_adh:.0%}) is associated with higher miss risk."
                    ),
                    direction="INCREASES_RISK",
                    magnitude=score,
                )
            )

        # 2. Recent 7-day missed dose count
        if missed_7d > 0:
            boost_7d = min(cfg.max_recent_7d_boost, missed_7d * cfg.recent_7d_boost_per_dose)
            score += boost_7d
            if missed_7d >= 3:
                factors.append(
                    BaselineFactor(
                        code="RECENT_MISSES_7D",
                        description=(
                            f"{int(missed_7d)} missed doses in the past 7 days indicate elevated "
                            "short-term risk."
                        ),
                        direction="INCREASES_RISK",
                        magnitude=boost_7d,
                    )
                )

        # 3. Sustained consecutive missed doses
        if streak >= cfg.streak_threshold:
            steps = streak - cfg.streak_threshold + 1
            streak_boost = min(cfg.max_streak_boost, steps * cfg.streak_step_boost)
            score += streak_boost
            factors.append(
                BaselineFactor(
                    code="SUSTAINED_MISS_STREAK",
                    description=(
                        f"{int(streak)} consecutive missed doses were recorded recently, "
                        "indicating elevated risk."
                    ),
                    direction="INCREASES_RISK",
                    magnitude=streak_boost,
                )
            )

        # 4. Reminder response & snoozes
        if reminder_resp < cfg.low_reminder_response_threshold:
            gap = (cfg.low_reminder_response_threshold - reminder_resp) / max(
                cfg.low_reminder_response_threshold, 1e-6
            )
            resp_boost = cfg.low_reminder_response_weight * gap
            score += resp_boost
            factors.append(
                BaselineFactor(
                    code="LOW_REMINDER_RESPONSE",
                    description=(
                        f"Historical reminder response rate ({reminder_resp:.0%}) is below "
                        f"{cfg.low_reminder_response_threshold:.0%}."
                    ),
                    direction="INCREASES_RISK",
                    magnitude=resp_boost,
                )
            )

        if snoozes_7d > cfg.snooze_threshold:
            extra_snoozes = snoozes_7d - cfg.snooze_threshold
            snooze_boost = min(cfg.max_snooze_boost, extra_snoozes * cfg.snooze_boost_per_unit)
            score += snooze_boost
            factors.append(
                BaselineFactor(
                    code="FREQUENT_SNOOZES",
                    description=(
                        f"{int(snoozes_7d)} reminder snoozes in the past 7 days are associated "
                        "with elevated miss risk."
                    ),
                    direction="INCREASES_RISK",
                    magnitude=snooze_boost,
                )
            )

        # 5. Historical average delay (when available)
        if not _is_missing(delay_avg) and float(delay_avg) > cfg.high_delay_threshold_minutes:
            score += cfg.high_delay_boost
            factors.append(
                BaselineFactor(
                    code="HIGH_HISTORICAL_DELAY",
                    description=(
                        f"Average historical dose delay ({float(delay_avg):.0f} min) is elevated."
                    ),
                    direction="INCREASES_RISK",
                    magnitude=cfg.high_delay_boost,
                )
            )

        # 6. Time-of-day behavior adjustment ONLY when sufficient same-hour evidence exists
        same_hour_obs = row.get("same_hour_observations", row.get("sameHourObservations"))
        same_hour_rate = row.get("same_hour_miss_rate", row.get("sameHourMissRate"))
        if not _is_missing(same_hour_obs) and not _is_missing(same_hour_rate):
            obs_count = float(same_hour_obs)
            rate_val = float(same_hour_rate)
            if obs_count < 0 or not math.isfinite(obs_count):
                raise FeatureValidationError("same_hour_observations must be non-negative.")
            if not (0.0 <= rate_val <= 1.0):
                raise FeatureValidationError("same_hour_miss_rate must be in [0, 1].")
            if obs_count >= cfg.min_time_pattern_evidence:
                delta = rate_val - prior_miss_rate
                time_adj = cfg.time_pattern_weight * delta
                score += time_adj
                if delta >= 0.10:
                    factors.append(
                        BaselineFactor(
                            code="TIME_PATTERN_ELEVATED",
                            description=(
                                f"Historical miss rate at this time of day ({rate_val:.0%}) "
                                "is higher than overall prior adherence."
                            ),
                            direction="INCREASES_RISK",
                            magnitude=abs(time_adj),
                        )
                    )
                elif delta <= -0.10:
                    factors.append(
                        BaselineFactor(
                            code="TIME_PATTERN_FAVORABLE",
                            description=(
                                f"Historical miss rate at this time of day ({rate_val:.0%}) "
                                "is lower than overall prior adherence."
                            ),
                            direction="DECREASES_RISK",
                            magnitude=abs(time_adj),
                        )
                    )

        prob = _clamp_probability(score)
        risk_band = _resolve_risk_band(prob, cfg)

        if not factors:
            factors.append(
                BaselineFactor(
                    code="CONSISTENT_RECENT_ADHERENCE",
                    description="Recent adherence and reminder responsiveness have been steady.",
                    direction="DECREASES_RISK",
                    magnitude=0.0,
                )
            )

        top_factors = [
            f.to_public_dict()
            for f in sorted(factors, key=lambda item: item.magnitude, reverse=True)[
                : cfg.max_factors
            ]
        ]

        prediction = BaselinePrediction(
            occurrenceId=occurrence_id,
            missProbability=round(prob, 6),
            riskBand=risk_band,
            factors=top_factors,
            predictionSource="BASELINE",
            modelVersion=cfg.version,
            featureSchemaVersion=FEATURE_SCHEMA_VERSION,
        )
        return prediction, prob

    def predict_one(
        self,
        record: Mapping[str, Any],
        occurrence_id: str = "occurrence-0",
        validate_schema: bool = True,
        negative_elapsed_policy: Literal["reject", "coerce_nan"] = "reject",
    ) -> BaselinePrediction:
        """Produce a structured deterministic baseline prediction for a single occurrence."""
        if not isinstance(record, Mapping) or not record:
            raise FeatureValidationError("Baseline input record must be a non-empty mapping.")

        if validate_schema:
            transform_features(
                pd.DataFrame([dict(record)]),
                config=FeatureTransformConfig(negative_elapsed_policy=negative_elapsed_policy),
            )

        occ_id = str(record.get("occurrenceId", occurrence_id))
        prediction, _ = self._score_row(record, occurrence_id=occ_id)
        return prediction

    def predict_batch(
        self,
        records: Sequence[Mapping[str, Any]] | pd.DataFrame,
        validate_schema: bool = True,
        negative_elapsed_policy: Literal["reject", "coerce_nan"] = "reject",
    ) -> list[BaselinePrediction]:
        """Produce deterministic baseline predictions preserving input order."""
        if isinstance(records, pd.DataFrame):
            if records.empty:
                raise FeatureValidationError("Cannot run baseline prediction on empty DataFrame.")
            if validate_schema:
                transform_features(
                    records,
                    config=FeatureTransformConfig(negative_elapsed_policy=negative_elapsed_policy),
                )
            rows = records.to_dict(orient="records")
        else:
            if not records:
                raise FeatureValidationError("Cannot run baseline prediction on empty sequence.")
            rows = [dict(r) for r in records]
            if validate_schema:
                transform_features(
                    pd.DataFrame(rows),
                    config=FeatureTransformConfig(negative_elapsed_policy=negative_elapsed_policy),
                )

        predictions: list[BaselinePrediction] = []
        for idx, row in enumerate(rows):
            occ_id = str(row.get("occurrenceId", f"occurrence-{idx}"))
            pred, _ = self._score_row(row, occurrence_id=occ_id)
            predictions.append(pred)
        return predictions

    def predict_proba(self, X: pd.DataFrame) -> np.ndarray:
        """Return sklearn-style `(n_samples, 2)` probabilities for evaluation comparison."""
        if X.empty:
            raise FeatureValidationError("Cannot call predict_proba on empty DataFrame.")
        rows = X.to_dict(orient="records")
        pos_probs = np.empty(len(rows), dtype="float64")
        for idx, row in enumerate(rows):
            _, eval_prob = self._score_row(row, occurrence_id=f"row-{idx}")
            pos_probs[idx] = eval_prob
        neg_probs = 1.0 - pos_probs
        return np.column_stack([neg_probs, pos_probs])

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        """Return binary predictions using `classification_threshold`."""
        probs = self.predict_proba(X)[:, 1]
        return (probs >= self.config.classification_threshold).astype("int64")


class RecentMissRateBaseline:
    """Simple deterministic reference baseline using `1 - previous_adherence`."""

    is_learned: bool = False

    def __init__(self, fallback_probability: float = 0.50) -> None:
        if not (0.0 <= fallback_probability <= 1.0):
            raise ValueError("fallback_probability must be in [0, 1].")
        self.fallback_probability = fallback_probability

    def fit(self, X: pd.DataFrame, y: Any = None) -> RecentMissRateBaseline:
        return self

    def predict_proba(self, X: pd.DataFrame) -> np.ndarray:
        if "previous_adherence" not in X.columns:
            raise FeatureValidationError("Column 'previous_adherence' is required.")
        adh = pd.to_numeric(X["previous_adherence"], errors="coerce")
        pos = (1.0 - adh).fillna(self.fallback_probability).clip(0.0, 1.0).to_numpy(dtype="float64")
        return np.column_stack([1.0 - pos, pos])

    def predict(self, X: pd.DataFrame, threshold: float = 0.50) -> np.ndarray:
        return (self.predict_proba(X)[:, 1] >= threshold).astype("int64")


class MajorityClassBaseline:
    """Always-majority statistical reference baseline fitted on training labels only."""

    def __init__(self) -> None:
        self.positive_rate_: float | None = None
        self.majority_class_: int | None = None

    def fit(self, X: pd.DataFrame, y: Sequence[int] | np.ndarray | pd.Series) -> MajorityClassBaseline:
        y_arr = np.asarray(y, dtype="float64")
        if y_arr.size == 0:
            raise ValueError("Cannot fit MajorityClassBaseline on empty target array.")
        pos_rate = float(np.mean(y_arr))
        self.positive_rate_ = _clamp_probability(pos_rate)
        self.majority_class_ = 1 if self.positive_rate_ >= 0.5 else 0
        return self

    def predict_proba(self, X: pd.DataFrame) -> np.ndarray:
        if self.positive_rate_ is None:
            raise RuntimeError("MajorityClassBaseline must be fitted before predict_proba.")
        n = len(X)
        pos = np.full(n, self.positive_rate_, dtype="float64")
        return np.column_stack([1.0 - pos, pos])

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        if self.majority_class_ is None:
            raise RuntimeError("MajorityClassBaseline must be fitted before predict.")
        return np.full(len(X), self.majority_class_, dtype="int64")
