"""HTTP prediction service wrapping PredictionService, ModelRegistry, and Express schema adaptation."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from src.baseline import BaselineConfig
from src.config import FEATURE_SCHEMA_VERSION
from src.features import FeatureValidationError
from src.prediction import PredictionService
from src.predictions.contracts import (
    BatchResultItem,
    ExplainPredictionRequest,
    MissedDoseBatchRequest,
    MissedDoseSingleRequest,
    PredictionBatchData,
    PredictionBatchEnvelope,
    PredictionExplainData,
    PredictionExplainEnvelope,
    PredictionFactorItem,
    PredictionOccurrenceItem,
    PredictionResultItem,
    PredictionSingleEnvelope,
)
from src.predictions.validator import express_occurrence_to_ml_record
from src.registry import ModelRegistry, ModelRegistryError
from src.symptoms.constants import SERVICE_VERSION
from src.symptoms.contracts import ResponseMeta


def _utc_iso(dt: datetime) -> str:
    return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


class PredictionApiService:
    """Stateless FastAPI prediction orchestrator using approved artifacts or deterministic baseline."""

    def __init__(
        self,
        registry: ModelRegistry | None = None,
        prediction_service: PredictionService | None = None,
    ) -> None:
        self.registry = registry or ModelRegistry()
        self.prediction_service = prediction_service or PredictionService(
            registry=self.registry,
            negative_elapsed_policy="coerce_nan",
        )

    def model_status(self) -> str:
        try:
            self.registry.load_current()
            return "loaded"
        except ModelRegistryError:
            return "baseline_only"

    def describe_models(self) -> dict[str, Any]:
        desc = self.registry.describe()
        desc["modelStatus"] = self.model_status()
        desc["baselineModelVersion"] = self.prediction_service.baseline.config.version
        return desc

    def _predict_item(
        self,
        item: PredictionOccurrenceItem,
        *,
        as_of: datetime,
        require_future_due: bool = True,
    ) -> PredictionResultItem:
        record = express_occurrence_to_ml_record(
            item,
            as_of=as_of,
            require_future_due=require_future_due,
        )
        raw = self.prediction_service.predict_one(
            record,
            occurrence_id=item.occurrenceId,
            now_utc=as_of,
        )
        miss_prob = raw.get("missProbability")
        if miss_prob is None:
            # Cold-start / insufficient-data numeric fallback in [0, 1] required by Express contract
            miss_prob = BaselineConfig().cold_start_fallback_probability

        factors = [
            PredictionFactorItem(
                code=str(f["code"]),
                description=str(f["description"]),
                direction=f.get("direction"),
            )
            for f in raw.get("factors", [])[:3]
        ]

        # Align expiresAt to occurrence dueAt if earlier than generic TTL
        due_iso = _utc_iso(item.dueAt)
        expires_at = min(str(raw["expiresAt"]), due_iso)

        return PredictionResultItem(
            occurrenceId=str(raw["occurrenceId"]),
            missProbability=float(miss_prob),
            riskBand=raw["riskBand"],
            factors=factors,
            predictionSource=raw["predictionSource"],
            modelVersion=str(raw["modelVersion"]),
            featureSchemaVersion=str(raw["featureSchemaVersion"]),
            generatedAt=str(raw["generatedAt"]),
            expiresAt=expires_at,
        )

    def predict_one(
        self,
        request: MissedDoseSingleRequest,
        request_id: str,
    ) -> PredictionSingleEnvelope:
        occ = request.resolved_occurrence()
        result = self._predict_item(occ, as_of=request.asOf)
        meta = ResponseMeta(
            requestId=request_id,
            serviceVersion=SERVICE_VERSION,
            modelVersion=result.modelVersion,
        )
        return PredictionSingleEnvelope(data=result, meta=meta)

    def predict_batch(
        self,
        request: MissedDoseBatchRequest,
        request_id: str,
    ) -> PredictionBatchEnvelope:
        results: list[BatchResultItem] = []
        failed = 0
        model_ver = self.prediction_service.baseline.config.version

        for item in request.occurrences:
            try:
                pred = self._predict_item(item, as_of=request.asOf)
                model_ver = pred.modelVersion
                results.append(
                    BatchResultItem(
                        occurrenceId=pred.occurrenceId,
                        status="OK",
                        missProbability=pred.missProbability,
                        riskBand=pred.riskBand,
                        factors=pred.factors,
                        predictionSource=pred.predictionSource,
                        modelVersion=pred.modelVersion,
                        featureSchemaVersion=pred.featureSchemaVersion,
                        generatedAt=pred.generatedAt,
                        expiresAt=pred.expiresAt,
                    )
                )
            except (FeatureValidationError, ValueError, TypeError) as exc:
                failed += 1
                results.append(
                    BatchResultItem(
                        occurrenceId=item.occurrenceId,
                        status="ERROR",
                        errorCode="VALIDATION_ERROR",
                        message=str(exc),
                    )
                )

        data = PredictionBatchData(
            results=results,
            total=len(request.occurrences),
            succeeded=len(request.occurrences) - failed,
            failed=failed,
        )
        meta = ResponseMeta(
            requestId=request_id,
            serviceVersion=SERVICE_VERSION,
            modelVersion=model_ver,
        )
        return PredictionBatchEnvelope(data=data, meta=meta)

    def explain_prediction(
        self,
        request: ExplainPredictionRequest,
        request_id: str,
    ) -> PredictionExplainEnvelope:
        item = PredictionOccurrenceItem(
            occurrenceId=request.occurrenceId,
            dueAt=request.dueAt,
            timezone=request.timezone,
            features=request.features,
        )
        computed = self._predict_item(
            item,
            as_of=request.asOf,
            require_future_due=(request.storedPrediction is None),
        )

        # Preserve caller's stored prediction numbers when explaining an existing record
        stored = request.storedPrediction
        if stored is not None:
            prob = stored.get("missProbability", computed.missProbability)
            band = stored.get("riskBand", computed.riskBand)
            raw_factors = stored.get("factors")
            factors = (
                [
                    PredictionFactorItem(
                        code=str(f["code"]),
                        description=str(f["description"]),
                        direction=f.get("direction"),
                    )
                    for f in raw_factors[:3]
                ]
                if isinstance(raw_factors, list) and raw_factors
                else computed.factors
            )
            source = str(stored.get("predictionSource", computed.predictionSource))
            model_ver = str(stored.get("modelVersion", computed.modelVersion))
        else:
            prob = computed.missProbability
            band = computed.riskBand
            factors = computed.factors
            source = computed.predictionSource
            model_ver = computed.modelVersion

        data = PredictionExplainData(
            occurrenceId=request.occurrenceId,
            missProbability=prob,
            riskBand=band,
            factors=factors,
            predictionSource=source,
            modelVersion=model_ver,
            featureSchemaVersion=FEATURE_SCHEMA_VERSION,
        )
        meta = ResponseMeta(
            requestId=request_id,
            serviceVersion=SERVICE_VERSION,
            modelVersion=model_ver,
        )
        return PredictionExplainEnvelope(data=data, meta=meta)
