"""Unit tests for deterministic cold-start baseline and reference baselines."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from src.baseline import (
    BASELINE_VERSION,
    BaselineConfig,
    DeterministicRulesBaseline,
    MajorityClassBaseline,
    RecentMissRateBaseline,
)
from src.config import FEATURE_SCHEMA_VERSION
from src.features import FeatureValidationError


def _record(**overrides: object) -> dict[str, object]:
    rec: dict[str, object] = {
        "occurrenceId": "occ-1",
        "scheduled_datetime": "2026-01-15 08:30:00",
        "scheduled_time": "08:30:00",
        "time_of_day": "morning",
        "day_of_week": "Thursday",
        "dose_frequency": "Twice daily",
        "previous_adherence": 0.90,
        "missed_doses_last_7d": 0,
        "missed_doses_last_30d": 1,
        "snoozes_last_7d": 1,
        "previous_dose_delay_avg": 10.0,
        "time_since_last_dose": 12.0,
        "reminder_response_rate": 0.95,
        "is_weekend": 0,
        "recent_missed_streak": 0,
        "adherence_trend_7d_vs_30d": 0.02,
    }
    rec.update(overrides)
    return rec


def test_baseline_is_deterministic_and_does_not_learn_from_targets() -> None:
    baseline = DeterministicRulesBaseline()
    assert baseline.is_learned is False

    df = pd.DataFrame([_record(), _record(occurrenceId="occ-2", previous_adherence=0.40, missed_doses_last_7d=5)])
    before = baseline.predict_proba(df)
    baseline.fit(df, np.array([1, 0]))  # No-op fit must not alter predictions
    after = baseline.predict_proba(df)

    np.testing.assert_array_equal(before, after)


def test_insufficient_history_missing_fields_returns_insufficient_data() -> None:
    baseline = DeterministicRulesBaseline()
    cold_start = _record(
        occurrenceId="cold-1",
        previous_adherence=np.nan,
        previous_dose_delay_avg=np.nan,
        time_since_last_dose=np.nan,
        reminder_response_rate=np.nan,
        adherence_trend_7d_vs_30d=np.nan,
    )
    res = baseline.predict_one(cold_start)
    payload = res.to_dict()

    assert payload["occurrenceId"] == "cold-1"
    assert payload["missProbability"] is None
    assert payload["riskBand"] == "INSUFFICIENT_DATA"
    assert payload["predictionSource"] == "BASELINE"
    assert payload["modelVersion"] == BASELINE_VERSION
    assert payload["featureSchemaVersion"] == FEATURE_SCHEMA_VERSION
    assert len(payload["factors"]) == 1
    assert payload["factors"][0]["code"] == "INSUFFICIENT_HISTORY"


def test_insufficient_history_by_explicit_history_count() -> None:
    baseline = DeterministicRulesBaseline(BaselineConfig(min_history_count=5))
    low_count = _record(occurrenceId="low-cnt", history_count=3)
    res = baseline.predict_one(low_count)

    assert res.riskBand == "INSUFFICIENT_DATA"
    assert res.missProbability is None
    assert res.factors[0]["code"] == "INSUFFICIENT_HISTORY"

    enough_count = _record(occurrenceId="ok-cnt", history_count=5)
    res_ok = baseline.predict_one(enough_count)
    assert res_ok.riskBand == "LOW"
    assert res_ok.missProbability is not None
    assert 0.0 <= res_ok.missProbability <= 1.0


def test_high_risk_recent_misses_and_streak_factors_capped_at_three() -> None:
    baseline = DeterministicRulesBaseline()
    high_risk = _record(
        occurrenceId="high-1",
        previous_adherence=0.25,
        missed_doses_last_7d=6,
        missed_doses_last_30d=18,
        recent_missed_streak=4,
        snoozes_last_7d=10,
        previous_dose_delay_avg=95.0,
        reminder_response_rate=0.40,
    )
    res = baseline.predict_one(high_risk)

    assert res.riskBand == "HIGH"
    assert res.missProbability is not None
    assert 0.60 <= res.missProbability <= 1.0
    assert res.predictionSource == "BASELINE"
    assert len(res.factors) <= 3
    codes = {f["code"] for f in res.factors}
    assert "LOW_PRIOR_ADHERENCE" in codes
    assert "SUSTAINED_MISS_STREAK" in codes


def test_time_of_day_adjustment_requires_sufficient_evidence() -> None:
    baseline = DeterministicRulesBaseline(BaselineConfig(min_time_pattern_evidence=5))

    base_rec = _record(previous_adherence=0.70, missed_doses_last_7d=2, missed_doses_last_30d=4)
    insufficient_time = _record(
        previous_adherence=0.70,
        missed_doses_last_7d=2,
        missed_doses_last_30d=4,
        same_hour_observations=4,  # Below threshold 5
        same_hour_miss_rate=0.95,
    )
    sufficient_time = _record(
        previous_adherence=0.70,
        missed_doses_last_7d=2,
        missed_doses_last_30d=4,
        same_hour_observations=5,  # Meets threshold 5
        same_hour_miss_rate=0.95,
    )

    res_base = baseline.predict_one(base_rec)
    res_insuff = baseline.predict_one(insufficient_time)
    res_suff = baseline.predict_one(sufficient_time)

    # Below threshold: must NOT adjust probability or emit TIME_PATTERN_* factor
    assert res_insuff.missProbability == res_base.missProbability
    assert all(not f["code"].startswith("TIME_PATTERN_") for f in res_insuff.factors)

    # At/above threshold: adjusts probability upward and emits TIME_PATTERN_ELEVATED
    assert res_suff.missProbability is not None and res_base.missProbability is not None
    assert res_suff.missProbability > res_base.missProbability
    assert any(f["code"] == "TIME_PATTERN_ELEVATED" for f in res_suff.factors)


def test_batch_prediction_preserves_order_and_proba_bounds() -> None:
    baseline = DeterministicRulesBaseline()
    records = [
        _record(occurrenceId="id-a"),
        _record(occurrenceId="id-b", previous_adherence=np.nan, reminder_response_rate=np.nan),
        _record(
            occurrenceId="id-c",
            previous_adherence=0.20,
            recent_missed_streak=3,
            missed_doses_last_7d=5,
            missed_doses_last_30d=12,
        ),
    ]
    preds = baseline.predict_batch(records)
    assert [p.occurrenceId for p in preds] == ["id-a", "id-b", "id-c"]
    assert preds[0].riskBand == "LOW"
    assert preds[1].riskBand == "INSUFFICIENT_DATA"
    assert preds[2].riskBand == "HIGH"

    probs = baseline.predict_proba(pd.DataFrame(records))
    assert probs.shape == (3, 2)
    assert np.isfinite(probs).all()
    assert ((probs >= 0.0) & (probs <= 1.0)).all()
    assert np.allclose(probs.sum(axis=1), 1.0)


def test_invalid_config_and_invalid_record_rejected() -> None:
    with pytest.raises(ValueError):
        BaselineConfig(low_max_probability=0.70, high_min_probability=0.50)

    baseline = DeterministicRulesBaseline()
    with pytest.raises(FeatureValidationError):
        baseline.predict_one(_record(previous_adherence=1.5))


def test_reference_baselines_behave_correctly() -> None:
    df = pd.DataFrame(
        [
            _record(previous_adherence=0.80),
            _record(previous_adherence=np.nan),
        ]
    )
    recent = RecentMissRateBaseline(fallback_probability=0.50)
    recent_probs = recent.predict_proba(df)
    assert np.allclose(recent_probs[:, 1], [0.20, 0.50])

    maj = MajorityClassBaseline().fit(df, np.array([0, 0, 1, 0]))
    maj_probs = maj.predict_proba(df)
    assert np.allclose(maj_probs[:, 1], [0.25, 0.25])
    assert list(maj.predict(df)) == [0, 0]
