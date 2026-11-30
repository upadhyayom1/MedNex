# Missed-Dose Prediction ML System (`ml/`)

Reproducible machine-learning pipeline, cold-start baseline, calibration suite, artifact registry, and stateless inference engine for **Ranger Med-Core** (`docs/ADYA.md`, PS 11).

---

## 1. What Missed-Dose Prediction Is
Missed-dose prediction estimates the probability that a scheduled future medication dose occurrence will end up marked `MISSED` **before** its scheduled due time (e.g., at a 3-hour pre-dose forecast horizon `asOf = dueAt - 3h`).

## 2. Why This Feature Exists in Ranger Med-Core
Within Ranger Med-Core, the Express backend manages dose schedules, reminders, consent, and notifications. By requesting a pre-dose miss-risk estimate from the Python FastAPI intelligence service, Express can issue timely, targeted reminders for higher-risk doses while avoiding unnecessary notification fatigue on low-risk doses and avoiding misleading alerts for cold-start users.

## 3. What the Model Predicts
- **Target (`target_missed_next_dose`):** Binary finalized outcome (`1` = missed, `0` = taken / not missed).
- **Model Output:** A calibrated probability in `[0, 1]` representing:
  $$P(\text{dose occurrence will be marked MISSED} \mid \text{information available at prediction time})$$
  alongside a mapped `riskBand` (`LOW`, `MODERATE`, `HIGH`, or `INSUFFICIENT_DATA`) and up to 3 interpretable contributing factors.
- **Medical boundary:** The model does **not** diagnose conditions, recommend dose adjustments, or present predictions as certainties.

## 4. Dataset Columns (`ml/data/raw/missed_dose.csv`)
Source dataset: 127,140 rows × 19 columns, 500 users, 3 medication IDs (`M01`–`M03`), `2026-01-01` to `2026-03-31`, positive rate `33.66%`. Dataset provenance is **unknown / unverified** (do not assume real-world clinical validity). See [reports/dataset_report.md](reports/dataset_report.md).

| Column | Meaning & Pipeline Treatment |
|---|---|
| `user_id` | Pseudonymous user ID. Used only for grouped splits; **excluded** from model inputs. |
| `medication_id` | Medication ID (`M01`–`M03`). **Excluded** from model inputs by default. |
| `scheduled_datetime` | Scheduled timestamp (`YYYY-MM-DD HH:MM:SS`). Used for chronological sorting and time derivation; raw string **excluded**. |
| `scheduled_time` | Clock time (`HH:MM:SS`). Parsed into hour/minute and cyclical `hour_sin`/`hour_cos`; raw string **excluded**. |
| `time_of_day` | Categorical bucket (`morning`, `afternoon`, `evening`, `night`). Included. |
| `day_of_week` | Weekday name (`Monday`..`Sunday`). Included. |
| `day_index` | Integer day `1..90` (exact 1:1 map to calendar date). **Excluded** to prevent calendar memorization/drift. |
| `dose_frequency` | Categorical (`Once daily`, `Twice daily`, `Thrice daily`). Included. |
| `previous_adherence` | Nullable historical adherence rate `[0, 1]`. Included (`UNVERIFIED_PRE_DOSE_AS_OF`). |
| `missed_doses_last_7d` | Count of missed doses in prior 7 days. Included (`UNVERIFIED_PRE_DOSE_AS_OF`). |
| `missed_doses_last_30d` | Count of missed doses in prior 30 days. Included (`UNVERIFIED_PRE_DOSE_AS_OF`). |
| `snoozes_last_7d` | Snoozes in prior 7 days. Included (`UNVERIFIED_PRE_DOSE_AS_OF`). |
| `previous_dose_delay_avg` | Nullable average prior delay (minutes). Included (`UNVERIFIED_PRE_DOSE_AS_OF`). |
| `time_since_last_dose` | Nullable hours since prior dose. 215 rows `< 0` indicate delayed prior doses taken after `scheduled_datetime` (`UNVERIFIED_POST_SCHEDULE_OBSERVED`). |
| `reminder_response_rate` | Nullable reminder response rate `[0, 1]`. Included (`UNVERIFIED_PRE_DOSE_AS_OF`). |
| `is_weekend` | Binary weekend indicator (`0`/`1`). Included. |
| `recent_missed_streak` | Consecutive missed doses prior to row. Included (`UNVERIFIED_PRE_DOSE_AS_OF`). |
| `adherence_trend_7d_vs_30d` | Nullable 7d vs 30d adherence delta `[-1, 1]`. Included (`UNVERIFIED_PRE_DOSE_AS_OF`). |
| `target_missed_next_dose` | Binary target (`0`/`1`). **Excluded** from feature matrices. |

## 5. Features Used (`missed_dose_features_v1`)
Defined centrally in [src/features.py](src/features.py) (24 features: 21 numeric/indicators + 3 categoricals):
- **Time pattern (7):** `scheduled_hour`, `scheduled_minute`, `hour_sin`, `hour_cos`, `is_weekend`, `time_of_day`, `day_of_week`.
- **Schedule context (2):** `dose_frequency`, `time_since_last_dose`.
- **Recent adherence (5):** `previous_adherence`, `missed_doses_last_7d`, `missed_doses_last_30d`, `recent_missed_streak`, `adherence_trend_7d_vs_30d`.
- **Reminder pattern (3):** `snoozes_last_7d`, `previous_dose_delay_avg`, `reminder_response_rate`.
- **Data quality (7):** `previous_adherence_missing`, `previous_dose_delay_avg_missing`, `time_since_last_dose_missing`, `reminder_response_rate_missing`, `adherence_trend_7d_vs_30d_missing`, `missing_history_feature_count`, `has_any_missing_history`.

## 6. Unavailable Conceptual Features
Documented in `UNAVAILABLE_FEATURES_V1` inside [src/features.py](src/features.py) (never fabricated):
- `eligible_doses_last_7d`, `taken_doses_last_7d`, `eligible_doses_last_30d`, `taken_doses_last_30d`, `smoothed_adherence_7d`, `smoothed_adherence_30d` (no explicit eligible/taken counts in CSV).
- `same_hour_historical_miss_rate`, `same_weekday_historical_miss_rate` (cannot verify strictly-before-`asOf` finalization in CSV or compute in single-row inference).
- `reminder_response_latency`, `push_available` (absent from CSV).
- `capsule_schedule_age_days`, `schedule_recently_changed`, `doses_scheduled_today`, `minutes_until_due` (absent from CSV / no `asOf` timestamp).
- `historical_eligible_occurrence_count`, `days_of_observation` (unavailable in single-row CSV schema).

## 7. Data Cleaning and Preprocessing
- Raw CSV `ml/data/raw/missed_dose.csv` is never modified.
- Negative `time_since_last_dose` values (215 rows in raw CSV) are rejected under strict inference (`negative_elapsed_policy="reject"`) and coerced to `NaN` with missingness indicators during offline dataset building (`negative_elapsed_policy="coerce_nan"`).
- Rows with missing historical features are **not** deleted; missingness is preserved via indicator features and imputed inside the scikit-learn `ColumnTransformer` (`SimpleImputer(strategy="median")` + `StandardScaler()` for numerics; `SimpleImputer(strategy="most_frequent")` + `OneHotEncoder(handle_unknown="ignore")` for categoricals) fitted **strictly on training splits**.

## 8. How Leakage Is Prevented
- `user_id`, `medication_id`, `day_index`, and `target_missed_next_dose` are strictly excluded from `MODEL_FEATURE_COLUMNS_V1`.
- Training and inference share the exact `transform_features` / `transform_record` implementation.
- `compute_strict_as_of_rolling_metrics` and `validate_prediction_timestamps` enforce `finalized_at <= min(as_of_datetime, scheduled_datetime)` for timestamped event logs.
- **Honest CSV limitation:** `audit_dataset_as_of_validity` explicitly flags `as_of_timestamp_present = False` and `can_prove_leakage_free = False` on the supplied CSV because it lacks an `asOf` column and contains negative `time_since_last_dose` values.

## 9. How the Dataset Is Split
Implemented in [training/split.py](training/split.py) with `verify_split_integrity`:
- **Scenario A (Chronological future predictions for known users):** `train <= 2026-02-28` (80,423 rows), `val 2026-03-01..2026-03-15` (22,605 rows), `test >= 2026-03-16` (24,112 rows). Strict non-overlapping timestamps (`max(train) < min(val) <= max(val) < min(test)`).
- **Scenario B (Unseen users):** Disjoint `user_id` grouping (`random_state=42`; 325 train users / 83,867 rows, disjoint val/test users).
- Held-out test splits are never used for preprocessing, hyperparameter tuning, calibration fitting, or threshold selection.

## 10. Why Logistic Regression Was Selected
- Interpretable coefficients enabling top-3 non-causal factor explanations (`ExplanationService`).
- Well-behaved probabilistic outputs and fast inference suitable for FastAPI.
- Outperformed or matched the constrained `DecisionTreeClassifier` challenger on validation AUROC without overfitting (`challenger_adopted = False` in both scenarios).

## 11. Baselines Compared
Implemented in [src/baseline.py](src/baseline.py):
1. **Majority baseline (`MajorityClassBaseline`):** Predicts training prevalence.
2. **Recent miss-rate baseline (`RecentMissRateBaseline`):** Deterministic `1 - previous_adherence`.
3. **Deterministic rules baseline (`DeterministicRulesBaseline`):** Configurable cold-start (`INSUFFICIENT_DATA` when history is missing or `< min_history_count`) and weighted heuristic rules with time-pattern evidence gating (`min_time_pattern_evidence=5`).

## 12. Overfitting and Underfitting Evaluation
Tracked in `assess_generalization_fit` ([src/model.py](src/model.py)):
- Train-vs-validation AUROC gap: `-0.0171` (Scenario A) and `-0.0002` (Scenario B), showing no overfitting.
- Both `class_weight=None` and `class_weight="balanced"` were evaluated on validation data: `class_weight="balanced"` left AUROC virtually unchanged (`0.7424` vs `0.7423`) while degrading uncalibrated Brier score (`0.210` vs `0.189`), so `class_weight=None` was selected.
- Cold-start rows (`cold_start_all_5_missing`) achieved AUROC `0.4108` on Scenario B test, validating the `INSUFFICIENT_DATA` baseline routing rule.

## 13. Probability Calibration
Implemented in [src/calibration.py](src/calibration.py) and [training/calibrate.py](training/calibrate.py):
- Compares `"none"`, `"sigmoid"` (Platt scaling), and `"isotonic"` (guarded by `min_isotonic_samples=1000`) via 5-fold stratified CV **inside the validation set**, then fits the winning calibrator on full validation data.
- On Scenario A, `isotonic` improved test ECE from `0.0204` to `0.0081` (Brier `0.1890` -> `0.1886`). On Scenario B, raw probabilities were already well calibrated (`none` retained, Brier `0.1873`, ECE `0.0220`).

## 14. Risk Bands & Operational Thresholds
`RiskBandMapper` (`missed-dose-thresholds-v1`) maps calibrated probabilities to `LOW`, `MODERATE`, `HIGH`, or `INSUFFICIENT_DATA`.
- Thresholds are selected on validation data using precision, recall, F1, alert rate, and **false alerts per Ranger-week** (`false_positives / ranger_weeks`).
- Scenario A selected `MODERATE >= 0.35`, `HIGH >= 0.45` (Test precision `57.15%`, recall `49.73%`, `2.538` false alerts/Ranger-week). Full results and plots are in [reports/model_evaluation.md](reports/model_evaluation.md) and [reports/model_card.md](reports/model_card.md).

## 15. How to Train the Model
Run from the repository root (`MedNex/`):
```powershell
python ml/training/inspect_data.py
python ml/training/build_dataset.py
python ml/training/train.py
```

## 16. How to Evaluate & Calibrate the Model
```powershell
python ml/training/evaluate.py
```
Outputs are written to [reports/model_evaluation.md](reports/model_evaluation.md) and `ml/reports/figures/`.

## 17. How to Run Tests
```powershell
python -m pytest ml/tests -v
```

## 18. How to Use the Inference Module
```python
from pathlib import Path
import sys

sys.path.insert(0, str(Path("ml").resolve()))
from src.prediction import PredictionService
from src.registry import ModelRegistry

service = PredictionService(registry=ModelRegistry())
result = service.predict_one({
    "occurrenceId": "occ-123",
    "scheduled_datetime": "2026-03-20 08:30:00",
    "scheduled_time": "08:30:00",
    "time_of_day": "morning",
    "day_of_week": "Friday",
    "dose_frequency": "Twice daily",
    "previous_adherence": 0.65,
    "missed_doses_last_7d": 3,
    "missed_doses_last_30d": 8,
    "snoozes_last_7d": 4,
    "previous_dose_delay_avg": 30.0,
    "time_since_last_dose": 12.0,
    "reminder_response_rate": 0.75,
    "is_weekend": 0,
    "recent_missed_streak": 1,
    "adherence_trend_7d_vs_30d": -0.05,
})
```
- Also supports `service.predict_batch(records)` (max 100 items, preserving order and returning per-item `VALIDATION_ERROR` entries on partial failures) and `service.explain(record)`.
- If no artifact is approved, `PredictionService` automatically falls back to `DeterministicRulesBaseline` (`predictionSource = "BASELINE"`).

## 19. How to Export, Approve, Load, and Roll Back Artifacts
```powershell
# Export immutable candidate (defaults to approval_status="PENDING_REVIEW")
python ml/training/export.py --version missed-dose-v1.0.0 --scenario scenario_a
```
In Python (after reviewing `ml/artifacts/missed-dose-v1.0.0/manifest.json` and `ml/reports/model_card.md`):
```python
registry = ModelRegistry()
registry.approve_version("missed-dose-v1.0.0", set_active=True)  # verifies SHA-256 + schema
registry.rollback("missed-dose-v1.0.0")  # switch active_version to any prior approved version
```
`ModelRegistry` verifies `approval_status == "APPROVED"`, `feature_schema_version == "missed_dose_features_v1"`, and SHA-256 checksum before loading `model.joblib`.

## 20. Known Limitations & Express / FastAPI Integration Boundary
- **Known limitations:** Unknown dataset provenance; missing `asOf` timestamps in CSV; 215 negative `time_since_last_dose` rows; no `history_count` or `same_hour_observations` columns in CSV; not clinically validated.
- **Zero database dependency:** `ml/` has no dependency on Neon PostgreSQL, Prisma, Redis, or user accounts.
- **Integration boundary (`docs/ADYA.md`):**
  - **Express backend** authenticates the user, enforces consent, queries Neon PostgreSQL to aggregate strictly pre-`asOf` historical dose features, calls FastAPI `/internal/v1/predictions/missed-dose` (or `/batch`), and owns notification delivery and storage.
  - **FastAPI service** authenticates `X-Service-Token`, validates the pseudonymous payload with Pydantic, delegates to `PredictionService` (`ml/src/prediction.py`), and returns `{ occurrenceId, missProbability, riskBand, factors, predictionSource, modelVersion, featureSchemaVersion, generatedAt, expiresAt }`.
