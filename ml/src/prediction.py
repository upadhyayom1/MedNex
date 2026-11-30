"""Inference service for single and batch missed-dose risk predictions."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
import math
from typing import Any, Mapping, Sequence

import pandas as pd

from src.baseline import BaselineConfig, DeterministicRulesBaseline
from src.calibration import RiskBandMapper
from src.config import FEATURE_SCHEMA_VERSION
from src.explanation import ExplanationService
from src.features import (
    FeatureTransformConfig,
    FeatureValidationError,
    transform_record,
)
from src.registry import LoadedModelArtifact, ModelRegistry, ModelRegistryError

DEFAULT_MAX_BATCH_SIZE: int = 100
DEFAULT_PREDICTION_TTL_HOURS: int = 3


def _utc_iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _is_insufficient_history(
    record: Mapping[str, Any],
    min_history_count: int = 5,
) -> bool:
    history_count = record.get("history_count", record.get("historyCount"))
    if history_count is not None and not pd.isna(history_count):
        if float(history_count) < min_history_count:
            return True
    prev_adh = record.get("previous_adherence")
    rem_resp = record.get("reminder_response_rate")
    if prev_adh is None or pd.isna(prev_adh) or rem_resp is None or pd.isna(rem_resp):
        return True
    return False


class PredictionService:
    """Stateless inference service with schema validation, explanation, and baseline fallback."""

    def __init__(
        self,
        registry: ModelRegistry | None = None,
        *,
        baseline: DeterministicRulesBaseline | None = None,
        explanation_service: ExplanationService | None = None,
        max_batch_size: int = DEFAULT_MAX_BATCH_SIZE,
        prediction_ttl_hours: int = DEFAULT_PREDICTION_TTL_HOURS,
        negative_elapsed_policy: str = "reject",
    ) -> None:
        self.registry = registry
        self.baseline = baseline or DeterministicRulesBaseline(BaselineConfig())
        self.explanation_service = explanation_service or ExplanationService(max_factors=3)
        self.max_batch_size = max_batch_size
        self.prediction_ttl_hours = prediction_ttl_hours
        self.negative_elapsed_policy = negative_elapsed_policy

    def _try_load_model(self) -> LoadedModelArtifact | None:
        if self.registry is None:
            return None
        try:
            return self.registry.load_current()
        except ModelRegistryError:
            return None

    def predict_one(
        self,
        record: Mapping[str, Any],
        *,
        occurrence_id: str | None = None,
        now_utc: datetime | None = None,
    ) -> dict[str, Any]:
        """Validate one occurrence record and return a structured missed-dose prediction."""
        if not isinstance(record, Mapping) or not record:
            raise FeatureValidationError("Prediction payload must be a non-empty mapping.")

        occ_id = str(occurrence_id or record.get("occurrenceId") or "occurrence-0")
        generated_dt = (now_utc or datetime.now(timezone.utc)).astimezone(timezone.utc)
        expires_dt = generated_dt + timedelta(hours=self.prediction_ttl_hours)

        # Validate & transform strictly under missed_dose_features_v1
        X_row = transform_record(
            record,
            config=FeatureTransformConfig(
                negative_elapsed_policy=self.negative_elapsed_policy,  # type: ignore[arg-type]
            ),
        )

        # Cold-start / insufficient history always routes to honest baseline/insufficient response
        if _is_insufficient_history(record, min_history_count=self.baseline.config.min_history_count):
            base_res = self.baseline.predict_one(
                record,
                occurrence_id=occ_id,
                validate_schema=False,
            ).to_dict()
            base_res["generatedAt"] = _utc_iso(generated_dt)
            base_res["expiresAt"] = _utc_iso(expires_dt)
            return base_res

        artifact = self._try_load_model()
        if artifact is None:
            base_res = self.baseline.predict_one(
                record,
                occurrence_id=occ_id,
                validate_schema=False,
            ).to_dict()
            base_res["generatedAt"] = _utc_iso(generated_dt)
            base_res["expiresAt"] = _utc_iso(expires_dt)
            return base_res

        probs = artifact.predictor.predict_proba(X_row)
        miss_prob = float(probs[0, 1])
        if not math.isfinite(miss_prob) or not (0.0 <= miss_prob <= 1.0):
            raise ValueError(f"Model produced invalid probability: {miss_prob}")

        risk_band = RiskBandMapper(artifact.risk_config).map(miss_prob, insufficient_data=False)
        factors = self.explanation_service.top_factors(artifact.predictor, X_row)

        return {
            "occurrenceId": occ_id,
            "missProbability": round(miss_prob, 6),
            "riskBand": risk_band,
            "factors": factors,
            "predictionSource": "MODEL",
            "modelVersion": artifact.model_version,
            "featureSchemaVersion": artifact.feature_schema_version,
            "generatedAt": _utc_iso(generated_dt),
            "expiresAt": _utc_iso(expires_dt),
        }

    def predict_batch(
        self,
        records: Sequence[Mapping[str, Any]],
        *,
        now_utc: datetime | None = None,
    ) -> dict[str, Any]:
        """Predict a bounded batch, preserving order and returning per-item errors on partial failure."""
        if not isinstance(records, Sequence) or len(records) == 0:
            raise FeatureValidationError("Batch occurrences must be a non-empty sequence.")
        if len(records) > self.max_batch_size:
            raise FeatureValidationError(
                f"Batch size {len(records)} exceeds max_batch_size {self.max_batch_size}."
            )

        results: list[dict[str, Any]] = []
        errors: list[dict[str, Any]] = []
        for idx, rec in enumerate(records):
            occ_id = (
                str(rec.get("occurrenceId", f"occurrence-{idx}"))
                if isinstance(rec, Mapping)
                else f"occurrence-{idx}"
            )
            try:
                pred = self.predict_one(rec, occurrence_id=occ_id, now_utc=now_utc)
                results.append({"occurrenceId": occ_id, "status": "OK", "prediction": pred})
            except (FeatureValidationError, ValueError, TypeError) as exc:
                err_item = {
                    "occurrenceId": occ_id,
                    "status": "ERROR",
                    "errorCode": "VALIDATION_ERROR",
                    "message": str(exc),
                }
                results.append(err_item)
                errors.append(err_item)

        return {
            "total": len(records),
            "succeeded": len(records) - len(errors),
            "failed": len(errors),
            "featureSchemaVersion": FEATURE_SCHEMA_VERSION,
            "results": results,
        }

    def explain(
        self,
        record: Mapping[str, Any],
        *,
        occurrence_id: str | None = None,
    ) -> dict[str, Any]:
        """Return explanation factors for an occurrence using approved model or baseline."""
        pred = self.predict_one(record, occurrence_id=occurrence_id)
        return {
            "occurrenceId": pred["occurrenceId"],
            "predictionSource": pred["predictionSource"],
            "modelVersion": pred["modelVersion"],
            "featureSchemaVersion": pred["featureSchemaVersion"],
            "riskBand": pred["riskBand"],
            "missProbability": pred["missProbability"],
            "factors": pred["factors"],
        }
