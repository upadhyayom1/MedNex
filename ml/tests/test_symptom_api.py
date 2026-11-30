"""Phase 7 API integration tests for /internal/v1/symptoms/assess and reassess."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient
import httpx

from src.api.main import create_app
from src.symptoms.constants import DEFAULT_RULESET_VERSION
from src.symptoms.exceptions import AssessmentUnavailableError
from src.symptoms.openai_client import OpenAIClient
from src.symptoms.triage import TriageService

_TEST_TOKEN = "test-service-token-abc123"


def _valid_body(**overrides: object) -> dict[str, object]:
    body: dict[str, object] = {
        "requestId": "33333333-3333-4333-8333-333333333333",
        "assessmentId": "44444444-4444-4444-8444-444444444444",
        "ageBand": "18_34",
        "entries": [
            {
                "id": "55555555-5555-4555-8555-555555555555",
                "symptomName": "Headache",
                "symptomCode": "R51",
                "severity": 5,
                "startedAt": "2026-11-30T08:00:00.000Z",
                "endedAt": None,
                "measuredValues": {"temperatureC": 37.2},
            }
        ],
    }
    body.update(overrides)
    return body


def _auth_headers(req_id: str = "req-header-001") -> dict[str, str]:
    return {
        "X-Service-Token": _TEST_TOKEN,
        "X-Request-Id": req_id,
    }


def test_authentication_enforced_and_health_endpoints() -> None:
    app = create_app(service_token=_TEST_TOKEN)
    client = TestClient(app, raise_server_exceptions=False)

    # Liveness works without auth
    live_res = client.get("/internal/v1/health/live")
    assert live_res.status_code == 200
    assert live_res.json()["data"]["status"] == "alive"

    # Missing token -> 401
    r_missing = client.post("/internal/v1/symptoms/assess", json=_valid_body())
    assert r_missing.status_code == 401
    assert r_missing.json()["error"]["code"] == "UNAUTHORIZED"

    # Wrong token -> 403
    r_wrong = client.post(
        "/internal/v1/symptoms/assess",
        json=_valid_body(),
        headers={"X-Service-Token": "wrong-token", "X-Request-Id": "req-auth-1"},
    )
    assert r_wrong.status_code == 403
    assert r_wrong.json()["error"]["code"] == "FORBIDDEN"
    assert r_wrong.headers["X-Request-Id"] == "req-auth-1"

    # Readiness with valid token -> 200
    ready_res = client.get("/internal/v1/health/ready", headers=_auth_headers("req-ready-1"))
    assert ready_res.status_code == 200
    assert ready_res.json()["data"]["status"] == "ready"
    assert ready_res.json()["meta"]["requestId"] == "req-ready-1"


def test_assess_endpoint_with_shared_contract_fixture_and_request_id() -> None:
    fixture_path = (
        Path(__file__).resolve().parents[2]
        / "packages"
        / "contracts"
        / "v1"
        / "internal-intelligence.examples.json"
    )
    contract = json.loads(fixture_path.read_text(encoding="utf-8"))
    req_fixture = contract["endpoints"]["symptomsAssess"]["requestExample"]

    app = create_app(service_token=_TEST_TOKEN)
    client = TestClient(app)
    res = client.post(
        "/internal/v1/symptoms/assess",
        json=req_fixture,
        headers=_auth_headers("req-prop-999"),
    )
    assert res.status_code == 200
    assert res.headers["X-Request-Id"] == "req-prop-999"

    payload = res.json()
    assert set(payload.keys()) == {"data", "meta"}
    assert payload["meta"]["requestId"] == "req-prop-999"
    assert payload["meta"]["rulesetVersion"] == DEFAULT_RULESET_VERSION
    assert payload["data"]["urgency"] == "SELF_CARE"
    assert payload["data"]["ruleHits"] == []
    assert "not a medical diagnosis" in payload["data"]["disclaimer"].lower()


def test_reassess_endpoint_stateless_updated_assessment() -> None:
    app = create_app(service_token=_TEST_TOKEN)
    client = TestClient(app)

    # Missing priorAssessmentId -> 422
    bad = client.post(
        "/internal/v1/symptoms/reassess",
        json=_valid_body(),
        headers=_auth_headers("req-re-1"),
    )
    assert bad.status_code == 422
    assert bad.json()["error"]["code"] == "VALIDATION_ERROR"

    # Valid reassessment with escalated symptom
    ok_body = _valid_body(
        assessmentId="assess-updated-2",
        priorAssessmentId="44444444-4444-4444-8444-444444444444",
        entries=[
            {
                "id": "entry-2",
                "symptomName": "Chest pain",
                "severity": 7,
                "startedAt": "2026-11-30T09:00:00Z",
            }
        ],
    )
    ok = client.post(
        "/internal/v1/symptoms/reassess",
        json=ok_body,
        headers=_auth_headers("req-re-2"),
    )
    assert ok.status_code == 200
    data = ok.json()["data"]
    assert data["assessmentId"] == "assess-updated-2"
    assert data["priorAssessmentId"] == "44444444-4444-4444-8444-444444444444"
    assert data["urgency"] == "EMERGENCY"
    assert "RF_CHEST_PAIN" in data["ruleHits"]


def test_api_handles_invalid_payload_unsupported_symptom_emergency_and_llm_outage() -> None:
    def failing_llm(_body):
        raise httpx.ReadTimeout("timeout")

    triage = TriageService(
        openai_client=OpenAIClient(api_key="k", transport_fn=failing_llm),
        enable_llm=True,
    )
    app = create_app(triage_service=triage, service_token=_TEST_TOKEN)
    client = TestClient(app)

    # Invalid severity -> 422 ErrorEnvelope
    invalid = client.post(
        "/internal/v1/symptoms/assess",
        json=_valid_body(
            entries=[{"id": "e1", "symptomName": "Headache", "severity": 99}]
        ),
        headers=_auth_headers("req-err-1"),
    )
    assert invalid.status_code == 422
    assert invalid.json()["error"]["code"] == "VALIDATION_ERROR"
    assert invalid.json()["requestId"] == "req-err-1"

    # Unsupported symptom -> UNCERTAIN
    unk = client.post(
        "/internal/v1/symptoms/assess",
        json=_valid_body(
            entries=[
                {
                    "id": "e2",
                    "symptomName": "Unknown condition Z",
                    "severity": 4,
                    "durationMinutes": 30,
                }
            ]
        ),
        headers=_auth_headers("req-unk-1"),
    )
    assert unk.status_code == 200
    assert unk.json()["data"]["urgency"] == "UNCERTAIN"

    # LLM outage on ROUTINE -> 200 deterministic fallback
    outage = client.post(
        "/internal/v1/symptoms/assess",
        json=_valid_body(),
        headers=_auth_headers("req-llm-1"),
    )
    assert outage.status_code == 200
    assert outage.json()["data"]["urgency"] == "ROUTINE"
    assert outage.json()["data"]["usedLlmFallback"] is True


def test_api_handles_service_unavailable_and_unexpected_errors_safely() -> None:
    class FailingTriage(TriageService):
        def assess(self, request, *, now_utc=None):
            raise AssessmentUnavailableError("Ruleset checksum verification failed")

    app_unavail = create_app(triage_service=FailingTriage(), service_token=_TEST_TOKEN)
    c1 = TestClient(app_unavail, raise_server_exceptions=False)
    r1 = c1.post("/internal/v1/symptoms/assess", json=_valid_body(), headers=_auth_headers("req-503"))
    assert r1.status_code == 503
    assert r1.json()["error"]["code"] == "MODEL_UNAVAILABLE"
    assert r1.json()["requestId"] == "req-503"

    class CrashingTriage(TriageService):
        def assess(self, request, *, now_utc=None):
            raise RuntimeError("secret-internal-detail-should-not-leak")

    app_crash = create_app(triage_service=CrashingTriage(), service_token=_TEST_TOKEN)
    c2 = TestClient(app_crash, raise_server_exceptions=False)
    r2 = c2.post("/internal/v1/symptoms/assess", json=_valid_body(), headers=_auth_headers("req-500"))
    assert r2.status_code == 500
    assert r2.json()["error"]["code"] == "INTERNAL_ERROR"
    assert "secret-internal-detail" not in r2.text
