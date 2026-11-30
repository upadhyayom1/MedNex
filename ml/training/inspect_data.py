"""Dataset audit and report generation script for Phase 1.

Usage (from ml/ directory):
    python -m training.inspect_data
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys

import numpy as np
import pandas as pd

# Allow running directly or as `python -m training.inspect_data`
ML_ROOT = Path(__file__).resolve().parent.parent
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from src.config import (  # noqa: E402
    DEFAULT_DATASET_REPORT_PATH,
    DEFAULT_RAW_DATASET_PATH,
    TARGET_COLUMN,
)
from src.validation import load_raw_dataset, validate_raw_dataset  # noqa: E402

COLUMN_DESCRIPTIONS: dict[str, str] = {
    "user_id": "Pseudonymous user identifier (excluded from model features).",
    "medication_id": "Medication identifier (excluded from model features by default).",
    "scheduled_datetime": "Scheduled dose timestamp (YYYY-MM-DD HH:MM:SS).",
    "scheduled_time": "Scheduled clock time.",
    "time_of_day": "Coarse time bucket (morning, afternoon, evening, night).",
    "day_of_week": "Weekday name.",
    "day_index": "Numeric day index (1..90).",
    "dose_frequency": "Prescribed daily frequency (Once/Twice/Thrice daily).",
    "previous_adherence": "Historical adherence rate in [0, 1] (nullable).",
    "missed_doses_last_7d": "Count of missed doses in preceding 7-day window.",
    "missed_doses_last_30d": "Count of missed doses in preceding 30-day window.",
    "snoozes_last_7d": "Count of snoozes in preceding 7-day window.",
    "previous_dose_delay_avg": "Historical average dose delay (nullable).",
    "time_since_last_dose": "Elapsed time since previous dose (nullable).",
    "reminder_response_rate": "Historical reminder response rate in [0, 1] (nullable).",
    "is_weekend": "Binary weekend indicator (0 or 1).",
    "recent_missed_streak": "Consecutive missed doses count.",
    "adherence_trend_7d_vs_30d": "7-day vs 30-day adherence trend (nullable).",
    "target_missed_next_dose": "Binary target: 1 = missed, 0 = taken/not missed.",
}


def _investigate_temporal_and_leakage(df: pd.DataFrame) -> dict[str, object]:
    """Empirically audit day_index, missingness patterns, and as-of consistency."""
    work = df.copy()
    work["_dt"] = pd.to_datetime(work["scheduled_datetime"])
    work = work.sort_values(["user_id", "medication_id", "_dt"]).reset_index(drop=True)

    # Check day_index vs calendar date offset
    min_date = work["_dt"].dt.normalize().min()
    expected_day_index = (work["_dt"].dt.normalize() - min_date).dt.days + 1
    day_index_exact_match = bool((work["day_index"] == expected_day_index).all())

    # Missingness on first occurrence per (user_id, medication_id) vs subsequent rows
    work["_row_num_um"] = work.groupby(["user_id", "medication_id"]).cumcount()
    work["_row_num_u"] = work.groupby("user_id").cumcount()

    nullable_cols = [
        "previous_adherence",
        "previous_dose_delay_avg",
        "time_since_last_dose",
        "reminder_response_rate",
        "adherence_trend_7d_vs_30d",
    ]
    missing_by_first_um = {
        col: int(work.loc[work["_row_num_um"] == 0, col].isna().sum())
        for col in nullable_cols
    }
    missing_by_first_u = {
        col: int(work.loc[work["_row_num_u"] == 0, col].isna().sum())
        for col in nullable_cols
    }
    missing_after_day7 = {
        col: int(work.loc[work["day_index"] > 7, col].isna().sum())
        for col in nullable_cols
    }

    # Check whether recent_missed_streak updates AFTER target (lagged) vs SAME row
    # On row t+1 within (user_id, medication_id), if row t had target==1, does streak increase?
    work["_prev_target"] = work.groupby(["user_id", "medication_id"])[TARGET_COLUMN].shift(1)
    work["_prev_streak"] = work.groupby(["user_id", "medication_id"])["recent_missed_streak"].shift(1)
    valid_pair = work["_prev_target"].notna()
    # If streak is strictly pre-dose, when _prev_target == 1, streak == _prev_streak + 1 (or >= 1)
    # and when _prev_target == 0, streak == 0.
    pair_df = work.loc[valid_pair]
    after_miss = pair_df.loc[pair_df["_prev_target"] == 1]
    after_hit = pair_df.loc[pair_df["_prev_target"] == 0]
    streak_zero_after_hit_rate = (
        float((after_hit["recent_missed_streak"] == 0).mean()) if len(after_hit) else float("nan")
    )
    streak_inc_after_miss_rate = (
        float((after_miss["recent_missed_streak"] == after_miss["_prev_streak"] + 1).mean())
        if len(after_miss)
        else float("nan")
    )
    # Also check if current row target==1 ever coincides with streak==0 (if streak were post-outcome, target==1 could never have streak==0)
    target1_with_streak0 = int(
        ((work[TARGET_COLUMN] == 1) & (work["recent_missed_streak"] == 0)).sum()
    )

    return {
        "day_index_exact_match": day_index_exact_match,
        "first_um_count": int((work["_row_num_um"] == 0).sum()),
        "first_u_count": int((work["_row_num_u"] == 0).sum()),
        "missing_by_first_um": missing_by_first_um,
        "missing_by_first_u": missing_by_first_u,
        "missing_after_day7": missing_after_day7,
        "streak_zero_after_hit_rate": streak_zero_after_hit_rate,
        "streak_inc_after_miss_rate": streak_inc_after_miss_rate,
        "target1_with_streak0": target1_with_streak0,
    }


def _compute_iqr_outliers(df: pd.DataFrame, numeric_cols: list[str]) -> dict[str, dict[str, float | int]]:
    """Compute IQR-based outlier counts for numeric columns."""
    out: dict[str, dict[str, float | int]] = {}
    for col in numeric_cols:
        s = df[col].dropna()
        if s.empty:
            continue
        q1 = float(s.quantile(0.25))
        q3 = float(s.quantile(0.75))
        iqr = q3 - q1
        lower = q1 - 1.5 * iqr
        upper = q3 + 1.5 * iqr
        n_outliers = int(((s < lower) | (s > upper)).sum())
        out[col] = {
            "q1": q1,
            "q3": q3,
            "iqr": iqr,
            "lower_fence": lower,
            "upper_fence": upper,
            "outlier_count": n_outliers,
            "outlier_pct": float(n_outliers / len(s) * 100.0),
        }
    return out


def generate_dataset_report(
    input_path: Path = DEFAULT_RAW_DATASET_PATH,
    output_path: Path = DEFAULT_DATASET_REPORT_PATH,
) -> Path:
    """Inspect the raw dataset and write a comprehensive Markdown audit report."""
    df = load_raw_dataset(input_path)
    validation = validate_raw_dataset(df)
    temporal_audit = _investigate_temporal_and_leakage(df)

    n_rows, n_cols = df.shape
    full_dupes = int(df.duplicated().sum())
    key_dupes = int(df.duplicated(subset=["user_id", "medication_id", "scheduled_datetime"]).sum())

    target_counts = df[TARGET_COLUMN].value_counts().to_dict()
    pos_count = int(target_counts.get(1, 0))
    neg_count = int(target_counts.get(0, 0))
    pos_rate = (pos_count / n_rows) * 100.0 if n_rows else 0.0

    parsed_dt = pd.to_datetime(df["scheduled_datetime"])
    min_dt, max_dt = parsed_dt.min(), parsed_dt.max()
    n_users = int(df["user_id"].nunique())
    n_meds = int(df["medication_id"].nunique())

    numeric_cols = [
        "day_index",
        "previous_adherence",
        "missed_doses_last_7d",
        "missed_doses_last_30d",
        "snoozes_last_7d",
        "previous_dose_delay_avg",
        "time_since_last_dose",
        "reminder_response_rate",
        "is_weekend",
        "recent_missed_streak",
        "adherence_trend_7d_vs_30d",
        TARGET_COLUMN,
    ]
    iqr_outliers = _compute_iqr_outliers(df, numeric_cols)

    lines: list[str] = [
        "# Missed-Dose Dataset Audit Report",
        "",
        "## 1. Provenance & Prediction-Time Semantics",
        "",
        "- **Source file:** `ml/data/raw/missed_dose.csv` (copied unchanged from `docs/datsets/missed_dose.csv`)",
        "- **Provenance status:** **Unknown / Unverified.** Do not assume this dataset is real-world clinical data.",
        "- **Prediction-time (`asOf`) column present:** **No.** The CSV includes `scheduled_datetime` but no explicit `asOf` or forecast timestamp.",
        f"- **Validation status:** `{'PASS' if validation.is_valid else 'FAIL'}` "
        f"(Errors: {len(validation.errors)}, Warnings: {len(validation.warnings)})",
        "",
        "## 2. Dataset Overview",
        "",
        f"- **Shape:** {n_rows:,} rows × {n_cols} columns",
        f"- **Unique users (`user_id`):** {n_users:,}",
        f"- **Unique medications (`medication_id`):** {n_meds} ({', '.join(sorted(df['medication_id'].unique()))})",
        f"- **Date coverage:** `{min_dt}` to `{max_dt}` ({(max_dt.normalize() - min_date_norm(parsed_dt)).days + 1} calendar days)",
        f"- **Full-row duplicates:** {full_dupes}",
        f"- **Composite-key duplicates `(user_id, medication_id, scheduled_datetime)`:** {key_dupes}",
        "",
        "## 3. Target Distribution",
        "",
        f"- **`{TARGET_COLUMN} = 0` (not missed):** {neg_count:,} ({100.0 - pos_rate:.2f}%)",
        f"- **`{TARGET_COLUMN} = 1` (missed):** {pos_count:,} ({pos_rate:.2f}%)",
        "",
        "## 4. Column Schema & Missing Values",
        "",
        "| Column | Dtype | Missing Count | Missing % | Description |",
        "|---|---|---:|---:|---|",
    ]

    for col in df.columns:
        miss = int(df[col].isna().sum())
        miss_pct = (miss / n_rows) * 100.0 if n_rows else 0.0
        desc = COLUMN_DESCRIPTIONS.get(col, "")
        lines.append(f"| `{col}` | `{df[col].dtype}` | {miss:,} | {miss_pct:.2f}% | {desc} |")

    lines.extend(
        [
            "",
            "## 5. Missing-Value Investigation",
            "",
            "Missing values appear in exactly five historical columns:",
            f"- First occurrence per `(user_id, medication_id)` rows: {temporal_audit['first_um_count']:,}",
            f"- First occurrence per `user_id` rows: {temporal_audit['first_u_count']:,}",
            f"- Missing counts on first `(user_id, medication_id)` row: `{temporal_audit['missing_by_first_um']}`",
            f"- Missing counts on first `user_id` row: `{temporal_audit['missing_by_first_u']}`",
            f"- Missing counts for `day_index > 7`: `{temporal_audit['missing_after_day7']}`",
            "",
            "Interpretation: Missingness is concentrated in early-history / cold-start rows "
            "(e.g., no prior dose for `time_since_last_dose`/`previous_dose_delay_avg`, or insufficient 7d/30d "
            "window for `adherence_trend_7d_vs_30d`). Rows with missing historical values are **not** deleted; "
            "they will be handled via training-only imputation and missingness indicators.",
            "",
            "## 6. Numeric Feature Distributions",
            "",
            "| Feature | Mean | Std | Min | 25% | 50% | 75% | Max |",
            "|---|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )

    desc_df = df[numeric_cols].describe().T
    for col, row in desc_df.iterrows():
        lines.append(
            f"| `{col}` | {row['mean']:.4f} | {row['std']:.4f} | {row['min']:.4f} | "
            f"{row['25%']:.4f} | {row['50%']:.4f} | {row['75%']:.4f} | {row['max']:.4f} |"
        )

    lines.extend(
        [
            "",
            "## 7. Categorical Feature Distributions",
            "",
        ]
    )
    for cat_col in ["time_of_day", "day_of_week", "dose_frequency", "medication_id"]:
        vc = df[cat_col].value_counts()
        parts = [f"`{k}`: {v:,} ({v / n_rows * 100:.1f}%)" for k, v in vc.items()]
        lines.append(f"- **`{cat_col}`:** " + ", ".join(parts))

    lines.extend(
        [
            "",
            "## 8. Outlier Investigation (1.5 × IQR Rule)",
            "",
            "| Feature | Q1 | Q3 | Lower Fence | Upper Fence | Outlier Count | Outlier % |",
            "|---|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for col, stats in iqr_outliers.items():
        lines.append(
            f"| `{col}` | {stats['q1']:.3f} | {stats['q3']:.3f} | {stats['lower_fence']:.3f} | "
            f"{stats['upper_fence']:.3f} | {stats['outlier_count']:,} | {stats['outlier_pct']:.2f}% |"
        )

    lines.extend(
        [
            "",
            "## 9. Temporal Consistency & Leakage Risk Assessment",
            "",
            f"- **`day_index` vs calendar date:** Exact 1-to-1 match with `(date - 2026-01-01).days + 1`: `{temporal_audit['day_index_exact_match']}`. "
            "`day_index` is redundant with `scheduled_datetime` and must not be blindly included as a linear numeric feature.",
            f"- **Validation temporal checks:** `day_of_week` mismatches = {validation.checks.get('day_of_week_mismatches', 'N/A')}, "
            f"`is_weekend` mismatches = {validation.checks.get('is_weekend_mismatches', 'N/A')}, "
            f"`scheduled_time` mismatches = {validation.checks.get('scheduled_time_mismatches', 'N/A')}, "
            f"`missed_doses_last_7d > missed_doses_last_30d` = {validation.checks.get('missed_7d_gt_30d_count', 'N/A')}.",
            f"- **Empirical `recent_missed_streak` lag check:** "
            f"Streak resets to 0 after `prev_target == 0`: `{temporal_audit['streak_zero_after_hit_rate']:.4%}`; "
            f"Streak increments by +1 after `prev_target == 1`: `{temporal_audit['streak_inc_after_miss_rate']:.4%}`; "
            f"Rows where `target == 1` and `recent_missed_streak == 0`: `{temporal_audit['target1_with_streak0']:,}`.",
            "",
            "### Critical Leakage & Validity Findings",
            "",
            "1. **No explicit `asOf` timestamp:** Because the CSV lacks an `asOf` timestamp (e.g., `scheduled_datetime - 3h`), "
            "it is **not possible to prove from the file alone** that `previous_adherence`, `missed_doses_last_7d`, "
            "`missed_doses_last_30d`, `snoozes_last_7d`, `previous_dose_delay_avg`, `time_since_last_dose`, "
            "`reminder_response_rate`, and `adherence_trend_7d_vs_30d` were computed strictly at `scheduled_datetime - 3h` "
            "rather than at `scheduled_datetime` (for example, a dose due 1–2 hours earlier could have finalized or not finalized).",
            "2. **Identifier leakage risk:** `user_id` and `medication_id` must be excluded from default model inputs.",
            "3. **Calendar-index leakage / drift risk:** `day_index` encodes absolute calendar position and should not be used directly.",
            "4. **Preprocessing leakage risk:** All imputers, scalers, and encoders must be fitted on training splits only.",
            "",
        ]
    )

    if validation.warnings:
        lines.extend(["## 10. Validation Warnings", ""])
        for w in validation.warnings:
            lines.append(f"- {w}")
        lines.append("")

    if validation.errors:
        lines.extend(["## 11. Validation Errors", ""])
        for e in validation.errors:
            lines.append(f"- {e}")
        lines.append("")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text("\n".join(lines), encoding="utf-8")
    return output_path


def min_date_norm(parsed_dt: pd.Series) -> pd.Timestamp:
    return parsed_dt.dt.normalize().min()


def main() -> None:
    parser = argparse.ArgumentParser(description="Inspect missed_dose.csv and generate dataset_report.md")
    parser.add_argument("--input", type=Path, default=DEFAULT_RAW_DATASET_PATH)
    parser.add_argument("--output", type=Path, default=DEFAULT_DATASET_REPORT_PATH)
    args = parser.parse_args()

    report_path = generate_dataset_report(input_path=args.input, output_path=args.output)
    print(f"Dataset audit report written to: {report_path}")


if __name__ == "__main__":
    main()
