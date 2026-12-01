"""Contracts, safety, LLM fallback, and API tests for POST /internal/v1/capsules/explain."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient
import httpx

from src.api.main import create_app
from src.capsules.constants import CAPSULE_FALLBACK_VERSION, CAPSULE_PROMPT_VERSION
from src.capsules.contracts import CapsuleExplainRequest
from src.capsules.service import CapsuleExplanationService
from src.symptoms.openai_client import OpenAIClient

_TEST_TOKEN = "test-capsule-token-001"


def _auth_headers(req_id: str = "req-cap-001") -> dict[str, str]:
    return {"X-Service-Token": _TEST_TOKEN, "X-Request-Id": req_id}


def _make_mock_client(responder) -> OpenAIClient:
    return OpenAIClient(api_key="test-key", transport_fn=responder, max_retries=0)


def test_capsule_explain_matches_shared_contract_fixture() -> None:
    fixture_path = (
        Path(__file__).resolve().parents[2]
        / "packages"
        / "contracts"
        / "v1"
        / "internal-intelligence.examples.json"
    )
    contract = json.loads(fixture_path.read_text(encoding="utf-8"))
    req_fixture = contract["endpoints"]["capsulesExplain"]["requestExample"]

    app = create_app(service_token=_TEST_TOKEN, enable_llm=False)
    client = TestClient(app)
    res = client.post(
        "/internal/v1/capsules/explain",
        json=req_fixture,
        headers=_auth_headers("req-cap-fixture"),
    )
    assert res.status_code == 200
    assert res.headers["X-Request-Id"] == "req-cap-fixture"

    body = res.json()
    assert set(body.keys()) == {"data", "meta"}
    assert body["meta"]["requestId"] == "req-cap-fixture"
    assert body["meta"]["promptVersion"] == CAPSULE_PROMPT_VERSION

    data = body["data"]
    assert "Vitamin D3" in data["plainLanguageExplanation"]
    assert "as entered in your record" in data["plainLanguageExplanation"].lower()
    assert isinstance(data["routineTips"], list) and len(data["routineTips"]) >= 1
    assert isinstance(data["knownFacts"], list) and any("1000 IU" in f for f in data["knownFacts"])
    assert "not independently verified" in data["unknownFactsWarning"].lower()
    assert data["fallback"] is True
    assert data["model"] == CAPSULE_FALLBACK_VERSION


def test_capsule_auth_validation_and_distinguishes_entered_purpose_from_verified_facts() -> None:
    app = create_app(service_token=_TEST_TOKEN, enable_llm=False)
    client = TestClient(app, raise_server_exceptions=False)

    # Auth required
    r_missing = client.post(
        "/internal/v1/capsules/explain",
        json={"capsule": {"name": "Vitamin D3"}},
    )
    assert r_missing.status_code == 401

    # Blank capsule name / extra forbidden field -> 422
    r_bad = client.post(
        "/internal/v1/capsules/explain",
        json={"capsule": {"name": "   ", "unexpectedField": "nope"}},
        headers=_auth_headers(),
    )
    assert r_bad.status_code == 422
    assert r_bad.json()["error"]["code"] == "VALIDATION_ERROR"

    # User-entered purpose stays explicitly labeled as unverified when verifiedFacts is empty
    r_purpose = client.post(
        "/internal/v1/capsules/explain",
        json={
            "capsule": {
                "name": "Vitamin D3",
                "scheduleSummary": "Once daily",
                "timing": "After breakfast",
                "purpose": "Bone health",
            }
        },
        headers=_auth_headers("req-cap-purpose"),
    )
    assert r_purpose.status_code == 200
    d = r_purpose.json()["data"]
    assert d["verifiedFacts"] == []
    assert any("not independently verified" in f.lower() for f in d["userEnteredFields"])
    assert "not independently verified" in d["plainLanguageExplanation"].lower()
    assert len(d["unknownFacts"]) >= 3


def test_capsule_openai_success_pii_minimization_and_unsafe_output_fallback(caplog) -> None:
    seen_payloads: list[dict[str, Any]] = []

    def good_transport(body: dict[str, Any]) -> dict[str, Any]:
        payload = json.loads(body["messages"][1]["content"])
        seen_payloads.append(payload)
        return {
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            {
                                "plainLanguageExplanation": (
                                    "As entered in your record, Vitamin D3 1000 IU is taken once daily "
                                    "after breakfast. Your stated purpose (Bone health) is user-entered "
                                    "and not independently verified."
                                ),
                                "routineTips": ["Set a reminder shortly after breakfast."],
                                "cautions": ["Confirm interactions with your pharmacist."],
                                "unknownFactsWarning": (
                                    "Active formulation details and interactions are not verified here."
                                ),
                            }
                        )
                    }
                }
            ]
        }

    caplog.set_level(logging.INFO, logger="mednex.intelligence")
    svc = CapsuleExplanationService(openai_client=_make_mock_client(good_transport), enable_llm=True)
    app = create_app(capsule_service=svc, service_token=_TEST_TOKEN, enable_llm=True)
    client = TestClient(app)

    res = client.post(
        "/internal/v1/capsules/explain",
        json={
            "capsule": {
                "id": "capsule-secret-id-999",
                "name": "SecretMedNameXYZ",
                "strength": "1000",
                "unit": "IU",
                "dosageInstructions": "Take 1 capsule daily after breakfast",
                "route": "ORAL",
                "purpose": "Bone health",
            }
        },
        headers=_auth_headers("req-cap-llm"),
    )
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["fallback"] is False
    assert data["promptVersion"] == CAPSULE_PROMPT_VERSION
    assert len(seen_payloads) == 1
    # Capsule database ID is stripped before OpenAI call
    assert "capsule-secret-id-999" not in json.dumps(seen_payloads[0])
    # Logs must never contain medicine names or dosage prose
    log_text = "\n".join(r.message for r in caplog.records)
    assert "SecretMedNameXYZ" not in log_text
    assert "after breakfast" not in log_text

    # Unsafe LLM advice (catch-up doubling or invented active ingredient) -> rejected -> fallback
    def unsafe_transport(_body: dict[str, Any]) -> dict[str, Any]:
        return {
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            {
                                "plainLanguageExplanation": (
                                    "As entered in your record, double up on your next dose if missed; "
                                    "there are zero interactions."
                                ),
                                "routineTips": ["Double your dose if you miss one."],
                            }
                        )
                    }
                }
            ]
        }

    app_unsafe = create_app(
        capsule_service=CapsuleExplanationService(
            openai_client=_make_mock_client(unsafe_transport), enable_llm=True
        ),
        service_token=_TEST_TOKEN,
    )
    r_unsafe = TestClient(app_unsafe).post(
        "/internal/v1/capsules/explain",
        json={"capsule": {"name": "Vitamin D3"}},
        headers=_auth_headers("req-cap-unsafe"),
    )
    assert r_unsafe.status_code == 200
    assert r_unsafe.json()["data"]["fallback"] is True
    assert "double" not in r_unsafe.json()["data"]["plainLanguageExplanation"].lower()

    # OpenAI timeout -> fallback
    def timeout_transport(_body: dict[str, Any]) -> dict[str, Any]:
        raise httpx.ReadTimeout("timeout")

    app_to = create_app(
        capsule_service=CapsuleExplanationService(
            openai_client=_make_mock_client(timeout_transport), enable_llm=True
        ),
        service_token=_TEST_TOKEN,
    )
    r_to = TestClient(app_to).post(
        "/internal/v1/capsules/explain",
        json={"capsule": {"name": "Vitamin D3"}},
        headers=_auth_headers("req-cap-to"),
    )
    assert r_to.status_code == 200
    assert r_to.json()["data"]["fallback"] is True
