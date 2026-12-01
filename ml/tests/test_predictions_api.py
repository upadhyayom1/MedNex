"""API, as-of validation, registry metadata, and contract fixture tests for prediction routes."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient
import numpy as np
import pandas as pd

from src.api.main import create_app
from src.config import FEATURE_SCHEMA_VERSION
from src.prediction import PredictionService
from src.predictions.service import PredictionApiService
from src.registry import ModelRegistry
from tests.test_predictions import _export_synthetic_artifact

_TEST_TOKEN = "test-pred-token-123"


def _auth_headers(req_id: str = "req-pred-001") -> dict[str, str]:
    return {"X-Service-Token": _TEST_TOKEN, "X-Request-Id": req_id}


def _valid_occurrence(occ_id: str = "22222222-2222-4222-8222-222222222222", **feat_overrides: Any) -> dict[str, Any]:
    features: dict[str, Any] = {
        "historyCount": 28,
        "takenLast7": 5,
        "eligibleLast7": 7,
        "takenLast30": 23,
        "eligibleLast30": 28,
        "consecutiveMisses": 1,
        "sameHourMissRate": 0.25,
        "sameWeekdayMissRate": 0.2,
        "recentSnoozes": 2,
        "minutesUntilDue": 210,
        "scheduleRecentlyChanged": False,
    }
    features.update(feat_overrides)
    return {
        "occurrenceId": occ_id,
        "dueAt": "2026-11-30T12:30:00.000Z",
        "timezone": "Asia/Kolkata",
        "features": features,
    }


def test_ready_and_metadata_report_baseline_when_unapproved_and_loaded_when_approved(
    tmp_path: Path,
) -> None:
    # Unapproved / empty registry -> baseline_only
    empty_reg = ModelRegistry(tmp_path / "empty_artifacts")
    app_base = create_app(
        prediction_api_service=PredictionApiService(registry=empty_reg),
        service_token=_TEST_TOKEN,
        enable_llm=False,
    )
    client_base = TestClient(app_base)

    ready_base = client_base.get("/internal/v1/health/ready", headers=_auth_headers("r-ready-1"))
    assert ready_base.status_code == 200
    assert ready_base.json()["data"]["modelStatus"] == "baseline_only"

    # Missing auth on /metadata/models -> 401
    assert client_base.get("/internal/v1/metadata/models").status_code == 401

    meta_base = client_base.get("/internal/v1/metadata/models", headers=_auth_headers("r-meta-1"))
    assert meta_base.status_code == 200
    m_data = meta_base.json()["data"]
    assert m_data["modelStatus"] == "baseline_only"
    assert m_data["feature_schema_version"] == FEATURE_SCHEMA_VERSION
    assert m_data["baseline_fallback_available"] is True

    # Approved artifact -> loaded + MODEL inference
    art_dir = tmp_path / "artifacts"
    _export_synthetic_artifact(art_dir, "missed-dose-test-v1", approval_status="APPROVED")
    reg_loaded = ModelRegistry(art_dir)
    reg_loaded.approve_version("missed-dose-test-v1", set_active=True)

    app_loaded = create_app(
        prediction_api_service=PredictionApiService(
            registry=reg_loaded,
            prediction_service=PredictionService(
                registry=reg_loaded, negative_elapsed_policy="coerce_nan"
            ),
        ),
        service_token=_TEST_TOKEN,
        enable_llm=False,
    )
    client_loaded = TestClient(app_loaded)
    ready_loaded = client_loaded.get("/internal/v1/health/ready", headers=_auth_headers("r-ready-2"))
    assert ready_loaded.status_code == 200
    assert ready_loaded.json()["data"]["modelStatus"] == "loaded"

    pred = client_loaded.post(
        "/internal/v1/predictions/missed-dose",
        json={"asOf": "2026-11-30T09:00:00Z", "occurrence": _valid_occurrence()},
        headers=_auth_headers("r-one-loaded"),
    )
    assert pred.status_code == 200
    p_data = pred.json()["data"]
    assert p_data["predictionSource"] == "MODEL"
    assert p_data["modelVersion"] == "missed-dose-test-v1"
    assert 0.0 <= p_data["missProbability"] <= 1.0
    assert len(p_data["factors"]) <= 3


def test_predictions_batch_matches_shared_contract_fixture_and_cold_start() -> None:
    fixture_path = (
        Path(__file__).resolve().parents[2]
        / "packages"
        / "contracts"
        / "v1"
        / "internal-intelligence.examples.json"
    )
    contract = json.loads(fixture_path.read_text(encoding="utf-8"))
    req_fixture = contract["endpoints"]["predictionsBatch"]["requestExample"]

    app = create_app(service_token=_TEST_TOKEN, enable_llm=False)
    client = TestClient(app)

    res = client.post(
        "/internal/v1/predictions/missed-dose/batch",
        json=req_fixture,
        headers=_auth_headers("req-batch-fixture"),
    )
    assert res.status_code == 200
    assert res.headers["X-Request-Id"] == "req-batch-fixture"
    body = res.json()
    assert body["meta"]["requestId"] == "req-batch-fixture"
    assert len(body["data"]["results"]) == 1

    item = body["data"]["results"][0]
    assert item["occurrenceId"] == "22222222-2222-4222-8222-222222222222"
    assert 0.0 <= item["missProbability"] <= 1.0
    assert item["riskBand"] in ("LOW", "MODERATE", "HIGH", "INSUFFICIENT_DATA")
    assert item["featureSchemaVersion"] == FEATURE_SCHEMA_VERSION
    assert item["predictionSource"] in ("MODEL", "BASELINE")

    # Cold-start occurrence -> INSUFFICIENT_DATA with valid float probability in [0, 1]
    cold = client.post(
        "/internal/v1/predictions/missed-dose",
        json={
            "asOf": "2026-11-30T09:00:00Z",
            "occurrence": _valid_occurrence(historyCount=2, takenLast7=2, eligibleLast7=2, takenLast30=2, eligibleLast30=2),
        },
        headers=_auth_headers("req-cold"),
    )
    assert cold.status_code == 200
    assert cold.json()["data"]["riskBand"] == "INSUFFICIENT_DATA"
    assert cold.json()["data"]["predictionSource"] == "BASELINE"
    assert 0.0 <= cold.json()["data"]["missProbability"] <= 1.0


def test_as_of_leakage_rejected_partial_batch_errors_and_explain_preserves_stored() -> None:
    app = create_app(service_token=_TEST_TOKEN, enable_llm=False)
    client = TestClient(app)

    # Single endpoint rejects post-asOf feature timestamp -> 422 VALIDATION_ERROR
    r_leak = client.post(
        "/internal/v1/predictions/missed-dose",
        json={
            "asOf": "2026-11-30T09:00:00Z",
            **_valid_occurrence(latestFeatureEventAt="2026-11-30T10:00:00Z"),
        },
        headers=_auth_headers("req-leak-1"),
    )
    assert r_leak.status_code == 422
    assert r_leak.json()["error"]["code"] == "VALIDATION_ERROR"

    # Batch preserves order & returns partial error without hiding valid items
    bad_occ = _valid_occurrence("33333333-3333-4333-8333-333333333333", minutesUntilDue=-30)
    bad_occ["dueAt"] = "2026-11-30T08:30:00Z"
    r_batch = client.post(
        "/internal/v1/predictions/missed-dose/batch",
        json={
            "asOf": "2026-11-30T09:00:00Z",
            "occurrences": [_valid_occurrence("occ-good-1"), bad_occ],
        },
        headers=_auth_headers("req-partial-1"),
    )
    assert r_batch.status_code == 200
    b_data = r_batch.json()["data"]
    assert b_data["total"] == 2
    assert b_data["succeeded"] == 1
    assert b_data["failed"] == 1
    assert b_data["results"][0]["occurrenceId"] == "occ-good-1"
    assert b_data["results"][0]["status"] == "OK"
    assert b_data["results"][1]["occurrenceId"] == "33333333-3333-4333-8333-333333333333"
    assert b_data["results"][1]["status"] == "ERROR"
    assert b_data["results"][1]["errorCode"] == "VALIDATION_ERROR"

    # /predictions/explain preserves storedPrediction values when provided
    r_exp = client.post(
        "/internal/v1/predictions/explain",
        json={
            "asOf": "2026-11-30T09:00:00Z",
            **_valid_occurrence("occ-exp-1"),
            "storedPrediction": {
                "missProbability": 0.61,
                "riskBand": "HIGH",
                "predictionSource": "BASELINE",
                "modelVersion": "missed-dose-baseline-v1",
            },
        },
        headers=_auth_headers("req-exp-1"),
    )
    assert r_exp.status_code == 200
    exp_data = r_exp.json()["data"]
    assert exp_data["missProbability"] == 0.61
    assert exp_data["riskBand"] == "HIGH"
    assert len(exp_data["factors"]) >= 1
