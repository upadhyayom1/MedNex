"""Build the validated, feature-transformed dataset from the raw CSV export."""

from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
import sys
from typing import Any

import pandas as pd

ML_ROOT = Path(__file__).resolve().parent.parent
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from src.config import (  # noqa: E402
    COMPOSITE_KEY_COLUMNS,
    DATA_PROCESSED_DIR,
    DEFAULT_RAW_DATASET_PATH,
    FEATURE_SCHEMA_VERSION,
    TARGET_COLUMN,
)
from src.features import (  # noqa: E402
    MODEL_FEATURE_COLUMNS_V1,
    FeatureTransformConfig,
    audit_dataset_as_of_validity,
    get_feature_schema_metadata,
    transform_features,
)
from src.validation import ValidationResult, load_raw_dataset, validate_raw_dataset  # noqa: E402

PROCESSED_DATASET_FILENAME = "missed_dose_processed.parquet"
DATASET_CARD_FILENAME = "dataset_card.json"


@dataclass(frozen=True)
class DatasetBuildResult:
    """Outputs and metadata produced by `build_dataset`."""

    raw_df: pd.DataFrame
    features_df: pd.DataFrame
    dataset_card: dict[str, Any]
    validation_result: ValidationResult
    as_of_audit: dict[str, Any]
    processed_path: Path | None = None
    card_path: Path | None = None


def build_dataset(
    raw_path: Path | str = DEFAULT_RAW_DATASET_PATH,
    output_dir: Path | str = DATA_PROCESSED_DIR,
    write_outputs: bool = True,
) -> DatasetBuildResult:
    """Load, audit, sort, and transform the raw dataset into processed artifacts."""
    raw_df = load_raw_dataset(raw_path)
    validation = validate_raw_dataset(raw_df)
    as_of_audit = audit_dataset_as_of_validity(raw_df)

    # Sort deterministically by (scheduled_datetime, user_id, medication_id)
    sorted_raw = raw_df.copy()
    sorted_raw["_parsed_dt"] = pd.to_datetime(
        sorted_raw["scheduled_datetime"], errors="raise"
    )
    sorted_raw = (
        sorted_raw.sort_values(
            ["_parsed_dt", "user_id", "medication_id"], kind="mergesort"
        )
        .drop(columns=["_parsed_dt"])
        .reset_index(drop=True)
    )

    # Coerce negative time_since_last_dose (215 anomalous rows) to NaN for safe imputation
    features_df = transform_features(
        sorted_raw,
        config=FeatureTransformConfig(negative_elapsed_policy="coerce_nan"),
    )

    # Combine alignment metadata + feature matrix + target for downstream splitting only
    combined = pd.concat(
        [
            sorted_raw[list(COMPOSITE_KEY_COLUMNS)],
            features_df,
            sorted_raw[[TARGET_COLUMN]].astype("int64"),
        ],
        axis=1,
    )

    dt_series = pd.to_datetime(sorted_raw["scheduled_datetime"])
    dataset_card: dict[str, Any] = {
        "schema_version": FEATURE_SCHEMA_VERSION,
        "source_path": str(raw_path),
        "provenance": "UNKNOWN / UNVERIFIED — do not claim real-world clinical validity",
        "row_count": int(len(sorted_raw)),
        "unique_users": int(sorted_raw["user_id"].nunique()),
        "unique_medications": int(sorted_raw["medication_id"].nunique()),
        "target_column": TARGET_COLUMN,
        "positive_count": int(sorted_raw[TARGET_COLUMN].sum()),
        "positive_rate": round(float(sorted_raw[TARGET_COLUMN].mean()), 6),
        "date_range": {
            "min": dt_series.min().isoformat(),
            "max": dt_series.max().isoformat(),
        },
        "feature_columns": list(MODEL_FEATURE_COLUMNS_V1),
        "validation_summary": {
            "is_valid": validation.is_valid,
            "errors": validation.errors,
            "warnings": validation.warnings,
        },
        "as_of_audit": as_of_audit,
    }

    processed_path: Path | None = None
    card_path: Path | None = None
    if write_outputs:
        out_dir = Path(output_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        processed_path = out_dir / PROCESSED_DATASET_FILENAME
        card_path = out_dir / DATASET_CARD_FILENAME
        combined.to_parquet(processed_path, index=False)
        card_payload = {
            **dataset_card,
            "feature_schema": get_feature_schema_metadata(),
        }
        card_path.write_text(json.dumps(card_payload, indent=2), encoding="utf-8")

    return DatasetBuildResult(
        raw_df=sorted_raw,
        features_df=features_df,
        dataset_card=dataset_card,
        validation_result=validation,
        as_of_audit=as_of_audit,
        processed_path=processed_path,
        card_path=card_path,
    )


def main() -> None:
    result = build_dataset(write_outputs=True)
    print(f"Processed dataset written to: {result.processed_path}")
    print(f"Dataset card written to:      {result.card_path}")
    print(f"Rows: {result.dataset_card['row_count']:,} | Pos rate: {result.dataset_card['positive_rate']:.4%}")
    print(f"can_prove_leakage_free: {result.as_of_audit['can_prove_leakage_free']}")


if __name__ == "__main__":
    main()
