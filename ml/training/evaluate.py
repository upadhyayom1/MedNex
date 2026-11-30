"""Final held-out evaluation, stratified diagnostics, plots, and evaluation report."""

from __future__ import annotations

from dataclasses import dataclass
import json
from pathlib import Path
import sys
from typing import Any

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.metrics import ConfusionMatrixDisplay, confusion_matrix

ML_ROOT = Path(__file__).resolve().parent.parent
if str(ML_ROOT) not in sys.path:
    sys.path.insert(0, str(ML_ROOT))

from src.baseline import (  # noqa: E402
    DeterministicRulesBaseline,
    MajorityClassBaseline,
    RecentMissRateBaseline,
)
from src.calibration import RiskBandMapper, compute_calibration_curve_data  # noqa: E402
from src.config import DATA_PROCESSED_DIR, DEFAULT_RAW_DATASET_PATH, REPORTS_DIR, TARGET_COLUMN  # noqa: E402
from src.model import (  # noqa: E402
    ModelTrainingConfig,
    compute_binary_metrics,
    extract_model_features,
)
from training.calibrate import (  # noqa: E402
    CalibrationSelectionResult,
    compute_ranger_weeks,
    evaluate_alert_thresholds,
    select_calibration_and_thresholds,
)
from training.train import Phase4RunResult, run_training_comparison  # noqa: E402

EVALUATION_REPORT_FILENAME = "model_evaluation.md"
EVALUATION_JSON_FILENAME = "phase5_evaluation_summary.json"
FIGURES_DIRNAME = "figures"


@dataclass
class ScenarioEvaluationResult:
    """Complete validation calibration + held-out test evaluation for one split scenario."""

    scenario_name: str
    calibration_result: CalibrationSelectionResult
    test_comparison_table: list[dict[str, Any]]
    test_raw_calibration: dict[str, Any]
    test_calibrated_calibration: dict[str, Any]
    test_threshold_sweep: list[dict[str, Any]]
    test_selected_threshold_metrics: dict[str, Any]
    test_risk_band_distribution: dict[str, dict[str, Any]]
    stratified_by_history_completeness: list[dict[str, Any]]
    stratified_by_missed_30d_bucket: list[dict[str, Any]]
    stratified_by_time_of_day: list[dict[str, Any]]
    calibration_plot_relpath: str
    confusion_plot_relpath: str


def _save_calibration_plot(
    raw_cal: dict[str, Any],
    cal_cal: dict[str, Any],
    *,
    title: str,
    out_path: Path,
    cal_label: str,
) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    fig, ax = plt.subplots(figsize=(6.0, 5.0))
    ax.plot([0, 1], [0, 1], "k--", label="Perfectly calibrated")

    for curve, label, marker in [
        (raw_cal, f"Raw LR (ECE={raw_cal['ece']:.4f}, Brier={raw_cal['brier_score']:.4f})", "o-"),
        (
            cal_cal,
            f"{cal_label} (ECE={cal_cal['ece']:.4f}, Brier={cal_cal['brier_score']:.4f})",
            "s-",
        ),
    ]:
        xs = [b["mean_predicted"] for b in curve["bins"] if b["count"] > 0]
        ys = [b["empirical_positive_rate"] for b in curve["bins"] if b["count"] > 0]
        ax.plot(xs, ys, marker, label=label)

    ax.set_xlabel("Mean predicted probability")
    ax.set_ylabel("Empirical missed-dose fraction")
    ax.set_title(title)
    ax.set_xlim(0.0, 1.0)
    ax.set_ylim(0.0, 1.0)
    ax.legend(loc="upper left", fontsize=8)
    ax.grid(alpha=0.3)
    fig.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)


def _save_confusion_plot(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    *,
    title: str,
    out_path: Path,
) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1])
    fig, ax = plt.subplots(figsize=(5.0, 4.5))
    disp = ConfusionMatrixDisplay(confusion_matrix=cm, display_labels=["Taken (0)", "Missed (1)"])
    disp.plot(ax=ax, colorbar=False, values_format="d")
    ax.set_title(title)
    fig.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)


def _stratified_metrics(
    df: pd.DataFrame,
    y_true: np.ndarray,
    y_prob: np.ndarray,
    groups: pd.Series,
    *,
    threshold: float,
) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for label in groups.unique():
        mask = (groups == label).to_numpy()
        if int(mask.sum()) == 0:
            continue
        m = compute_binary_metrics(y_true[mask], y_prob[mask], threshold=threshold)
        rows.append({"group": str(label), **m})
    return sorted(rows, key=lambda r: r["group"])


def _evaluate_one_scenario(
    scenario_key: str,
    scenario_title: str,
    split: Any,
    selection: Any,
    figures_dir: Path,
    random_state: int = 42,
) -> ScenarioEvaluationResult:
    # 1. Validation-only calibration & threshold selection
    cal_res = select_calibration_and_thresholds(
        selection.selected_pipeline,
        split.val,
        random_state=random_state,
    )
    high_thr = cal_res.selected_risk_config.high_min_probability

    # 2. One-time held-out TEST evaluation
    X_train = extract_model_features(split.train)
    y_train = split.train[TARGET_COLUMN].to_numpy(dtype="int64")
    X_test = extract_model_features(split.test)
    y_test = split.test[TARGET_COLUMN].to_numpy(dtype="int64")
    ranger_weeks = compute_ranger_weeks(split.test)

    majority = MajorityClassBaseline().fit(X_train, y_train)
    recent_rate = RecentMissRateBaseline().fit(X_train, y_train)
    rules = DeterministicRulesBaseline().fit(X_train, y_train)

    candidates: list[tuple[str, np.ndarray]] = [
        ("Majority baseline", majority.predict_proba(X_test)[:, 1]),
        ("Recent miss-rate baseline", recent_rate.predict_proba(X_test)[:, 1]),
        ("Rules baseline", rules.predict_proba(X_test)[:, 1]),
        ("Logistic Regression (raw)", selection.logistic_regression_pipeline.predict_proba(X_test)[:, 1]),
        (
            f"Logistic Regression (calibrated: {cal_res.selected_method})",
            cal_res.calibrated_predictor.predict_proba(X_test)[:, 1],
        ),
        ("Decision Tree challenger", selection.challenger_tree_pipeline.predict_proba(X_test)[:, 1]),
    ]

    comparison_table: list[dict[str, Any]] = []
    for name, probs in candidates:
        m = compute_binary_metrics(y_test, probs, threshold=high_thr)
        cal_curve = compute_calibration_curve_data(y_test, probs)
        y_pred = (probs >= high_thr).astype("int64")
        tn, fp, fn, tp = confusion_matrix(y_test, y_pred, labels=[0, 1]).ravel()
        comparison_table.append(
            {
                "model": name,
                **m,
                "ece": cal_curve["ece"],
                "log_loss": cal_curve["log_loss"],
                "false_alerts_per_ranger_week": round(float(fp / max(ranger_weeks, 1e-9)), 6),
                "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
            }
        )

    raw_test_probs = selection.selected_pipeline.predict_proba(X_test)[:, 1]
    cal_test_probs = cal_res.calibrated_predictor.predict_proba(X_test)[:, 1]
    test_raw_cal = compute_calibration_curve_data(y_test, raw_test_probs)
    test_cal_cal = compute_calibration_curve_data(y_test, cal_test_probs)

    test_sweep = evaluate_alert_thresholds(split.test, y_test, cal_test_probs)
    selected_thr_metrics = next(
        row for row in test_sweep if abs(row["threshold"] - high_thr) < 1e-9
    )

    # Risk-band distribution on test set
    mapper = RiskBandMapper(cal_res.selected_risk_config)
    bands = []
    for idx, prob in enumerate(cal_test_probs):
        # Cold-start rows without prior adherence/reminder history map to INSUFFICIENT_DATA
        is_cold = bool(
            pd.isna(X_test.iloc[idx]["previous_adherence"])
            or pd.isna(X_test.iloc[idx]["reminder_response_rate"])
        )
        bands.append(mapper.map(float(prob), insufficient_data=is_cold))
    band_series = pd.Series(bands)
    band_dist: dict[str, dict[str, Any]] = {}
    for band_name in ("LOW", "MODERATE", "HIGH", "INSUFFICIENT_DATA"):
        mask = (band_series == band_name).to_numpy()
        cnt = int(mask.sum())
        band_dist[band_name] = {
            "count": cnt,
            "fraction": round(cnt / len(y_test), 6),
            "empirical_miss_rate": round(float(np.mean(y_test[mask])), 6) if cnt > 0 else None,
        }

    # Stratified evaluations
    missing_cnt = X_test["missing_history_feature_count"]
    hist_groups = pd.Series(
        np.where(
            missing_cnt == 5,
            "cold_start_all_5_missing",
            np.where(missing_cnt == 0, "complete_history_0_missing", "partial_history_1_to_4_missing"),
        ),
        index=X_test.index,
    )
    strat_hist = _stratified_metrics(split.test, y_test, cal_test_probs, hist_groups, threshold=high_thr)

    missed_30 = X_test["missed_doses_last_30d"]
    vol_groups = pd.Series(
        np.where(
            missed_30 == 0,
            "0_missed_last_30d",
            np.where(missed_30 <= 10, "1_to_10_missed_last_30d", "gt_10_missed_last_30d"),
        ),
        index=X_test.index,
    )
    strat_vol = _stratified_metrics(split.test, y_test, cal_test_probs, vol_groups, threshold=high_thr)
    strat_tod = _stratified_metrics(
        split.test, y_test, cal_test_probs, X_test["time_of_day"], threshold=high_thr
    )

    # Plots
    cal_plot_rel = f"{FIGURES_DIRNAME}/{scenario_key}_calibration.png"
    cm_plot_rel = f"{FIGURES_DIRNAME}/{scenario_key}_confusion_matrix.png"
    _save_calibration_plot(
        test_raw_cal,
        test_cal_cal,
        title=f"{scenario_title} — Test Calibration",
        out_path=figures_dir / f"{scenario_key}_calibration.png",
        cal_label=f"Calibrated ({cal_res.selected_method})",
    )
    y_test_pred = (cal_test_probs >= high_thr).astype("int64")
    _save_confusion_plot(
        y_test,
        y_test_pred,
        title=f"{scenario_title} — Test Confusion Matrix (thr={high_thr:.2f})",
        out_path=figures_dir / f"{scenario_key}_confusion_matrix.png",
    )

    return ScenarioEvaluationResult(
        scenario_name=scenario_title,
        calibration_result=cal_res,
        test_comparison_table=comparison_table,
        test_raw_calibration=test_raw_cal,
        test_calibrated_calibration=test_cal_cal,
        test_threshold_sweep=test_sweep,
        test_selected_threshold_metrics=selected_thr_metrics,
        test_risk_band_distribution=band_dist,
        stratified_by_history_completeness=strat_hist,
        stratified_by_missed_30d_bucket=strat_vol,
        stratified_by_time_of_day=strat_tod,
        calibration_plot_relpath=cal_plot_rel,
        confusion_plot_relpath=cm_plot_rel,
    )


def _format_scenario_markdown(res: ScenarioEvaluationResult) -> list[str]:
    cal = res.calibration_result
    rc = cal.selected_risk_config
    lines: list[str] = [
        f"## {res.scenario_name}",
        "",
        "### Validation-Only Calibration Selection",
        f"- **Selected calibration method:** `{cal.selected_method}`",
        f"- **Selected risk-band thresholds:** `LOW < {rc.moderate_min_probability:.2f}`, "
        f"`MODERATE [{rc.moderate_min_probability:.2f}, {rc.high_min_probability:.2f})`, "
        f"`HIGH >= {rc.high_min_probability:.2f}`",
        "",
        "| Method (5-fold CV on Validation) | Brier Score | ECE | Log Loss |",
        "|---|---:|---:|---:|",
    ]
    for method, stats in cal.cv_comparison.items():
        lines.append(
            f"| `{method}` | {stats['brier_score']:.6f} | {stats['ece']:.6f} | {stats['log_loss']:.6f} |"
        )

    lines.extend(
        [
            "",
            f"### Held-Out Test Model Comparison (Alert Threshold = {rc.high_min_probability:.2f})",
            "",
            "| Model | AUROC | PR-AUC | Brier Score | ECE | Precision | Recall | F1 | False Alerts / Ranger-Week |",
            "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for row in res.test_comparison_table:
        lines.append(
            f"| {row['model']} | {row['auroc']:.6f} | {row['pr_auc']:.6f} | "
            f"{row['brier_score']:.6f} | {row['ece']:.6f} | {row['precision']:.4f} | "
            f"{row['recall']:.4f} | {row['f1']:.4f} | {row['false_alerts_per_ranger_week']:.3f} |"
        )

    sel_m = res.test_selected_threshold_metrics
    lines.extend(
        [
            "",
            "### Held-Out Test Calibration & Confusion Matrix",
            f"- **Raw Test:** Brier = `{res.test_raw_calibration['brier_score']:.6f}`, "
            f"ECE = `{res.test_raw_calibration['ece']:.6f}`",
            f"- **Calibrated Test (`{cal.selected_method}`):** Brier = `{res.test_calibrated_calibration['brier_score']:.6f}`, "
            f"ECE = `{res.test_calibrated_calibration['ece']:.6f}`",
            f"- **Confusion Matrix @ {rc.high_min_probability:.2f}:** "
            f"TN=`{sel_m['tn']}`, FP=`{sel_m['fp']}`, FN=`{sel_m['fn']}`, TP=`{sel_m['tp']}` "
            f"(Alert rate: `{sel_m['alert_rate']:.2%}`, False alerts/Ranger-week: `{sel_m['false_alerts_per_ranger_week']:.3f}`)",
            "",
            f"![Calibration Curve]({res.calibration_plot_relpath})",
            f"![Confusion Matrix]({res.confusion_plot_relpath})",
            "",
            "### Threshold Trade-off on Held-Out Test (Calibrated Model)",
            "",
            "| Threshold | Alert Rate | Precision | Recall | F1 | False Alerts / Ranger-Week |",
            "|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for row in res.test_threshold_sweep:
        lines.append(
            f"| {row['threshold']:.2f} | {row['alert_rate']:.2%} | {row['precision']:.4f} | "
            f"{row['recall']:.4f} | {row['f1']:.4f} | {row['false_alerts_per_ranger_week']:.3f} |"
        )

    lines.extend(
        [
            "",
            "### Risk-Band Empirical Outcomes on Held-Out Test",
            "",
            "| Risk Band | Count | Share | Empirical Miss Rate |",
            "|---|---:|---:|---:|",
        ]
    )
    for band, stats in res.test_risk_band_distribution.items():
        emp = f"{stats['empirical_miss_rate']:.2%}" if stats["empirical_miss_rate"] is not None else "N/A"
        lines.append(f"| `{band}` | {stats['count']:,} | {stats['fraction']:.2%} | {emp} |")

    lines.extend(
        [
            "",
            "### Stratified Test Performance — History Completeness (Proxy for History Length)",
            "",
            "| History Group | Samples | Positive Rate | AUROC | PR-AUC | Brier | Precision | Recall |",
            "|---|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for row in res.stratified_by_history_completeness:
        auroc_s = f"{row['auroc']:.4f}" if row["auroc"] is not None else "N/A"
        pr_s = f"{row['pr_auc']:.4f}" if row["pr_auc"] is not None else "N/A"
        lines.append(
            f"| `{row['group']}` | {row['n_samples']:,} | {row['positive_rate']:.2%} | "
            f"{auroc_s} | {pr_s} | {row['brier_score']:.4f} | {row['precision']:.4f} | {row['recall']:.4f} |"
        )

    lines.extend(
        [
            "",
            "### Stratified Test Performance — Time of Day",
            "",
            "| Time of Day | Samples | Positive Rate | AUROC | PR-AUC | Brier | Precision | Recall |",
            "|---|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for row in res.stratified_by_time_of_day:
        auroc_s = f"{row['auroc']:.4f}" if row["auroc"] is not None else "N/A"
        pr_s = f"{row['pr_auc']:.4f}" if row["pr_auc"] is not None else "N/A"
        lines.append(
            f"| `{row['group']}` | {row['n_samples']:,} | {row['positive_rate']:.2%} | "
            f"{auroc_s} | {pr_s} | {row['brier_score']:.4f} | {row['precision']:.4f} | {row['recall']:.4f} |"
        )
    lines.append("")
    return lines


def run_evaluation(
    raw_path: Path | str = DEFAULT_RAW_DATASET_PATH,
    reports_dir: Path | str = REPORTS_DIR,
    processed_dir: Path | str = DATA_PROCESSED_DIR,
    config: ModelTrainingConfig | None = None,
    write_outputs: bool = True,
) -> tuple[Phase4RunResult, ScenarioEvaluationResult, ScenarioEvaluationResult]:
    """Run full validation calibration and one-time held-out test evaluation."""
    phase4_res = run_training_comparison(
        raw_path=raw_path,
        output_dir=processed_dir,
        config=config,
        write_outputs=write_outputs,
    )
    rep_dir = Path(reports_dir)
    fig_dir = rep_dir / FIGURES_DIRNAME

    eval_a = _evaluate_one_scenario(
        "scenario_a",
        "Scenario A — Chronological Future Predictions (Known Users)",
        phase4_res.scenario_a_split,
        phase4_res.scenario_a_selection,
        fig_dir,
    )
    eval_b = _evaluate_one_scenario(
        "scenario_b",
        "Scenario B — Generalization to Unseen Users",
        phase4_res.scenario_b_split,
        phase4_res.scenario_b_selection,
        fig_dir,
    )

    if write_outputs:
        rep_dir.mkdir(parents=True, exist_ok=True)
        md_lines = [
            "# Missed-Dose Model Calibration & Evaluation Report",
            "",
            "> **Provenance & Validity Note:** Dataset provenance is **unknown / unverified**. "
            "The raw CSV lacks an explicit `asOf` forecast timestamp, and 215 rows contain "
            "`time_since_last_dose < 0` (coerced to `NaN` during feature transformation). "
            "These metrics evaluate generalization on this dataset only and **do not** establish "
            "clinical validity or real-world pre-dose lead time.",
            "",
            "## Evaluation Protocol",
            "- **Hyperparameters, calibration, and alert thresholds** were selected strictly on validation splits.",
            "- **Held-out test splits** were evaluated once after locking model, calibrator, and thresholds.",
            "- **History-length stratification note:** Because the CSV lacks an explicit `history_count` column, stratification uses missing-history completeness (`complete_history_0_missing` vs `partial_history_1_to_4_missing` vs `cold_start_all_5_missing`).",
            "- **Early-alert lead-time note:** Lead time before `scheduled_datetime` (e.g., 3-hour horizon in `ADYA.md`) cannot be empirically verified from the CSV due to missing `asOf` timestamps.",
            "",
            *_format_scenario_markdown(eval_a),
            *_format_scenario_markdown(eval_b),
        ]
        (rep_dir / EVALUATION_REPORT_FILENAME).write_text("\n".join(md_lines), encoding="utf-8")

        summary_json = {
            "scenario_a": {
                "selected_calibration": eval_a.calibration_result.selected_method,
                "risk_thresholds": eval_a.calibration_result.selected_risk_config.to_dict(),
                "cv_calibration_comparison": eval_a.calibration_result.cv_comparison,
                "test_comparison": eval_a.test_comparison_table,
                "test_risk_bands": eval_a.test_risk_band_distribution,
                "stratified_history": eval_a.stratified_by_history_completeness,
                "stratified_time_of_day": eval_a.stratified_by_time_of_day,
            },
            "scenario_b": {
                "selected_calibration": eval_b.calibration_result.selected_method,
                "risk_thresholds": eval_b.calibration_result.selected_risk_config.to_dict(),
                "cv_calibration_comparison": eval_b.calibration_result.cv_comparison,
                "test_comparison": eval_b.test_comparison_table,
                "test_risk_bands": eval_b.test_risk_band_distribution,
                "stratified_history": eval_b.stratified_by_history_completeness,
                "stratified_time_of_day": eval_b.stratified_by_time_of_day,
            },
        }
        Path(processed_dir).mkdir(parents=True, exist_ok=True)
        (Path(processed_dir) / EVALUATION_JSON_FILENAME).write_text(
            json.dumps(summary_json, indent=2), encoding="utf-8"
        )

    return phase4_res, eval_a, eval_b


def main() -> None:
    _, eval_a, eval_b = run_evaluation(write_outputs=True)
    for res in (eval_a, eval_b):
        print(f"\n=== {res.scenario_name} ===")
        print(
            f"Calibration: {res.calibration_result.selected_method} | "
            f"Thresholds: {res.calibration_result.selected_risk_config.to_dict()}"
        )
        for row in res.test_comparison_table:
            print(
                f"  {row['model']:48s} | AUROC={row['auroc']} PR-AUC={row['pr_auc']} "
                f"Brier={row['brier_score']} ECE={row['ece']} F1={row['f1']} "
                f"FA/wk={row['false_alerts_per_ranger_week']}"
            )
    print(f"\nReport written to: {REPORTS_DIR / EVALUATION_REPORT_FILENAME}")


if __name__ == "__main__":
    main()
