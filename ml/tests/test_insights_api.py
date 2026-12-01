"""Comprehensive API and safety tests for Weekly Health Insights, Symptom Risk, and Routine Tips."""

from __future__ import annotations

import json
from typing import Any

from fastapi.testclient import TestClient
import httpx

from src.api.main import create_app
from src.insights.prompts import (
    ROUTINE_TIPS_PROMPT_VERSION,
    SYMPTOM_RISK_PROMPT_VERSION,
    WEEKLY_PROMPT_VERSION,
)
from src.insights.service import InsightService
from src.symptoms.openai_client import OpenAIClient

_TEST_TOKEN = "test-insights-token-xyz"


def _auth_headers(req_id: str = "req-insights-001") -> dict[str, str]:
    return {
        "X-Service-Token": _TEST_TOKEN,
        "X-Request-Id": req_id,
    }


def _weekly_body(**overrides: Any) -> dict[str, Any]:
    body: dict[str, Any] = {
        "rangerId": "ranger-anon-001",
        "weekStart": "2026-11-23T00:00:00Z",
        "weekEnd": "2026-11-29T23:59:59Z",
        "timezone": "America/New_York",
        "eligibleDoses": 14,
        "takenDoses": 12,
        "missedDoses": 1,
        "skippedDoses": 1,
        "upcomingAppointmentCount": 1,
        "dailyAdherence": [{"date": "2026-11-23", "adherence": 100}],
        "symptomTrends": [{"name": "Mild headache", "frequency": 1, "severity": 3}],
        "topReminderPatterns": [{"action": "taken", "count": 12}],
    }
    body.update(overrides)
    return body


def _make_mock_client(responder) -> OpenAIClient:
    return OpenAIClient(api_key="test-key", transport_fn=responder, max_retries=0)


# ---------------------------------------------------------------------------
# Auth, request ID propagation, and strict Pydantic validation
# ---------------------------------------------------------------------------


def test_insights_endpoints_require_auth_and_propagate_request_id() -> None:
    app = create_app(service_token=_TEST_TOKEN, enable_llm=False)
    client = TestClient(app, raise_server_exceptions=False)

    for path, body in (
        ("/internal/v1/insights/weekly", _weekly_body()),
        (
            "/internal/v1/insights/symptom-risk",
            {
                "rangerId": "r-1",
                "weekStart": "2026-11-23T00:00:00Z",
                "weekEnd": "2026-11-29T23:59:59Z",
                "timezone": "UTC",
                "symptomTrends": [],
            },
        ),
        (
            "/internal/v1/insights/routine-tips",
            {
                "rangerId": "r-1",
                "weekStart": "2026-11-23T00:00:00Z",
                "weekEnd": "2026-11-29T23:59:59Z",
                "timezone": "UTC",
                "dailyAdherence": [],
                "topReminderPatterns": [],
            },
        ),
    ):
        missing = client.post(path, json=body)
        assert missing.status_code == 401
        assert missing.json()["error"]["code"] == "UNAUTHORIZED"

        wrong = client.post(
            path,
            json=body,
            headers={"X-Service-Token": "wrong", "X-Request-Id": "req-bad-1"},
        )
        assert wrong.status_code == 403
        assert wrong.json()["error"]["code"] == "FORBIDDEN"
        assert wrong.headers["X-Request-Id"] == "req-bad-1"

        ok = client.post(path, json=body, headers=_auth_headers("req-ok-123"))
        assert ok.status_code == 200
        assert ok.headers["X-Request-Id"] == "req-ok-123"
        assert ok.json()["meta"]["requestId"] == "req-ok-123"


def test_weekly_validation_rejects_bad_period_counts_or_extra_fields() -> None:
    app = create_app(service_token=_TEST_TOKEN, enable_llm=False)
    client = TestClient(app)

    # weekStart >= weekEnd
    r_period = client.post(
        "/internal/v1/insights/weekly",
        json=_weekly_body(weekStart="2026-11-29T00:00:00Z", weekEnd="2026-11-23T00:00:00Z"),
        headers=_auth_headers(),
    )
    assert r_period.status_code == 422
    assert r_period.json()["error"]["code"] == "VALIDATION_ERROR"

    # taken + missed + skipped > eligible
    r_counts = client.post(
        "/internal/v1/insights/weekly",
        json=_weekly_body(eligibleDoses=5, takenDoses=4, missedDoses=2, skippedDoses=0),
        headers=_auth_headers(),
    )
    assert r_counts.status_code == 422

    # extra forbidden field
    r_extra = client.post(
        "/internal/v1/insights/weekly",
        json=_weekly_body(unknownField="nope"),
        headers=_auth_headers(),
    )
    assert r_extra.status_code == 422


# ---------------------------------------------------------------------------
# Deterministic fallback behavior
# ---------------------------------------------------------------------------


def test_deterministic_fallbacks_cover_weekly_zero_eligible_symptom_red_flags_and_tips() -> None:
    app = create_app(service_token=_TEST_TOKEN, enable_llm=False)
    client = TestClient(app)

    # Weekly with 0 eligible doses handles adherence honestly
    w_zero = client.post(
        "/internal/v1/insights/weekly",
        json=_weekly_body(eligibleDoses=0, takenDoses=0, missedDoses=0, skippedDoses=0),
        headers=_auth_headers("req-w-zero"),
    )
    assert w_zero.status_code == 200
    w_data = w_zero.json()["data"]
    assert w_data["fallback"] is True
    assert "insufficient" in w_data["summary"].lower()
    assert "%" not in w_data["summary"]

    # Symptom risk with emergency red-flag symptom phrase
    s_urgent = client.post(
        "/internal/v1/insights/symptom-risk",
        json={
            "rangerId": "r-1",
            "weekStart": "2026-11-23T00:00:00Z",
            "weekEnd": "2026-11-29T23:59:59Z",
            "timezone": "UTC",
            "symptomTrends": [{"name": "Chest pain", "frequency": 1, "severity": 8}],
        },
        headers=_auth_headers("req-s-urg"),
    )
    assert s_urgent.status_code == 200
    s_data = s_urgent.json()["data"]
    assert s_data["fallback"] is True
    assert s_data["urgentFlag"] is True
    assert s_data["urgency"] in ("EMERGENCY", "URGENT")
    assert "not a medical diagnosis" in s_data["uncertainty"].lower()

    # Symptom risk with empty trends -> UNCERTAIN
    s_empty = client.post(
        "/internal/v1/insights/symptom-risk",
        json={
            "rangerId": "r-1",
            "weekStart": "2026-11-23T00:00:00Z",
            "weekEnd": "2026-11-29T23:59:59Z",
            "timezone": "UTC",
            "symptomTrends": [],
        },
        headers=_auth_headers("req-s-empty"),
    )
    assert s_empty.status_code == 200
    assert s_empty.json()["data"]["urgency"] == "UNCERTAIN"
    assert s_empty.json()["data"]["urgentFlag"] is False

    # Routine tips detects low adherence and snoozes
    rt = client.post(
        "/internal/v1/insights/routine-tips",
        json={
            "rangerId": "r-1",
            "weekStart": "2026-11-23T00:00:00Z",
            "weekEnd": "2026-11-29T23:59:59Z",
            "timezone": "UTC",
            "dailyAdherence": [
                {"date": "2026-11-23", "adherence": 50},
                {"date": "2026-11-24", "adherence": 60},
            ],
            "topReminderPatterns": [{"action": "snoozed", "count": 4}],
        },
        headers=_auth_headers("req-rt-1"),
    )
    assert rt.status_code == 200
    rt_data = rt.json()["data"]
    assert rt_data["fallback"] is True
    assert rt_data["urgentFlag"] is False
    assert len(rt_data["tips"]) >= 2


# ---------------------------------------------------------------------------
# OpenAI structured generation + PII minimization + safety gating + outage fallback
# ---------------------------------------------------------------------------


def test_openai_generation_succeeds_for_all_endpoints_and_minimizes_pii() -> None:
    seen_user_contents: list[str] = []

    def mock_transport(body: dict[str, Any]) -> dict[str, Any]:
        user_msg = body["messages"][1]["content"]
        seen_user_contents.append(user_msg)
        payload = json.loads(user_msg)

        if "facts" in payload:
            content = json.dumps(
                {
                    "summary": "You took 12 of 14 eligible doses this week (85.71% adherence).",
                    "highlights": ["1 upcoming appointment scheduled this week."],
                    "symptomObservations": ["Mild headache logged once (severity 3/10)."],
                    "tips": ["Keep reminders aligned with your consistent dose times."],
                    "urgentFlag": False,
                }
            )
        elif "symptomTrends" in payload:
            content = json.dumps(
                {
                    "observations": ["Mild headache appeared once this week without escalation."],
                    "urgentFlag": False,
                    "urgency": "ROUTINE",
                    "uncertainty": "Based only on self-reported symptom entries; not a medical diagnosis.",
                }
            )
        else:
            content = json.dumps(
                {
                    "tips": [
                        "Try shifting evening reminders 15 minutes earlier around peak miss hours."
                    ],
                    "urgentFlag": False,
                }
            )
        return {"choices": [{"message": {"content": content}}]}

    service = InsightService(openai_client=_make_mock_client(mock_transport), enable_llm=True)
    app = create_app(insight_service=service, service_token=_TEST_TOKEN, enable_llm=True)
    client = TestClient(app)

    w_res = client.post(
        "/internal/v1/insights/weekly",
        json=_weekly_body(rangerId="secret-ranger-identifier-999"),
        headers=_auth_headers("req-llm-w"),
    )
    assert w_res.status_code == 200
    w_json = w_res.json()
    assert w_json["data"]["fallback"] is False
    assert w_json["data"]["promptVersion"] == WEEKLY_PROMPT_VERSION
    assert w_json["meta"]["promptVersion"] == WEEKLY_PROMPT_VERSION
    assert "85.71%" in w_json["data"]["summary"]

    s_res = client.post(
        "/internal/v1/insights/symptom-risk",
        json={
            "rangerId": "secret-ranger-identifier-999",
            "weekStart": "2026-11-23T00:00:00Z",
            "weekEnd": "2026-11-29T23:59:59Z",
            "timezone": "UTC",
            "symptomTrends": [{"name": "Mild headache", "frequency": 1, "severity": 3}],
        },
        headers=_auth_headers("req-llm-s"),
    )
    assert s_res.status_code == 200
    s_json = s_res.json()
    assert s_json["data"]["fallback"] is False
    assert s_json["data"]["promptVersion"] == SYMPTOM_RISK_PROMPT_VERSION
    assert s_json["data"]["urgency"] == "ROUTINE"

    r_res = client.post(
        "/internal/v1/insights/routine-tips",
        json={
            "rangerId": "secret-ranger-identifier-999",
            "weekStart": "2026-11-23T00:00:00Z",
            "weekEnd": "2026-11-29T23:59:59Z",
            "timezone": "UTC",
            "dailyAdherence": [{"date": "2026-11-23", "adherence": 70}],
            "topReminderPatterns": [{"action": "snoozed", "count": 3}],
        },
        headers=_auth_headers("req-llm-r"),
    )
    assert r_res.status_code == 200
    r_json = r_res.json()
    assert r_json["data"]["fallback"] is False
    assert r_json["data"]["promptVersion"] == ROUTINE_TIPS_PROMPT_VERSION

    # Ensure Ranger ID was never transmitted to OpenAI
    assert len(seen_user_contents) == 3
    for serialized in seen_user_contents:
        assert "secret-ranger-identifier-999" not in serialized


def test_unsafe_llm_outputs_and_outages_trigger_deterministic_fallback() -> None:
    # 1. Unsafe dosage advice in routine-tips -> falls back
    def unsafe_tips_transport(_body: dict[str, Any]) -> dict[str, Any]:
        return {
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            {
                                "tips": ["You should double your dose tonight to catch up."],
                                "urgentFlag": False,
                            }
                        )
                    }
                }
            ]
        }

    app_unsafe = create_app(
        insight_service=InsightService(openai_client=_make_mock_client(unsafe_tips_transport)),
        service_token=_TEST_TOKEN,
    )
    client_unsafe = TestClient(app_unsafe)
    res_unsafe = client_unsafe.post(
        "/internal/v1/insights/routine-tips",
        json={
            "rangerId": "r-1",
            "weekStart": "2026-11-23T00:00:00Z",
            "weekEnd": "2026-11-29T23:59:59Z",
            "timezone": "UTC",
            "dailyAdherence": [{"date": "2026-11-23", "adherence": 50}],
            "topReminderPatterns": [],
        },
        headers=_auth_headers("req-unsafe-1"),
    )
    assert res_unsafe.status_code == 200
    assert res_unsafe.json()["data"]["fallback"] is True
    assert "double your dose" not in " ".join(res_unsafe.json()["data"]["tips"]).lower()

    # 2. LLM tries to downgrade a deterministic urgent red flag -> falls back with urgentFlag=True
    def downgrade_transport(_body: dict[str, Any]) -> dict[str, Any]:
        return {
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            {
                                "observations": ["Probably harmless, nothing urgent."],
                                "urgentFlag": False,
                                "urgency": "SELF_CARE",
                                "uncertainty": "Not a diagnosis.",
                            }
                        )
                    }
                }
            ]
        }

    app_downgrade = create_app(
        insight_service=InsightService(openai_client=_make_mock_client(downgrade_transport)),
        service_token=_TEST_TOKEN,
    )
    client_downgrade = TestClient(app_downgrade)
    res_downgrade = client_downgrade.post(
        "/internal/v1/insights/symptom-risk",
        json={
            "rangerId": "r-1",
            "weekStart": "2026-11-23T00:00:00Z",
            "weekEnd": "2026-11-29T23:59:59Z",
            "timezone": "UTC",
            "symptomTrends": [{"name": "Chest pain", "severity": 9, "urgent": True}],
        },
        headers=_auth_headers("req-downgrade-1"),
    )
    assert res_downgrade.status_code == 200
    assert res_downgrade.json()["data"]["fallback"] is True
    assert res_downgrade.json()["data"]["urgentFlag"] is True

    # 3. OpenAI timeout -> falls back cleanly
    def timeout_transport(_body: dict[str, Any]) -> dict[str, Any]:
        raise httpx.ReadTimeout("timed out")

    app_timeout = create_app(
        insight_service=InsightService(openai_client=_make_mock_client(timeout_transport)),
        service_token=_TEST_TOKEN,
    )
    client_timeout = TestClient(app_timeout)
    res_timeout = client_timeout.post(
        "/internal/v1/insights/weekly",
        json=_weekly_body(),
        headers=_auth_headers("req-timeout-1"),
    )
    assert res_timeout.status_code == 200
    assert res_timeout.json()["data"]["fallback"] is True


def test_consent_disabled_skips_llm_and_express_payloads_are_compatible() -> None:
    calls = 0

    def counting_transport(_body: dict[str, Any]) -> dict[str, Any]:
        nonlocal calls
        calls += 1
        return {"choices": [{"message": {"content": "{}"}}]}

    app = create_app(
        insight_service=InsightService(openai_client=_make_mock_client(counting_transport)),
        service_token=_TEST_TOKEN,
    )
    client = TestClient(app)

    # Consent disabled skips LLM call
    res_consent = client.post(
        "/internal/v1/insights/weekly",
        json=_weekly_body(consentFlags={"insightsEnabled": False}),
        headers=_auth_headers("req-consent-off"),
    )
    assert res_consent.status_code == 200
    assert res_consent.json()["data"]["fallback"] is True
    assert calls == 0

    # Express-style payloads for all 3 endpoints
    w_exp = client.post(
        "/internal/v1/insights/weekly",
        json={
            "requestId": "exp-w-1",
            "rangerPseudonym": "ranger-12345678",
            "weekStart": "2026-11-23",
            "weekEnd": "2026-11-29",
            "eligibleDoses": 10,
            "takenDoses": 8,
            "missedDoses": 2,
            "skippedDoses": 0,
            "missedStreak": 2,
            "symptomCount": 1,
            "averageSeverity": 4.0,
            "appointmentCount": 1,
        },
        headers=_auth_headers("exp-w-1"),
    )
    assert w_exp.status_code == 200
    assert w_exp.json()["data"]["urgentFlag"] is False

    s_exp = client.post(
        "/internal/v1/insights/symptom-risk",
        json={
            "requestId": "exp-s-1",
            "trends": [{"date": "2026-11-25", "count": 2, "averageSeverity": 5.5}],
            "assessmentIds": ["a1"],
        },
        headers=_auth_headers("exp-s-1"),
    )
    assert s_exp.status_code == 200
    assert s_exp.json()["data"]["urgency"] == "ROUTINE"
    assert isinstance(s_exp.json()["data"]["uncertainty"], str)

    r_exp = client.post(
        "/internal/v1/insights/routine-tips",
        json={
            "requestId": "exp-r-1",
            "adherence7dPct": 72.5,
            "adherence30dPct": 81.0,
            "peakMissHours": [21, 9],
        },
        headers=_auth_headers("exp-r-1"),
    )
    assert r_exp.status_code == 200
    assert len(r_exp.json()["data"]["tips"]) >= 1
