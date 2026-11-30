"""Export an immutable, checksummed, versioned Missed-Dose model artifact."""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import platform
import sys
from typing import Any

import joblib
import numpy as np
import pandas as pd
import sklearn

ML_ROOT = Path(__file__).resolve().parent.parent
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from src.config import ARTIFACTS_DIR, DEFAULT_RAW_DATASET_PATH, FEATURE_SCHEMA_VERSION  # noqa: E402
from src.registry import ARTIFACT_MANIFEST_FILENAME, ARTIFACT_MODEL_FILENAME, compute_sha256  # noqa: E402
from training.evaluate import run_evaluation  # noqa: E402


def get_dependency_versions() -> dict[str, str]:
    """Capture runtime dependency versions for artifact reproducibility."""
    return {
        "python": platform.python_version(),
        "scikit-learn": sklearn.__version__,
        "pandas": pd.__version__,
        "numpy": np.__version__,
        "joblib": joblib.__version__,
    }


def export_model_artifact(
    model_version: str = "missed-dose-v1.0.0",
    *,
    scenario: str = "scenario_a",
    artifacts_dir: Path | str = ARTIFACTS_DIR,
    raw_path: Path | str = DEFAULT_RAW_DATASET_PATH,
    overwrite: bool = False,
) -> Path:
    """Train, calibrate, evaluate, and export an immutable PENDING_REVIEW artifact."""
    if scenario not in ("scenario_a", "scenario_b"):
        raise ValueError("scenario must be 'scenario_a' or 'scenario_b'.")

    version_dir = Path(artifacts_dir) / model_version
    if version_dir.exists() and not overwrite:
        raise FileExistsError(
            f"Artifact directory already exists at '{version_dir}'. "
            "Model artifacts are immutable; choose a new version."
        )

    phase4_res, eval_a, eval_b = run_evaluation(raw_path=raw_path, write_outputs=False)
    chosen_eval = eval_a if scenario == "scenario_a" else eval_b
    chosen_split = phase4_res.scenario_a_split if scenario == "scenario_a" else phase4_res.scenario_b_split
    chosen_selection = (
        phase4_res.scenario_a_selection
        if scenario == "scenario_a"
        else phase4_res.scenario_b_selection
    )

    version_dir.mkdir(parents=True, exist_ok=True)
    model_path = version_dir / ARTIFACT_MODEL_FILENAME

    bundle: dict[str, Any] = {
        "model_version": model_version,
        "feature_schema_version": FEATURE_SCHEMA_VERSION,
        "predictor": chosen_eval.calibration_result.calibrated_predictor,
        "risk_config": chosen_eval.calibration_result.selected_risk_config,
        "selected_model_name": chosen_selection.selected_model_name,
        "selected_params": chosen_selection.selected_params,
    }
    joblib.dump(bundle, model_path)
    checksum = compute_sha256(model_path)

    split_meta = chosen_split.metadata["splits"]
    manifest: dict[str, Any] = {
        "model_version": model_version,
        "feature_schema_version": FEATURE_SCHEMA_VERSION,
        "artifact_file": ARTIFACT_MODEL_FILENAME,
        "checksum_sha256": checksum,
        "approval_status": "PENDING_REVIEW",
        "exported_at_utc": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "primary_scenario": scenario,
        "selected_model": chosen_selection.selected_model_name,
        "selected_params": chosen_selection.selected_params,
        "calibration_method": chosen_eval.calibration_result.selected_method,
        "risk_thresholds": chosen_eval.calibration_result.selected_risk_config.to_dict(),
        "training_window": {
            "train_min_datetime": split_meta["train"]["min_datetime"],
            "train_max_datetime": split_meta["train"]["max_datetime"],
            "val_min_datetime": split_meta["val"]["min_datetime"],
            "val_max_datetime": split_meta["val"]["max_datetime"],
            "test_min_datetime": split_meta["test"]["min_datetime"],
            "test_max_datetime": split_meta["test"]["max_datetime"],
        },
        "dependency_versions": get_dependency_versions(),
        "evaluation_metrics": {
            "scenario_a_test": eval_a.test_comparison_table,
            "scenario_b_test": eval_b.test_comparison_table,
        },
        "model_card_path": "reports/model_card.md",
        "provenance_note": (
            "Dataset provenance unknown / unverified; asOf timestamp missing in source CSV."
        ),
    }
    manifest_path = version_dir / ARTIFACT_MANIFEST_FILENAME
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return version_dir


def main() -> None:
    parser = argparse.ArgumentParser(description="Export versioned missed-dose model artifact.")
    parser.add_argument("--version", default="missed-dose-v1.0.0", help="Immutable model version tag.")
    parser.add_argument(
        "--scenario",
        default="scenario_a",
        choices=["scenario_a", "scenario_b"],
        help="Primary training/calibration scenario to export.",
    )
    args = parser.parse_args()
    out_dir = export_model_artifact(model_version=args.version, scenario=args.scenario)
    print(f"Exported artifact (PENDING_REVIEW) to: {out_dir}")


if __name__ == "__main__":
    main()
