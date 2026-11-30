"""Model pipelines, hyperparameter selection, baseline comparison, and diagnostics."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, Sequence

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    brier_score_loss,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier

from src.baseline import (
    DeterministicRulesBaseline,
    MajorityClassBaseline,
    RecentMissRateBaseline,
)
from src.config import TARGET_COLUMN
from src.features import (
    CATEGORICAL_FEATURE_COLUMNS_V1,
    MODEL_FEATURE_COLUMNS_V1,
    NUMERIC_FEATURE_COLUMNS_V1,
    FeatureTransformConfig,
    transform_features,
)

MODEL_VERSION_BASE: str = "missed-dose-v1"


@dataclass(frozen=True)
class ModelTrainingConfig:
    """Controlled, reproducible hyperparameter search space (validation-only)."""

    random_state: int = 42
    max_iter: int = 1000
    c_grid: tuple[float, ...] = (0.01, 0.1, 1.0, 10.0)
    class_weight_options: tuple[str | None, ...] = (None, "balanced")
    tree_max_depth_grid: tuple[int, ...] = (3, 5, 7)
    tree_min_samples_leaf_grid: tuple[int, ...] = (50, 100)
    decision_threshold: float = 0.50
    challenger_min_auroc_gain: float = 0.005


def extract_model_features(df: pd.DataFrame) -> pd.DataFrame:
    """Return strictly ordered missed_dose_features_v1 columns from raw or processed df."""
    if set(MODEL_FEATURE_COLUMNS_V1).issubset(df.columns) and "scheduled_time" not in df.columns:
        return df.loc[:, list(MODEL_FEATURE_COLUMNS_V1)].copy()
    return transform_features(
        df,
        config=FeatureTransformConfig(negative_elapsed_policy="coerce_nan"),
    )


def build_preprocessor() -> ColumnTransformer:
    """Build scikit-learn ColumnTransformer fitted strictly on training data."""
    numeric_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="median")),
            ("scaler", StandardScaler()),
        ]
    )
    categorical_transformer = Pipeline(
        steps=[
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("onehot", OneHotEncoder(handle_unknown="ignore")),
        ]
    )
    return ColumnTransformer(
        transformers=[
            ("numeric", numeric_transformer, list(NUMERIC_FEATURE_COLUMNS_V1)),
            ("categorical", categorical_transformer, list(CATEGORICAL_FEATURE_COLUMNS_V1)),
        ],
        remainder="drop",
    )


def build_logistic_regression_pipeline(
    *,
    C: float = 1.0,
    class_weight: str | None = None,
    random_state: int = 42,
    max_iter: int = 1000,
) -> Pipeline:
    """Create a reproducible preprocessing + LogisticRegression pipeline."""
    return Pipeline(
        steps=[
            ("preprocessor", build_preprocessor()),
            (
                "classifier",
                LogisticRegression(
                    C=C,
                    class_weight=class_weight,
                    max_iter=max_iter,
                    random_state=random_state,
                    solver="lbfgs",
                ),
            ),
        ]
    )


def build_decision_tree_pipeline(
    *,
    max_depth: int = 5,
    min_samples_leaf: int = 50,
    class_weight: str | None = None,
    random_state: int = 42,
) -> Pipeline:
    """Create a constrained DecisionTreeClassifier challenger pipeline."""
    return Pipeline(
        steps=[
            ("preprocessor", build_preprocessor()),
            (
                "classifier",
                DecisionTreeClassifier(
                    max_depth=max_depth,
                    min_samples_leaf=min_samples_leaf,
                    class_weight=class_weight,
                    random_state=random_state,
                ),
            ),
        ]
    )


def compute_binary_metrics(
    y_true: Sequence[int] | np.ndarray | pd.Series,
    y_prob: Sequence[float] | np.ndarray | pd.Series,
    *,
    threshold: float = 0.50,
) -> dict[str, Any]:
    """Compute classification and probability reliability metrics."""
    y_arr = np.asarray(y_true, dtype="int64")
    p_arr = np.asarray(y_prob, dtype="float64")
    if y_arr.shape[0] != p_arr.shape[0]:
        raise ValueError("y_true and y_prob must have identical length.")
    if not np.isfinite(p_arr).all():
        raise ValueError("Predicted probabilities contain non-finite values.")
    if ((p_arr < 0.0) | (p_arr > 1.0)).any():
        raise ValueError("Predicted probabilities must lie in [0, 1].")

    y_pred = (p_arr >= threshold).astype("int64")
    unique_classes = np.unique(y_arr)
    has_both_classes = len(unique_classes) == 2

    auroc = float(roc_auc_score(y_arr, p_arr)) if has_both_classes else None
    pr_auc = float(average_precision_score(y_arr, p_arr)) if has_both_classes else None

    return {
        "n_samples": int(len(y_arr)),
        "positive_rate": round(float(np.mean(y_arr)), 6),
        "threshold": float(threshold),
        "accuracy": round(float(accuracy_score(y_arr, y_pred)), 6),
        "precision": round(float(precision_score(y_arr, y_pred, zero_division=0)), 6),
        "recall": round(float(recall_score(y_arr, y_pred, zero_division=0)), 6),
        "f1": round(float(f1_score(y_arr, y_pred, zero_division=0)), 6),
        "auroc": round(auroc, 6) if auroc is not None else None,
        "pr_auc": round(pr_auc, 6) if pr_auc is not None else None,
        "brier_score": round(float(brier_score_loss(y_arr, p_arr)), 6),
    }


def extract_feature_effects(fitted_lr_pipeline: Pipeline) -> list[dict[str, Any]]:
    """Extract sorted Logistic Regression feature coefficients with transformed names."""
    preprocessor = fitted_lr_pipeline.named_steps["preprocessor"]
    classifier = fitted_lr_pipeline.named_steps["classifier"]
    feature_names = list(preprocessor.get_feature_names_out())
    coefs = classifier.coef_[0]
    pairs = sorted(
        zip(feature_names, coefs),
        key=lambda item: abs(float(item[1])),
        reverse=True,
    )
    return [
        {"feature": name, "coefficient": round(float(coef), 6)}
        for name, coef in pairs
    ]


def assess_generalization_fit(
    train_metrics: dict[str, Any],
    val_metrics: dict[str, Any],
    majority_val_metrics: dict[str, Any],
) -> dict[str, Any]:
    """Compute overfitting/underfitting diagnostics from train vs validation metrics."""
    tr_auroc = train_metrics.get("auroc")
    va_auroc = val_metrics.get("auroc")
    auroc_gap = (
        round(float(tr_auroc - va_auroc), 6)
        if tr_auroc is not None and va_auroc is not None
        else None
    )
    brier_gap = round(float(val_metrics["brier_score"] - train_metrics["brier_score"]), 6)

    overfitting_flag = bool(auroc_gap is not None and auroc_gap > 0.03)
    underfitting_flag = bool(
        (va_auroc is not None and va_auroc < 0.55)
        or (val_metrics["brier_score"] >= majority_val_metrics["brier_score"])
    )

    return {
        "train_val_auroc_gap": auroc_gap,
        "val_minus_train_brier_gap": brier_gap,
        "beats_majority_brier": bool(
            val_metrics["brier_score"] < majority_val_metrics["brier_score"]
        ),
        "overfitting_detected": overfitting_flag,
        "underfitting_detected": underfitting_flag,
    }


@dataclass
class TrainingSelectionResult:
    """Outputs of Phase 4 model training, tuning, and validation comparison."""

    selected_model_name: str
    selected_pipeline: Pipeline
    selected_params: dict[str, Any]
    logistic_regression_pipeline: Pipeline
    logistic_regression_params: dict[str, Any]
    challenger_tree_pipeline: Pipeline
    challenger_tree_params: dict[str, Any]
    challenger_adopted: bool
    validation_leaderboard: list[dict[str, Any]]
    lr_search_results: list[dict[str, Any]]
    tree_search_results: list[dict[str, Any]]
    diagnostics: dict[str, Any]
    top_lr_feature_effects: list[dict[str, Any]]


def select_and_train_models(
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    config: ModelTrainingConfig | None = None,
) -> TrainingSelectionResult:
    """Fit baselines, tune Logistic Regression & Tree challenger on validation ONLY."""
    cfg = config or ModelTrainingConfig()
    X_train = extract_model_features(train_df)
    y_train = train_df[TARGET_COLUMN].to_numpy(dtype="int64")
    X_val = extract_model_features(val_df)
    y_val = val_df[TARGET_COLUMN].to_numpy(dtype="int64")

    # 1. Baselines
    majority = MajorityClassBaseline().fit(X_train, y_train)
    maj_tr_m = compute_binary_metrics(y_train, majority.predict_proba(X_train)[:, 1], threshold=cfg.decision_threshold)
    maj_va_m = compute_binary_metrics(y_val, majority.predict_proba(X_val)[:, 1], threshold=cfg.decision_threshold)

    recent_rate = RecentMissRateBaseline().fit(X_train, y_train)
    rec_tr_m = compute_binary_metrics(y_train, recent_rate.predict_proba(X_train)[:, 1], threshold=cfg.decision_threshold)
    rec_va_m = compute_binary_metrics(y_val, recent_rate.predict_proba(X_val)[:, 1], threshold=cfg.decision_threshold)

    rules = DeterministicRulesBaseline().fit(X_train, y_train)
    rul_tr_m = compute_binary_metrics(y_train, rules.predict_proba(X_train)[:, 1], threshold=cfg.decision_threshold)
    rul_va_m = compute_binary_metrics(y_val, rules.predict_proba(X_val)[:, 1], threshold=cfg.decision_threshold)

    # 2. Logistic Regression validation tuning
    lr_search_results: list[dict[str, Any]] = []
    best_lr_pipe: Pipeline | None = None
    best_lr_params: dict[str, Any] = {}
    best_lr_val_metrics: dict[str, Any] = {}
    best_lr_train_metrics: dict[str, Any] = {}
    best_lr_score: tuple[float, float] = (float("inf"), 0.0)

    best_balanced_lr_entry: dict[str, Any] | None = None

    for class_weight in cfg.class_weight_options:
        for c_val in cfg.c_grid:
            pipe = build_logistic_regression_pipeline(
                C=c_val,
                class_weight=class_weight,
                random_state=cfg.random_state,
                max_iter=cfg.max_iter,
            )
            pipe.fit(X_train, y_train)
            tr_prob = pipe.predict_proba(X_train)[:, 1]
            va_prob = pipe.predict_proba(X_val)[:, 1]
            tr_m = compute_binary_metrics(y_train, tr_prob, threshold=cfg.decision_threshold)
            va_m = compute_binary_metrics(y_val, va_prob, threshold=cfg.decision_threshold)

            entry = {
                "C": c_val,
                "class_weight": class_weight,
                "train_metrics": tr_m,
                "val_metrics": va_m,
            }
            lr_search_results.append(entry)

            if class_weight == "balanced":
                if best_balanced_lr_entry is None or (
                    (va_m["auroc"] or 0.0) > (best_balanced_lr_entry["val_metrics"]["auroc"] or 0.0)
                ):
                    best_balanced_lr_entry = entry

            # Select by lowest validation Brier score, tie-breaking by highest validation AUROC
            score_key = (va_m["brier_score"], -(va_m["auroc"] or 0.0))
            if score_key < best_lr_score:
                best_lr_score = score_key
                best_lr_pipe = pipe
                best_lr_params = {"C": c_val, "class_weight": class_weight}
                best_lr_val_metrics = va_m
                best_lr_train_metrics = tr_m

    assert best_lr_pipe is not None

    # 3. Decision Tree challenger validation tuning
    tree_search_results: list[dict[str, Any]] = []
    best_tree_pipe: Pipeline | None = None
    best_tree_params: dict[str, Any] = {}
    best_tree_val_metrics: dict[str, Any] = {}
    best_tree_train_metrics: dict[str, Any] = {}
    best_tree_score: tuple[float, float] = (float("inf"), 0.0)

    for max_depth in cfg.tree_max_depth_grid:
        for min_leaf in cfg.tree_min_samples_leaf_grid:
            pipe = build_decision_tree_pipeline(
                max_depth=max_depth,
                min_samples_leaf=min_leaf,
                class_weight=None,
                random_state=cfg.random_state,
            )
            pipe.fit(X_train, y_train)
            tr_prob = pipe.predict_proba(X_train)[:, 1]
            va_prob = pipe.predict_proba(X_val)[:, 1]
            tr_m = compute_binary_metrics(y_train, tr_prob, threshold=cfg.decision_threshold)
            va_m = compute_binary_metrics(y_val, va_prob, threshold=cfg.decision_threshold)

            tree_search_results.append(
                {
                    "max_depth": max_depth,
                    "min_samples_leaf": min_leaf,
                    "train_metrics": tr_m,
                    "val_metrics": va_m,
                }
            )
            score_key = (va_m["brier_score"], -(va_m["auroc"] or 0.0))
            if score_key < best_tree_score:
                best_tree_score = score_key
                best_tree_pipe = pipe
                best_tree_params = {"max_depth": max_depth, "min_samples_leaf": min_leaf}
                best_tree_val_metrics = va_m
                best_tree_train_metrics = tr_m

    assert best_tree_pipe is not None

    lr_auroc = best_lr_val_metrics["auroc"] or 0.0
    tree_auroc = best_tree_val_metrics["auroc"] or 0.0
    challenger_adopted = bool(
        (tree_auroc >= lr_auroc + cfg.challenger_min_auroc_gain)
        and (best_tree_val_metrics["brier_score"] <= best_lr_val_metrics["brier_score"])
    )

    if challenger_adopted:
        selected_name = "DecisionTreeChallenger"
        selected_pipe = best_tree_pipe
        selected_params = best_tree_params
        selected_tr_m = best_tree_train_metrics
        selected_va_m = best_tree_val_metrics
    else:
        selected_name = "LogisticRegression"
        selected_pipe = best_lr_pipe
        selected_params = best_lr_params
        selected_tr_m = best_lr_train_metrics
        selected_va_m = best_lr_val_metrics

    leaderboard = [
        {"model": "Majority baseline", "train": maj_tr_m, "val": maj_va_m},
        {"model": "Recent miss-rate baseline", "train": rec_tr_m, "val": rec_va_m},
        {"model": "Rules baseline", "train": rul_tr_m, "val": rul_va_m},
        {
            "model": f"Logistic Regression (C={best_lr_params['C']}, class_weight={best_lr_params['class_weight']})",
            "train": best_lr_train_metrics,
            "val": best_lr_val_metrics,
        },
        {
            "model": (
                f"Decision Tree challenger (depth={best_tree_params['max_depth']}, "
                f"min_leaf={best_tree_params['min_samples_leaf']})"
            ),
            "train": best_tree_train_metrics,
            "val": best_tree_val_metrics,
        },
    ]
    if best_balanced_lr_entry is not None and best_lr_params.get("class_weight") != "balanced":
        leaderboard.append(
            {
                "model": (
                    f"Logistic Regression balanced (C={best_balanced_lr_entry['C']}, "
                    "class_weight=balanced)"
                ),
                "train": best_balanced_lr_entry["train_metrics"],
                "val": best_balanced_lr_entry["val_metrics"],
            }
        )

    diagnostics = {
        "config": asdict(cfg),
        "selected_model": selected_name,
        "challenger_adopted": challenger_adopted,
        "lr_generalization": assess_generalization_fit(
            best_lr_train_metrics, best_lr_val_metrics, maj_va_m
        ),
        "tree_generalization": assess_generalization_fit(
            best_tree_train_metrics, best_tree_val_metrics, maj_va_m
        ),
        "selected_generalization": assess_generalization_fit(
            selected_tr_m, selected_va_m, maj_va_m
        ),
    }

    return TrainingSelectionResult(
        selected_model_name=selected_name,
        selected_pipeline=selected_pipe,
        selected_params=selected_params,
        logistic_regression_pipeline=best_lr_pipe,
        logistic_regression_params=best_lr_params,
        challenger_tree_pipeline=best_tree_pipe,
        challenger_tree_params=best_tree_params,
        challenger_adopted=challenger_adopted,
        validation_leaderboard=leaderboard,
        lr_search_results=lr_search_results,
        tree_search_results=tree_search_results,
        diagnostics=diagnostics,
        top_lr_feature_effects=extract_feature_effects(best_lr_pipe)[:15],
    )
