"""Probability calibration, reliability diagnostics, and configurable risk-band mapping."""

from __future__ import annotations

from dataclasses import asdict, dataclass
import math
from typing import Any, Literal, Sequence

import numpy as np
import pandas as pd
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import brier_score_loss, log_loss

CalibrationMethod = Literal["none", "sigmoid", "isotonic"]
RiskBand = Literal["LOW", "MODERATE", "HIGH", "INSUFFICIENT_DATA"]

RISK_THRESHOLD_VERSION: str = "missed-dose-thresholds-v1"


@dataclass(frozen=True)
class RiskBandConfig:
    """Configurable, versioned probability thresholds for LOW/MODERATE/HIGH bands."""

    version: str = RISK_THRESHOLD_VERSION
    moderate_min_probability: float = 0.35
    high_min_probability: float = 0.55

    def __post_init__(self) -> None:
        if not (0.0 < self.moderate_min_probability < self.high_min_probability < 1.0):
            raise ValueError(
                "Risk thresholds must satisfy 0 < moderate_min_probability < high_min_probability < 1."
            )

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class RiskBandMapper:
    """Maps calibrated miss probabilities and history sufficiency to RiskBand."""

    def __init__(self, config: RiskBandConfig | None = None) -> None:
        self.config = config or RiskBandConfig()

    def map(
        self,
        miss_probability: float | None,
        *,
        insufficient_data: bool = False,
    ) -> RiskBand:
        if insufficient_data or miss_probability is None:
            return "INSUFFICIENT_DATA"
        if not math.isfinite(miss_probability) or not (0.0 <= miss_probability <= 1.0):
            raise ValueError(f"miss_probability must be finite and in [0, 1]; got {miss_probability}.")
        if miss_probability >= self.config.high_min_probability:
            return "HIGH"
        if miss_probability >= self.config.moderate_min_probability:
            return "MODERATE"
        return "LOW"


def _clip_probabilities(probs: np.ndarray, eps: float = 1e-6) -> np.ndarray:
    arr = np.asarray(probs, dtype="float64")
    if not np.isfinite(arr).all():
        raise ValueError("Probabilities contain non-finite values.")
    return np.clip(arr, eps, 1.0 - eps)


def compute_calibration_curve_data(
    y_true: Sequence[int] | np.ndarray,
    y_prob: Sequence[float] | np.ndarray,
    *,
    n_bins: int = 10,
) -> dict[str, Any]:
    """Compute uniform-bin reliability diagram statistics and Expected Calibration Error (ECE)."""
    y_arr = np.asarray(y_true, dtype="int64")
    p_arr = np.asarray(y_prob, dtype="float64")
    if y_arr.shape[0] != p_arr.shape[0]:
        raise ValueError("y_true and y_prob must have identical length.")
    if y_arr.size == 0:
        raise ValueError("Cannot compute calibration curve on empty arrays.")
    if not np.isfinite(p_arr).all() or ((p_arr < 0.0) | (p_arr > 1.0)).any():
        raise ValueError("Probabilities must be finite and in [0, 1].")

    edges = np.linspace(0.0, 1.0, n_bins + 1)
    bins: list[dict[str, Any]] = []
    ece = 0.0
    mce = 0.0
    n_total = float(len(y_arr))

    for i in range(n_bins):
        low, high = float(edges[i]), float(edges[i + 1])
        if i == n_bins - 1:
            mask = (p_arr >= low) & (p_arr <= high)
        else:
            mask = (p_arr >= low) & (p_arr < high)
        count = int(mask.sum())
        if count == 0:
            bins.append(
                {
                    "bin_index": i,
                    "lower": round(low, 4),
                    "upper": round(high, 4),
                    "count": 0,
                    "mean_predicted": None,
                    "empirical_positive_rate": None,
                    "abs_gap": None,
                }
            )
            continue

        mean_pred = float(np.mean(p_arr[mask]))
        emp_rate = float(np.mean(y_arr[mask]))
        gap = abs(mean_pred - emp_rate)
        ece += (count / n_total) * gap
        mce = max(mce, gap)
        bins.append(
            {
                "bin_index": i,
                "lower": round(low, 4),
                "upper": round(high, 4),
                "count": count,
                "mean_predicted": round(mean_pred, 6),
                "empirical_positive_rate": round(emp_rate, 6),
                "abs_gap": round(gap, 6),
            }
        )

    return {
        "n_bins": n_bins,
        "ece": round(float(ece), 6),
        "mce": round(float(mce), 6),
        "brier_score": round(float(brier_score_loss(y_arr, p_arr)), 6),
        "log_loss": round(float(log_loss(y_arr, _clip_probabilities(p_arr), labels=[0, 1])), 6),
        "bins": bins,
    }


class ProbabilityCalibrator:
    """Validation-fitted probability calibrator supporting none, sigmoid (Platt), and isotonic."""

    def __init__(
        self,
        method: CalibrationMethod = "none",
        *,
        min_isotonic_samples: int = 1000,
    ) -> None:
        if method not in ("none", "sigmoid", "isotonic"):
            raise ValueError(f"Unsupported calibration method: {method}")
        self.method: CalibrationMethod = method
        self.min_isotonic_samples = min_isotonic_samples
        self._platt_lr: LogisticRegression | None = None
        self._isotonic: IsotonicRegression | None = None
        self.is_fitted_: bool = False

    def fit(
        self,
        raw_probs: Sequence[float] | np.ndarray,
        y_true: Sequence[int] | np.ndarray,
    ) -> ProbabilityCalibrator:
        p_arr = np.asarray(raw_probs, dtype="float64")
        y_arr = np.asarray(y_true, dtype="int64")
        if p_arr.shape[0] != y_arr.shape[0] or p_arr.size == 0:
            raise ValueError("raw_probs and y_true must be non-empty and equal length.")
        if not np.isfinite(p_arr).all() or ((p_arr < 0.0) | (p_arr > 1.0)).any():
            raise ValueError("raw_probs must be finite and in [0, 1].")

        if self.method == "none":
            self.is_fitted_ = True
            return self

        if self.method == "sigmoid":
            if len(np.unique(y_arr)) < 2:
                raise ValueError("Sigmoid calibration requires both classes in validation targets.")
            clipped = _clip_probabilities(p_arr)
            logits = np.log(clipped / (1.0 - clipped)).reshape(-1, 1)
            lr = LogisticRegression(C=1.0e6, solver="lbfgs", max_iter=1000)
            lr.fit(logits, y_arr)
            self._platt_lr = lr
            self.is_fitted_ = True
            return self

        # Isotonic calibration requires enough validation samples to avoid step overfitting
        if len(p_arr) < self.min_isotonic_samples:
            raise ValueError(
                f"Isotonic calibration requires at least {self.min_isotonic_samples} validation "
                f"samples; received {len(p_arr)}."
            )
        iso = IsotonicRegression(y_min=0.0, y_max=1.0, out_of_bounds="clip")
        iso.fit(p_arr, y_arr)
        self._isotonic = iso
        self.is_fitted_ = True
        return self

    def transform(self, raw_probs: Sequence[float] | np.ndarray) -> np.ndarray:
        if not self.is_fitted_:
            raise RuntimeError("ProbabilityCalibrator must be fitted before transform.")
        p_arr = np.asarray(raw_probs, dtype="float64")
        if not np.isfinite(p_arr).all() or ((p_arr < 0.0) | (p_arr > 1.0)).any():
            raise ValueError("Input probabilities must be finite and in [0, 1].")

        if self.method == "none":
            out = p_arr.copy()
        elif self.method == "sigmoid":
            assert self._platt_lr is not None
            clipped = _clip_probabilities(p_arr)
            logits = np.log(clipped / (1.0 - clipped)).reshape(-1, 1)
            out = self._platt_lr.predict_proba(logits)[:, 1]
        else:
            assert self._isotonic is not None
            out = self._isotonic.predict(p_arr)

        out = np.clip(np.asarray(out, dtype="float64"), 0.0, 1.0)
        if not np.isfinite(out).all():
            raise ValueError("Calibrated probabilities contain non-finite values.")
        return out


class CalibratedPredictor:
    """Wraps a fitted sklearn pipeline with a validation-fitted ProbabilityCalibrator."""

    def __init__(self, base_pipeline: Any, calibrator: ProbabilityCalibrator) -> None:
        self.base_pipeline = base_pipeline
        self.calibrator = calibrator

    def predict_proba(self, X: pd.DataFrame) -> np.ndarray:
        raw_pos = self.base_pipeline.predict_proba(X)[:, 1]
        cal_pos = self.calibrator.transform(raw_pos)
        return np.column_stack([1.0 - cal_pos, cal_pos])

    def predict(self, X: pd.DataFrame, threshold: float = 0.50) -> np.ndarray:
        return (self.predict_proba(X)[:, 1] >= threshold).astype("int64")
