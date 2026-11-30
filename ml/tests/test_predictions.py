"""Tests for explanations, artifact export/registry, rollback, and prediction inference."""

from __future__ import annotations

import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pytest

from src.calibration import CalibratedPredictor, ProbabilityCalibrator, RiskBandConfig
from src.config import FEATURE_SCHEMA_VERSION
from src.explanation import ExplanationService
from src.features import FeatureValidationError
from src.model import build_logistic_regression_pipeline, extract_model_features
from src.prediction import PredictionService
from src.registry import (
    ARTIFACT_MANIFEST_FILENAME,
    ARTIFACT_MODEL_FILENAME,
    ArtifactIntegrityError,
    ModelRegistry,
    ModelUnavailableError,
    compute_sha256,
)


def _sample_record(**overrides: object) -> dict[str, object]:
    rec: dict[str, object] = {
        "occurrenceId": "occ-100",
        "scheduled_datetime": "2026-02-15 08:30:00",
        "scheduled_time": "08:30:00",
        "time_of_day": "morning",
        "day_of_week": "Sunday",
        "dose_frequency": "Twice daily",
        "previous_adherence": 0.72,
        "missed_doses_last_7d": 2,
        "missed_doses_last_30d": 6,
        "snoozes_last_7d": 3,
        "previous_dose_delay_avg": 22.0,
        "time_since_last_dose": 12.0,
        "reminder_response_rate": 0.82,
        "is_weekend": 1,
        "recent_missed_streak": 1,
        "adherence_trend_7d_vs_30d": -0.04,
    }
    rec.update(overrides)
    return rec


def _export_synthetic_artifact(
    artifacts_dir: Path,
    version: str,
    *,
    high_threshold: float = 0.55,
    approval_status: str = "PENDING_REVIEW",
) -> tuple[Path, CalibratedPredictor]:
    rng = np.random.default_rng(42)
    rows = []
    for i in range(120):
        adh = float(rng.uniform(0.1, 0.95))
        rows.append(
            _sample_record(
                occurrenceId=f"train-{i}",
                previous_adherence=adh,
                missed_doses_last_7d=int(round((1.0 - adh) * 5)),
                missed_doses_last_30d=int(round((1.0 - adh) * 15)),
                recent_missed_streak=int(1 if adh < 0.35 else 0),
                reminder_response_rate=float(np.clip(adh + 0.05, 0.0, 1.0)),
                target_missed_next_dose=int(rng.random() < (1.0 - adh)),
            )
        )
    df = pd.DataFrame(rows)
    X = extract_model_features(df)
    y = df["target_missed_next_dose"].to_numpy()
    pipe = build_logistic_regression_pipeline(C=1.0, random_state=42).fit(X, y)
    raw_probs = pipe.predict_proba(X)[:, 1]
    cal = ProbabilityCalibrator(method="sigmoid").fit(raw_probs, y)
    predictor = CalibratedPredictor(base_pipeline=pipe, calibrator=cal)
    risk_cfg = RiskBandConfig(moderate_min_probability=0.35, high_min_probability=high_threshold)

    version_dir = artifacts_dir / version
    version_dir.mkdir(parents=True, exist_ok=True)
    model_path = version_dir / ARTIFACT_MODEL_FILENAME
    joblib.dump(
        {
            "model_version": version,
            "feature_schema_version": FEATURE_SCHEMA_VERSION,
            "predictor": predictor,
            "risk_config": risk_cfg,
        },
        model_path,
    )
    manifest = {
        "model_version": version,
        "feature_schema_version": FEATURE_SCHEMA_VERSION,
        "artifact_file": ARTIFACT_MODEL_FILENAME,
        "checksum_sha256": compute_sha256(model_path),
        "approval_status": approval_status,
        "risk_thresholds": risk_cfg.to_dict(),
    }
    (version_dir / ARTIFACT_MANIFEST_FILENAME).write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return version_dir, predictor


def test_explanation_service_returns_top_three_non_causal_factors(tmp_path: Path) -> None:
    _, predictor = _export_synthetic_artifact(tmp_path, "v1")
    rec = _sample_record(
        user_id="SECRET_USER_999",
        medication_id="MED_PRIVATE",
        previous_adherence=0.15,
        missed_doses_last_7d=6,
        missed_doses_last_30d=18,
        recent_missed_streak=4,
    )
    X_row = extract_model_features(pd.DataFrame([rec]))
    factors = ExplanationService(max_factors=3).top_factors(predictor, X_row)

    assert 1 <= len(factors) <= 3
    for f in factors:
        assert set(f.keys()) == {"code", "description", "direction"}
        assert f["direction"] in ("INCREASES_RISK", "DECREASES_RISK")
        assert "caused" not in f["description"].lower()
        assert "SECRET_USER_999" not in f["description"]
        assert "MED_PRIVATE" not in f["description"]


def test_registry_enforces_approval_checksum_schema_and_rollback(tmp_path: Path) -> None:
    _export_synthetic_artifact(tmp_path, "v1.0.0", high_threshold=0.55)
    _export_synthetic_artifact(tmp_path, "v1.1.0", high_threshold=0.60)
    registry = ModelRegistry(artifacts_dir=tmp_path)

    # Unapproved artifacts cannot be loaded
    with pytest.raises(ModelUnavailableError):
        registry.load_version("v1.0.0")
    with pytest.raises(ModelUnavailableError):
        registry.load_current()

    # Explicit approval activates version
    registry.approve_version("v1.0.0", set_active=True)
    registry.approve_version("v1.1.0", set_active=True)
    current = registry.load_current()
    assert current.model_version == "v1.1.0"
    assert current.risk_config.high_min_probability == 0.60

    # Rollback to earlier approved version
    rolled = registry.rollback("v1.0.0")
    assert rolled.model_version == "v1.0.0"
    assert registry.load_current().model_version == "v1.0.0"

    # Checksum tampering detected
    model_path = tmp_path / "v1.0.0" / ARTIFACT_MODEL_FILENAME
    with model_path.open("ab") as f:
        f.write(b"corrupted")
    with pytest.raises(ArtifactIntegrityError, match="Checksum mismatch"):
        registry.load_version("v1.0.0")

    # Feature schema mismatch detected
    m_path = tmp_path / "v1.1.0" / ARTIFACT_MANIFEST_FILENAME
    m_data = json.loads(m_path.read_text(encoding="utf-8"))
    m_data["feature_schema_version"] = "missed_dose_features_v999"
    m_path.write_text(json.dumps(m_data), encoding="utf-8")
    with pytest.raises(ArtifactIntegrityError, match="Incompatible feature schema"):
        registry.load_version("v1.1.0")


def test_prediction_service_model_round_trip_and_fallback(tmp_path: Path) -> None:
    # 1. No approved model yet -> falls back to deterministic baseline
    registry = ModelRegistry(artifacts_dir=tmp_path)
    service = PredictionService(registry=registry)
    rec = _sample_record(occurrenceId="occ-roundtrip")

    fallback_res = service.predict_one(rec)
    assert fallback_res["predictionSource"] == "BASELINE"
    assert fallback_res["occurrenceId"] == "occ-roundtrip"
    assert fallback_res["featureSchemaVersion"] == FEATURE_SCHEMA_VERSION

    # 2. Export + approve model -> MODEL predictions match in-memory predictor
    _, predictor = _export_synthetic_artifact(tmp_path, "v1.0.0")
    registry.approve_version("v1.0.0", set_active=True)

    model_res = service.predict_one(rec)
    assert model_res["predictionSource"] == "MODEL"
    assert model_res["modelVersion"] == "v1.0.0"
    assert model_res["featureSchemaVersion"] == FEATURE_SCHEMA_VERSION
    assert 0.0 <= model_res["missProbability"] <= 1.0
    assert model_res["riskBand"] in ("LOW", "MODERATE", "HIGH")
    assert 1 <= len(model_res["factors"]) <= 3

    expected_prob = float(predictor.predict_proba(extract_model_features(pd.DataFrame([rec])))[0, 1])
    assert model_res["missProbability"] == pytest.approx(round(expected_prob, 6))

    # 3. Cold-start row routes to INSUFFICIENT_DATA even with approved model
    cold_start = _sample_record(
        occurrenceId="occ-cold",
        previous_adherence=np.nan,
        reminder_response_rate=np.nan,
    )
    cold_res = service.predict_one(cold_start)
    assert cold_res["predictionSource"] == "BASELINE"
    assert cold_res["riskBand"] == "INSUFFICIENT_DATA"
    assert cold_res["missProbability"] is None


def test_prediction_service_batch_partial_errors_and_validation(tmp_path: Path) -> None:
    _export_synthetic_artifact(tmp_path, "v1.0.0")
    registry = ModelRegistry(artifacts_dir=tmp_path)
    registry.approve_version("v1.0.0", set_active=True)
    service = PredictionService(registry=registry, max_batch_size=5)

    batch = [
        _sample_record(occurrenceId="ok-1"),
        _sample_record(occurrenceId="bad-1", previous_adherence=1.8),
        _sample_record(occurrenceId="ok-2", previous_adherence=np.nan, reminder_response_rate=np.nan),
    ]
    out = service.predict_batch(batch)
    assert out["total"] == 3
    assert out["succeeded"] == 2
    assert out["failed"] == 1
    assert [r["occurrenceId"] for r in out["results"]] == ["ok-1", "bad-1", "ok-2"]
    assert out["results"][0]["status"] == "OK"
    assert out["results"][1]["status"] == "ERROR"
    assert out["results"][1]["errorCode"] == "VALIDATION_ERROR"
    assert out["results"][2]["status"] == "OK"
    assert out["results"][2]["prediction"]["riskBand"] == "INSUFFICIENT_DATA"

    with pytest.raises(FeatureValidationError, match="exceeds max_batch_size"):
        service.predict_batch([_sample_record()] * 6)

    with pytest.raises(FeatureValidationError):
        service.predict_one(_sample_record(dose_frequency="Invalid"))
