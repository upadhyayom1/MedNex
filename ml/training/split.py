"""Time-based and user-grouped splitting utilities for Missed-Dose ML.

Implements two complementary evaluation scenarios:
- Scenario A (`make_chronological_split`): future chronological predictions for known users.
- Scenario B (`make_grouped_user_split`): generalization to completely unseen users.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd

from src.config import COMPOSITE_KEY_COLUMNS, TARGET_COLUMN

DEFAULT_TRAIN_END_DATE: str = "2026-02-28"
DEFAULT_VAL_END_DATE: str = "2026-03-15"


class SplitIntegrityError(ValueError):
    """Raised when a dataset split violates chronological, user-grouping, or uniqueness rules."""


@dataclass(frozen=True)
class SplitResult:
    """Container holding train/validation/test DataFrames and verified split metadata."""

    scenario: str
    train: pd.DataFrame
    val: pd.DataFrame
    test: pd.DataFrame
    metadata: dict[str, Any]


def _split_stats(df: pd.DataFrame) -> dict[str, Any]:
    dt = pd.to_datetime(df["scheduled_datetime"])
    return {
        "row_count": int(len(df)),
        "unique_users": int(df["user_id"].nunique()),
        "positive_count": int(df[TARGET_COLUMN].sum()),
        "positive_rate": round(float(df[TARGET_COLUMN].mean()), 6),
        "min_datetime": dt.min().isoformat(),
        "max_datetime": dt.max().isoformat(),
    }


def verify_split_integrity(
    split: SplitResult,
    *,
    require_chronological: bool,
    require_disjoint_users: bool,
) -> None:
    """Verify non-empty splits, duplicate absence, chronological boundaries, and user rules."""
    parts = {"train": split.train, "val": split.val, "test": split.test}
    for name, part in parts.items():
        if part.empty:
            raise SplitIntegrityError(f"Split '{name}' in {split.scenario} is empty.")

    # No duplicate composite occurrence keys within or across splits
    seen_keys: set[tuple[Any, ...]] = set()
    for name, part in parts.items():
        keys = list(part[list(COMPOSITE_KEY_COLUMNS)].itertuples(index=False, name=None))
        if len(keys) != len(set(keys)):
            raise SplitIntegrityError(f"Duplicate occurrence keys found inside '{name}'.")
        overlap = seen_keys.intersection(keys)
        if overlap:
            raise SplitIntegrityError(
                f"Found {len(overlap)} occurrence keys shared across splits into '{name}'."
            )
        seen_keys.update(keys)

    if require_chronological:
        tr_dt = pd.to_datetime(split.train["scheduled_datetime"])
        va_dt = pd.to_datetime(split.val["scheduled_datetime"])
        te_dt = pd.to_datetime(split.test["scheduled_datetime"])
        if not (tr_dt.max() < va_dt.min()):
            raise SplitIntegrityError(
                f"Chronological violation: train max ({tr_dt.max()}) >= val min ({va_dt.min()})."
            )
        if not (va_dt.max() < te_dt.min()):
            raise SplitIntegrityError(
                f"Chronological violation: val max ({va_dt.max()}) >= test min ({te_dt.min()})."
            )

    if require_disjoint_users:
        tr_users = set(split.train["user_id"].unique())
        va_users = set(split.val["user_id"].unique())
        te_users = set(split.test["user_id"].unique())
        if tr_users & va_users:
            raise SplitIntegrityError("Train and val share users in unseen-user split.")
        if tr_users & te_users:
            raise SplitIntegrityError("Train and test share users in unseen-user split.")
        if va_users & te_users:
            raise SplitIntegrityError("Val and test share users in unseen-user split.")


def _sort_chronologically(df: pd.DataFrame) -> pd.DataFrame:
    work = df.copy()
    work["_parsed_dt"] = pd.to_datetime(work["scheduled_datetime"], errors="raise")
    work = (
        work.sort_values(["_parsed_dt", "user_id", "medication_id"], kind="mergesort")
        .drop(columns=["_parsed_dt"])
        .reset_index(drop=True)
    )
    return work


def make_chronological_split(
    df: pd.DataFrame,
    train_end_date: str | None = DEFAULT_TRAIN_END_DATE,
    val_end_date: str | None = DEFAULT_VAL_END_DATE,
) -> SplitResult:
    """Scenario A: strict calendar-day chronological split for known users.

    If `train_end_date` or `val_end_date` is None, date cutoffs are computed
    from unique sorted calendar dates (~65% train / ~17.5% val / ~17.5% test).
    """
    sorted_df = _sort_chronologically(df)
    dates = pd.to_datetime(sorted_df["scheduled_datetime"]).dt.normalize()

    if train_end_date is None or val_end_date is None:
        unique_dates = np.sort(dates.unique())
        if len(unique_dates) < 3:
            raise SplitIntegrityError("Need at least 3 distinct calendar dates for chronological split.")
        idx_tr = max(0, int(round(0.65 * len(unique_dates))) - 1)
        idx_va = max(idx_tr + 1, int(round(0.825 * len(unique_dates))) - 1)
        idx_va = min(idx_va, len(unique_dates) - 2)
        tr_cutoff = pd.Timestamp(unique_dates[idx_tr])
        va_cutoff = pd.Timestamp(unique_dates[idx_va])
    else:
        tr_cutoff = pd.Timestamp(train_end_date).normalize()
        va_cutoff = pd.Timestamp(val_end_date).normalize()

    train_df = sorted_df[dates <= tr_cutoff].reset_index(drop=True)
    val_df = sorted_df[(dates > tr_cutoff) & (dates <= va_cutoff)].reset_index(drop=True)
    test_df = sorted_df[dates > va_cutoff].reset_index(drop=True)

    metadata: dict[str, Any] = {
        "scenario": "SCENARIO_A_CHRONOLOGICAL",
        "policy": "Calendar-date boundary split; train <= train_end_date < val <= val_end_date < test",
        "train_end_date": tr_cutoff.strftime("%Y-%m-%d"),
        "val_end_date": va_cutoff.strftime("%Y-%m-%d"),
        "splits": {
            "train": _split_stats(train_df),
            "val": _split_stats(val_df),
            "test": _split_stats(test_df),
        },
    }
    split = SplitResult(
        scenario="SCENARIO_A_CHRONOLOGICAL",
        train=train_df,
        val=val_df,
        test=test_df,
        metadata=metadata,
    )
    verify_split_integrity(split, require_chronological=True, require_disjoint_users=False)
    return split


def make_grouped_user_split(
    df: pd.DataFrame,
    train_frac: float = 0.65,
    val_frac: float = 0.175,
    random_state: int = 42,
) -> SplitResult:
    """Scenario B: user-grouped split where validation and test users are unseen during training."""
    if not (0.0 < train_frac < 1.0) or not (0.0 < val_frac < 1.0) or (train_frac + val_frac >= 1.0):
        raise ValueError("train_frac and val_frac must be positive and sum to < 1.0.")

    unique_users = np.array(sorted(df["user_id"].unique()), dtype=object)
    if len(unique_users) < 3:
        raise SplitIntegrityError("Need at least 3 unique users for grouped user split.")

    rng = np.random.default_rng(random_state)
    shuffled_users = rng.permutation(unique_users)

    n_train = max(1, int(round(train_frac * len(shuffled_users))))
    n_val = max(1, int(round(val_frac * len(shuffled_users))))
    if n_train + n_val >= len(shuffled_users):
        n_val = max(1, len(shuffled_users) - n_train - 1)

    train_users = set(shuffled_users[:n_train])
    val_users = set(shuffled_users[n_train : n_train + n_val])
    test_users = set(shuffled_users[n_train + n_val :])

    train_df = _sort_chronologically(df[df["user_id"].isin(train_users)])
    val_df = _sort_chronologically(df[df["user_id"].isin(val_users)])
    test_df = _sort_chronologically(df[df["user_id"].isin(test_users)])

    metadata: dict[str, Any] = {
        "scenario": "SCENARIO_B_UNSEEN_USERS",
        "policy": "Disjoint user_id grouping with chronological ordering preserved inside each split",
        "random_state": random_state,
        "train_user_frac": train_frac,
        "val_user_frac": val_frac,
        "splits": {
            "train": _split_stats(train_df),
            "val": _split_stats(val_df),
            "test": _split_stats(test_df),
        },
    }
    split = SplitResult(
        scenario="SCENARIO_B_UNSEEN_USERS",
        train=train_df,
        val=val_df,
        test=test_df,
        metadata=metadata,
    )
    verify_split_integrity(split, require_chronological=False, require_disjoint_users=True)
    return split
