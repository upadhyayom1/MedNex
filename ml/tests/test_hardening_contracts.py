"""Hardening, rate-limit, monitoring, OpenAPI export, and full shared-contract tests."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from scripts.export_openapi import export_openapi
from src.api.main import create_app
from src.monitoring import (
    IntelligenceMetricsTracker,
    compute_feature_drift_psi,
    evaluate_matured_calibration,
)

_TEST_TOKEN = "test-hardening-token"


def _auth_headers(req_id: str = "req-hard-1") -> dict[str, str]:
    return {"X-Service-Token": _TEST_TOKEN, "X-Request-Id": req_id}


def test_all_shared_contract_fixture_endpoints_succeed() -> None:
    fixture_path = (
        Path(__file__).resolve().parents[2]
        / "packages"
        / "contracts"
        / "v1"
        / "internal-intelligence.examples.json"
    )
    contract = json.loads(fixture_path.read_text(encoding="utf-8"))
    endpoints = contract["endpoints"]

    app = create_app(service_token=_TEST_TOKEN, enable_llm=False)
    client = TestClient(app)

    for key, spec in endpoints.items():
        method = spec["method"]
        path = spec["path"]
        req_id = f"req-fixture-{key}"
        if method == "GET":
            res = client.get(path, headers=_auth_headers(req_id))
        else:
            res = client.post(path, json=spec["requestExample"], headers=_auth_headers(req_id))

        assert res.status_code == 200, f"{key} ({method} {path}) failed: {res.text}"
        body = res.json()
        assert set(body.keys()) == {"data", "meta"}
        assert body["meta"]["requestId"] == req_id


def test_rate_limit_oversized_payload_and_privacy_safe_metrics(tmp_path: Path) -> None:
    # 1. Rate limiting returns 429 RATE_LIMITED with standard error envelope
    app_rl = create_app(
        service_token=_TEST_TOKEN,
        enable_llm=False,
        rate_limit_max_requests=2,
        rate_limit_window_seconds=60,
    )
    client_rl = TestClient(app_rl)
    assert client_rl.get("/internal/v1/health/ready", headers=_auth_headers("r1")).status_code == 200
    assert client_rl.get("/internal/v1/health/ready", headers=_auth_headers("r2")).status_code == 200
    r3 = client_rl.get("/internal/v1/health/ready", headers=_auth_headers("r3"))
    assert r3.status_code == 429
    assert r3.json()["error"]["code"] == "RATE_LIMITED"
    assert r3.json()["requestId"] == "r3"

    # /health/live bypasses rate limiter
    assert client_rl.get("/internal/v1/health/live").status_code == 200

    # 2. Oversized Content-Length rejected cleanly -> 422 VALIDATION_ERROR
    app_m = create_app(service_token=_TEST_TOKEN, enable_llm=False)
    client_m = TestClient(app_m)
    big_res = client_m.post(
        "/internal/v1/capsules/explain",
        content=b"x" * 70_000,
        headers={**_auth_headers("r-big"), "Content-Type": "application/json"},
    )
    assert big_res.status_code == 422
    assert big_res.json()["error"]["code"] == "VALIDATION_ERROR"

    # 3. Privacy-safe metrics endpoint tracks requests and fallbacks without leaking prose
    client_m.post(
        "/internal/v1/capsules/explain",
        json={"capsule": {"name": "PrivateCapsuleSecret99"}},
        headers=_auth_headers("m-1"),
    )
    m_res = client_m.get("/internal/v1/metadata/metrics", headers=_auth_headers("m-2"))
    assert m_res.status_code == 200
    snap = m_res.json()["data"]
    assert snap["requestsTotal"] >= 1
    assert snap["fallbackTotal"] >= 1
    assert "PrivateCapsuleSecret99" not in json.dumps(snap)


def test_monitoring_psi_calibration_openapi_and_env_example(tmp_path: Path) -> None:
    psi_same = compute_feature_drift_psi([0.1, 0.2, 0.3, 0.4, 0.5] * 20, [0.1, 0.2, 0.3, 0.4, 0.5] * 20)
    psi_shift = compute_feature_drift_psi([0.1, 0.15, 0.2, 0.25, 0.3] * 20, [0.7, 0.8, 0.85, 0.9, 0.95] * 20)
    assert psi_same < 0.05
    assert psi_shift > 0.25

    cal = evaluate_matured_calibration([0.1, 0.2, 0.8, 0.9], [0, 0, 1, 1], alert_threshold=0.5)
    assert cal["nMatured"] == 4
    assert cal["alertPrecision"] == 1.0
    assert cal["alertRecall"] == 1.0

    # OpenAPI schema generation works and includes all internal endpoints
    out_schema = export_openapi(tmp_path / "openapi.json")
    schema = json.loads(out_schema.read_text(encoding="utf-8"))
    for path in (
        "/internal/v1/health/live",
        "/internal/v1/health/ready",
        "/internal/v1/metadata/models",
        "/internal/v1/metadata/metrics",
        "/internal/v1/predictions/missed-dose",
        "/internal/v1/predictions/missed-dose/batch",
        "/internal/v1/predictions/explain",
        "/internal/v1/symptoms/assess",
        "/internal/v1/symptoms/reassess",
        "/internal/v1/assistant/respond",
        "/internal/v1/capsules/explain",
        "/internal/v1/insights/weekly",
        "/internal/v1/insights/symptom-risk",
        "/internal/v1/insights/routine-tips",
    ):
        assert path in schema["paths"], f"Missing {path} in OpenAPI schema"

    # ml/.env.example uses Gemini config and contains no Neon/Redis/OpenAI secrets
    env_text = (Path(__file__).resolve().parents[1] / ".env.example").read_text(encoding="utf-8")
    assert "INTELLIGENCE_SERVICE_TOKEN" in env_text
    assert "GEMINI_API_KEY" in env_text
    assert "GEMINI_MODEL" in env_text
    assert "OPENAI_API_KEY" not in env_text
    assert "postgres://" not in env_text.lower()
