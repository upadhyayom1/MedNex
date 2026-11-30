"""Offline training orchestrator for Phase 4 model comparison and selection.

Runs both Scenario A (chronological future predictions for known users) and
Scenario B (grouped unseen users), keeping the final test sets strictly untouched.
"""

from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
import sys
from typing import Any

ML_ROOT = Path(__file__).resolve().parent.parent
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from src.config import DATA_PROCESSED_DIR, DEFAULT_RAW_DATASET_PATH  # noqa: E402
from src.model import (  # noqa: E402
    ModelTrainingConfig,
    TrainingSelectionResult,
    select_and_train_models,
)
from training.build_dataset import build_dataset  # noqa: E402
from training.split import (  # noqa: E402
    SplitResult,
    make_chronological_split,
    make_grouped_user_split,
)

TRAINING_SUMMARY_FILENAME = "phase4_training_summary.json"


@dataclass
class Phase4RunResult:
    """In-memory bundle of splits and validation results for Scenario A and B."""

    scenario_a_split: SplitResult
    scenario_b_split: SplitResult
    scenario_a_selection: TrainingSelectionResult
    scenario_b_selection: TrainingSelectionResult
    summary_path: Path | None


def run_training_comparison(
    raw_path: Path | str = DEFAULT_RAW_DATASET_PATH,
    output_dir: Path | str = DATA_PROCESSED_DIR,
    config: ModelTrainingConfig | None = None,
    write_outputs: bool = True,
) -> Phase4RunResult:
    """Build dataset, create Scenario A & B splits, and compare models on validation data."""
    cfg = config or ModelTrainingConfig()
    dataset = build_dataset(raw_path=raw_path, output_dir=output_dir, write_outputs=write_outputs)

    # Build combined frame containing alignment keys + features + target
    aligned_df = dataset.raw_df[["user_id", "medication_id", "scheduled_datetime", "target_missed_next_dose"]].copy()
    aligned_df = aligned_df.join(dataset.features_df)

    scenario_a_split = make_chronological_split(aligned_df)
    scenario_b_split = make_grouped_user_split(aligned_df, random_state=cfg.random_state)

    # IMPORTANT: Only train and val splits are passed to select_and_train_models;
    # test splits remain strictly untouched during Phase 4 tuning.
    scenario_a_selection = select_and_train_models(
        scenario_a_split.train, scenario_a_split.val, config=cfg
    )
    scenario_b_selection = select_and_train_models(
        scenario_b_split.train, scenario_b_split.val, config=cfg
    )

    summary_payload: dict[str, Any] = {
        "note": "Validation-only comparison. Held-out test sets remain untouched until Phase 5 evaluation.",
        "dataset_card": dataset.dataset_card,
        "scenario_a": {
            "split_metadata": scenario_a_split.metadata,
            "selected_model": scenario_a_selection.selected_model_name,
            "selected_params": scenario_a_selection.selected_params,
            "challenger_adopted": scenario_a_selection.challenger_adopted,
            "leaderboard": scenario_a_selection.validation_leaderboard,
            "diagnostics": scenario_a_selection.diagnostics,
            "top_lr_feature_effects": scenario_a_selection.top_lr_feature_effects,
        },
        "scenario_b": {
            "split_metadata": scenario_b_split.metadata,
            "selected_model": scenario_b_selection.selected_model_name,
            "selected_params": scenario_b_selection.selected_params,
            "challenger_adopted": scenario_b_selection.challenger_adopted,
            "leaderboard": scenario_b_selection.validation_leaderboard,
            "diagnostics": scenario_b_selection.diagnostics,
            "top_lr_feature_effects": scenario_b_selection.top_lr_feature_effects,
        },
    }

    summary_path: Path | None = None
    if write_outputs:
        out_dir = Path(output_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        summary_path = out_dir / TRAINING_SUMMARY_FILENAME
        summary_path.write_text(json.dumps(summary_payload, indent=2), encoding="utf-8")

    return Phase4RunResult(
        scenario_a_split=scenario_a_split,
        scenario_b_split=scenario_b_split,
        scenario_a_selection=scenario_a_selection,
        scenario_b_selection=scenario_b_selection,
        summary_path=summary_path,
    )


def main() -> None:
    res = run_training_comparison(write_outputs=True)
    for label, sel in [
        ("Scenario A (Chronological)", res.scenario_a_selection),
        ("Scenario B (Unseen Users)", res.scenario_b_selection),
    ]:
        print(f"\n=== {label} ===")
        print(f"Selected: {sel.selected_model_name} | Params: {sel.selected_params} | Challenger adopted: {sel.challenger_adopted}")
        for row in sel.validation_leaderboard:
            va = row["val"]
            tr = row["train"]
            print(
                f"  {row['model']:58s} | Val AUROC={va['auroc']} PR-AUC={va['pr_auc']} "
                f"Brier={va['brier_score']} F1={va['f1']} | Train AUROC={tr['auroc']}"
            )
    print(f"\nSummary written to: {res.summary_path}")


if __name__ == "__main__":
    main()
