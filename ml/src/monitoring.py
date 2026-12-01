"""Privacy-safe telemetry, rate limiting, feature drift, and calibration monitoring utilities."""

from __future__ import annotations

from collections import Counter, deque
from dataclasses import dataclass, field
import math
import time
from typing import Any, Sequence

import numpy as np


class InMemoryRateLimiter:
    """Thread-safe-enough single-process sliding-window rate limiter for internal calls."""

    def __init__(self, *, max_requests: int = 600, window_seconds: int = 60) -> None:
        self.max_requests = max(1, max_requests)
        self.window_seconds = max(1, window_seconds)
        self._buckets: dict[str, deque[float]] = {}

    def allow(self, key: str, *, now: float | None = None) -> bool:
        ts = time.monotonic() if now is None else now
        cutoff = ts - self.window_seconds
        bucket = self._buckets.setdefault(key, deque())
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            return False
        bucket.append(ts)
        return True


@dataclass
class IntelligenceMetricsTracker:
    """Privacy-safe aggregate counters (never stores clinical prose, medicine names, or PII)."""

    requests_total: int = 0
    errors_total: int = 0
    fallback_total: int = 0
    by_endpoint: Counter[str] = field(default_factory=Counter)
    by_status: Counter[int] = field(default_factory=Counter)
    fallback_by_endpoint: Counter[str] = field(default_factory=Counter)
    risk_band_counts: Counter[str] = field(default_factory=Counter)
    model_version_counts: Counter[str] = field(default_factory=Counter)
    _prediction_count: int = 0
    _prediction_prob_sum: float = 0.0

    def record_http(self, *, endpoint: str, status_code: int) -> None:
        self.requests_total += 1
        self.by_endpoint[endpoint] += 1
        self.by_status[status_code] += 1
        if status_code >= 400:
            self.errors_total += 1

    def record_inference(
        self,
        *,
        endpoint: str,
        model_version: str | None = None,
        fallback: bool = False,
        risk_band: str | None = None,
        probability: float | None = None,
    ) -> None:
        if model_version:
            self.model_version_counts[model_version] += 1
        if fallback:
            self.fallback_total += 1
            self.fallback_by_endpoint[endpoint] += 1
        if risk_band:
            self.risk_band_counts[risk_band] += 1
        if probability is not None and math.isfinite(probability):
            self._prediction_count += 1
            self._prediction_prob_sum += float(probability)

    def snapshot(self) -> dict[str, Any]:
        mean_prob = (
            round(self._prediction_prob_sum / self._prediction_count, 6)
            if self._prediction_count > 0
            else None
        )
        fallback_rate = (
            round(self.fallback_total / self.requests_total, 4)
            if self.requests_total > 0
            else 0.0
        )
        return {
            "requestsTotal": self.requests_total,
            "errorsTotal": self.errors_total,
            "fallbackTotal": self.fallback_total,
            "fallbackRate": fallback_rate,
            "byEndpoint": dict(self.by_endpoint),
            "byStatus": {str(k): v for k, v in self.by_status.items()},
            "fallbackByEndpoint": dict(self.fallback_by_endpoint),
            "predictionRiskBands": dict(self.risk_band_counts),
            "modelVersions": dict(self.model_version_counts),
            "meanPredictedMissProbability": mean_prob,
        }


def compute_feature_drift_psi(
    reference: Sequence[float],
    current: Sequence[float],
    *,
    bins: int = 10,
) -> float:
    """Compute Population Stability Index (PSI) between reference and current numeric values."""
    ref = np.asarray([x for x in reference if x is not None and math.isfinite(x)], dtype=float)
    cur = np.asarray([x for x in current if x is not None and math.isfinite(x)], dtype=float)
    if len(ref) == 0 or len(cur) == 0:
        raise ValueError("Both reference and current arrays must contain finite numbers.")

    quantiles = np.linspace(0.0, 1.0, max(2, bins) + 1)
    edges = np.quantile(ref, quantiles)
    edges[0] = -np.inf
    edges[-1] = np.inf
    edges = np.unique(edges)
    if len(edges) < 3:
        return 0.0

    ref_counts, _ = np.histogram(ref, bins=edges)
    cur_counts, _ = np.histogram(cur, bins=edges)
    eps = 1e-6
    ref_pct = np.clip(ref_counts / max(len(ref), 1), eps, None)
    cur_pct = np.clip(cur_counts / max(len(cur), 1), eps, None)
    psi = float(np.sum((cur_pct - ref_pct) * np.log(cur_pct / ref_pct)))
    return round(max(0.0, psi), 6)


def evaluate_matured_calibration(
    predicted_probs: Sequence[float],
    outcomes: Sequence[int],
    *,
    alert_threshold: float = 0.45,
) -> dict[str, Any]:
    """Evaluate Brier score and alert precision/recall over matured binary outcomes (0/1)."""
    if len(predicted_probs) == 0 or len(predicted_probs) != len(outcomes):
        raise ValueError("predicted_probs and outcomes must be non-empty sequences of equal length.")

    probs = np.asarray(predicted_probs, dtype=float)
    y = np.asarray(outcomes, dtype=int)
    brier = float(np.mean((probs - y) ** 2))
    alerts = probs >= alert_threshold
    tp = int(np.sum((alerts == 1) & (y == 1)))
    fp = int(np.sum((alerts == 1) & (y == 0)))
    fn = int(np.sum((alerts == 0) & (y == 1)))
    precision = float(tp / (tp + fp)) if (tp + fp) > 0 else 0.0
    recall = float(tp / (tp + fn)) if (tp + fn) > 0 else 0.0
    return {
        "nMatured": int(len(y)),
        "observedPositiveRate": round(float(np.mean(y)), 6),
        "brierScore": round(brier, 6),
        "alertThreshold": alert_threshold,
        "alertPrecision": round(precision, 6),
        "alertRecall": round(recall, 6),
    }
