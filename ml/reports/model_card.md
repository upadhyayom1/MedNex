# Model Card — Missed-Dose Prediction (`missed-dose-v1.0.0`)

## Model Details
- **Model Version:** `missed-dose-v1.0.0` (candidate artifact)
- **Feature Schema Version:** `missed_dose_features_v1` (24 features: 21 numeric/indicator + 3 categorical)
- **Risk Threshold Config Version:** `missed-dose-thresholds-v1`
- **Model Family:** `LogisticRegression` (`C=10.0`, `class_weight=None`, `solver="lbfgs"`) inside a scikit-learn `ColumnTransformer` (`SimpleImputer` + `StandardScaler` + `OneHotEncoder(handle_unknown="ignore")`), wrapped with validation-fitted `ProbabilityCalibrator`.
- **Approval Status:** **`PENDING_REVIEW`** (Artifacts are never auto-promoted; `ModelRegistry` falls back to `DeterministicRulesBaseline` until an administrator explicitly approves a versioned artifact.)
- **Clinical Validation Status:** **Not clinically validated.**

## Intended Use
- **Primary use:** Estimate the pre-dose probability `P(dose occurrence will be marked MISSED | information available at prediction time)` for an eligible scheduled medication dose inside Ranger Med-Core, enabling the Express backend to decide whether to deliver an early reminder.
- **Intended users / callers:** Express backend via the Python FastAPI intelligence service (`PredictionService`). End users never receive raw diagnostic claims.

## Out-of-Scope Uses
- **Do not** use this model to diagnose a medical condition or assess disease severity.
- **Do not** recommend starting, stopping, skipping, or changing medication dosages.
- **Do not** present any predicted probability as a certainty.
- **Do not** deploy in real clinical care without prospective, consented, real-world `asOf`-verified data and clinician/operational review.

## Training Dataset Characteristics
- **Source:** `ml/data/raw/missed_dose.csv` (copied unchanged from `docs/datsets/missed_dose.csv`)
- **Provenance:** **Unknown / Unverified.** Must not be treated as real-world clinical evidence.
- **Size & Coverage:** 127,140 rows × 19 raw columns; 500 unique `user_id`s; 3 unique `medication_id`s (`M01`, `M02`, `M03`); scheduled dates `2026-01-01` to `2026-03-31` (90 days).
- **Target balance:** `target_missed_next_dose = 1` in 42,789 rows (`33.66%`); `0` in 84,351 rows (`66.34%`).
- **Known data-quality issues:**
  - Lacks an explicit `asOf` prediction timestamp column.
  - 215 rows contain negative `time_since_last_dose` (min `-2.93`), indicating a prior delayed dose taken after the next `scheduled_datetime` (coerced to `NaN` with missingness indicator during feature transformation).
  - Missing values occur in 5 historical columns, concentrated in cold-start / early-history rows (all 919 first `(user_id, medication_id)` rows).

## Feature Schema (`missed_dose_features_v1`)
- **Included (24 features):**
  - *Time pattern & schedule context (8):* `scheduled_hour`, `scheduled_minute`, `hour_sin`, `hour_cos`, `is_weekend`, `time_of_day`, `day_of_week`, `dose_frequency`.
  - *Historical adherence & reminders (9, flagged `UNVERIFIED_PRE_DOSE_AS_OF` / `UNVERIFIED_POST_SCHEDULE_OBSERVED` in raw CSV):* `previous_adherence`, `missed_doses_last_7d`, `missed_doses_last_30d`, `recent_missed_streak`, `adherence_trend_7d_vs_30d`, `snoozes_last_7d`, `previous_dose_delay_avg`, `time_since_last_dose`, `reminder_response_rate`.
  - *Data quality indicators (7):* per-column `*_missing` flags for the 5 nullable historical columns, `missing_history_feature_count`, `has_any_missing_history`.
- **Excluded:** `user_id`, `medication_id`, `day_index`, `target_missed_next_dose`, and raw timestamp strings (`scheduled_datetime`, `scheduled_time`).
- **Unavailable conceptual features (16):** Explicit `eligible_doses_*` / `taken_doses_*` counts, smoothed adherence rates, `same_hour_historical_miss_rate`, `same_weekday_historical_miss_rate`, `reminder_response_latency`, `push_available`, `capsule_schedule_age_days`, `schedule_recently_changed`, `doses_scheduled_today`, `minutes_until_due`, `historical_eligible_occurrence_count`, and `days_of_observation`.

## Evaluation Methodology
- **Scenario A (Chronological Future Predictions for Known Users):** Calendar-date split (`train <= 2026-02-28`: 80,423 rows; `val 2026-03-01..2026-03-15`: 22,605 rows; `test >= 2026-03-16`: 24,112 rows).
- **Scenario B (Unseen Users):** Disjoint `user_id` split (`random_state=42`; 325 train users / 83,867 rows; disjoint val & test users).
- **Discipline:** All imputers, scalers, encoders, hyperparameters, calibration methods, and alert thresholds were fitted/selected using training and validation splits only. Held-out test sets were evaluated once in `training/evaluate.py`.

## Held-Out Test Evaluation Results

### Scenario A (Chronological Test, `n = 24,112`, calibration = `isotonic`, alert threshold = `0.45`)
| Model | AUROC | PR-AUC | Brier | ECE | Precision | Recall | F1 | False Alerts / Ranger-Week |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Majority baseline | 0.5000 | 0.3355 | 0.2229 | 0.0009 | 0.0000 | 0.0000 | 0.0000 | 0.000 |
| Recent miss-rate baseline | 0.7392 | 0.5620 | 0.1888 | 0.0190 | 0.5696 | 0.5078 | 0.5369 | 2.612 |
| Rules baseline | 0.7269 | 0.5499 | 0.1968 | 0.0483 | 0.5380 | 0.5671 | 0.5522 | 3.316 |
| Logistic Regression (raw) | 0.7393 | 0.5593 | 0.1890 | 0.0204 | 0.5776 | 0.4836 | 0.5264 | 2.408 |
| **Logistic Regression (calibrated)** | **0.7390** | **0.5546** | **0.1886** | **0.0081** | **0.5715** | **0.4973** | **0.5318** | **2.538** |
| Decision Tree challenger | 0.7370 | 0.5510 | 0.1886 | 0.0080 | 0.5877 | 0.4546 | 0.5127 | 2.171 |

### Scenario B (Unseen Users Test, `n = 20,010`, calibration = `none`, alert threshold = `0.40`)
| Model | AUROC | PR-AUC | Brier | ECE | Precision | Recall | F1 | False Alerts / Ranger-Week |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Majority baseline | 0.5000 | 0.3347 | 0.2227 | 0.0028 | 0.0000 | 0.0000 | 0.0000 | 0.000 |
| Recent miss-rate baseline | 0.7431 | 0.5484 | 0.1896 | 0.0291 | 0.5328 | 0.6443 | 0.5833 | 3.359 |
| Rules baseline | 0.7338 | 0.5493 | 0.1950 | 0.0475 | 0.5234 | 0.6274 | 0.5707 | 3.397 |
| **Logistic Regression** | **0.7455** | **0.5583** | **0.1873** | **0.0220** | **0.5520** | **0.5894** | **0.5701** | **2.844** |
| Decision Tree challenger | 0.7441 | 0.5488 | 0.1870 | 0.0117 | 0.5544 | 0.5658 | 0.5600 | 2.705 |

## Limitations, Biases & Generalization Concerns
1. **Unverified pre-dose `asOf` horizon:** Because the source CSV has no `asOf` timestamp, historical aggregates cannot be proved free of sub-horizon leakage (e.g., events occurring between `dueAt - 3h` and `dueAt`). Real production Express exports must enforce strict `finalized_at <= asOf` filtering (verified via `compute_strict_as_of_rolling_metrics`).
2. **Cold-start degradation:** On Scenario B unseen-user test rows missing all 5 historical features (`n = 153`), the ML model achieved AUROC `0.4108`. Cold-start / insufficient-history inputs must therefore always route to `INSUFFICIENT_DATA` via `PredictionService` and `DeterministicRulesBaseline`.
3. **Feature concentration:** `previous_adherence` carries the largest Logistic Regression coefficient (`-0.7518`), so model discrimination heavily tracks historical adherence rate.
4. **Domain shift & population scope:** Only 3 medication IDs (`M01`–`M03`) and 90 calendar days (`Jan–Mar 2026`) are represented; real-world adherence patterns, holidays, and diverse regimens may shift probability calibration over time.
5. **No direct database access:** This ML package is stateless and contains zero database connections; monitoring calibration over matured real outcomes must happen post-integration.
