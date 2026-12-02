"""Tests for the deterministic metric verification utilities used by the Weekly Health Insights feature.

These tests verify:
* proper validation of dose counts (non‑negative, consistency with eligible)
* correct adherence calculation, including zero‑eligible handling
* that a ``ValueError`` is raised for inconsistent inputs.
"""

import pytest

from src.insights.metrics import MetricVerifier, AdherenceResult


def test_validate_counts_success():
    # Normal case – counts add up to eligible
    MetricVerifier.validate_counts(eligible=21, taken=18, missed=2, skipped=1)
    MetricVerifier.validate_counts(eligible=5, taken=3, missed=2, skipped=1)
    MetricVerifier.validate_counts(eligible=0, taken=0, missed=0, skipped=1)
    # Zero‑eligible with all zero counts
    MetricVerifier.validate_counts(eligible=0, taken=0, missed=0, skipped=0)


def test_validate_counts_negative():
    with pytest.raises(ValueError, match="'takenDoses' must be non‑negative"):
        MetricVerifier.validate_counts(eligible=10, taken=-1, missed=0, skipped=0)


def test_validate_counts_exceed():
    # Sum exceeds eligible
    with pytest.raises(ValueError, match="exceeds eligible doses"):
        MetricVerifier.validate_counts(eligible=5, taken=4, missed=2, skipped=1)


def test_validate_counts_zero_eligible_nonzero_counts():
    with pytest.raises(ValueError, match="exceeds eligible doses"):
        MetricVerifier.validate_counts(eligible=0, taken=1, missed=0, skipped=0)


def test_calculate_adherence_normal():
    result = MetricVerifier.calculate_adherence(eligible=21, taken=18, missed=2, skipped=1)
    assert isinstance(result, AdherenceResult)
    assert result.percentage == pytest.approx(85.71428571428571)
    assert result.rounded == 85.71
    assert result.formatted == "85.71%"


def test_calculate_adherence_zero_eligible():
    result = MetricVerifier.calculate_adherence(eligible=0, taken=0, missed=0, skipped=0)
    assert result.percentage is None
    assert result.rounded is None
    assert result.formatted == "N/A"
