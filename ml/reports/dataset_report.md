# Missed-Dose Dataset Audit Report

## 1. Provenance & Prediction-Time Semantics

- **Source file:** `ml/data/raw/missed_dose.csv` (copied unchanged from `docs/datsets/missed_dose.csv`)
- **Provenance status:** **Unknown / Unverified.** Do not assume this dataset is real-world clinical data.
- **Prediction-time (`asOf`) column present:** **No.** The CSV includes `scheduled_datetime` but no explicit `asOf` or forecast timestamp.
- **Validation status:** `FAIL` (Errors: 1, Warnings: 0)

## 2. Dataset Overview

- **Shape:** 127,140 rows × 19 columns
- **Unique users (`user_id`):** 500
- **Unique medications (`medication_id`):** 3 (M01, M02, M03)
- **Date coverage:** `2026-01-01 07:15:00` to `2026-03-31 22:30:00` (90 calendar days)
- **Full-row duplicates:** 0
- **Composite-key duplicates `(user_id, medication_id, scheduled_datetime)`:** 0

## 3. Target Distribution

- **`target_missed_next_dose = 0` (not missed):** 84,351 (66.34%)
- **`target_missed_next_dose = 1` (missed):** 42,789 (33.66%)

## 4. Column Schema & Missing Values

| Column | Dtype | Missing Count | Missing % | Description |
|---|---|---:|---:|---|
| `user_id` | `object` | 0 | 0.00% | Pseudonymous user identifier (excluded from model features). |
| `medication_id` | `object` | 0 | 0.00% | Medication identifier (excluded from model features by default). |
| `scheduled_datetime` | `object` | 0 | 0.00% | Scheduled dose timestamp (YYYY-MM-DD HH:MM:SS). |
| `scheduled_time` | `object` | 0 | 0.00% | Scheduled clock time. |
| `time_of_day` | `object` | 0 | 0.00% | Coarse time bucket (morning, afternoon, evening, night). |
| `day_of_week` | `object` | 0 | 0.00% | Weekday name. |
| `day_index` | `int64` | 0 | 0.00% | Numeric day index (1..90). |
| `dose_frequency` | `object` | 0 | 0.00% | Prescribed daily frequency (Once/Twice/Thrice daily). |
| `previous_adherence` | `float64` | 919 | 0.72% | Historical adherence rate in [0, 1] (nullable). |
| `missed_doses_last_7d` | `int64` | 0 | 0.00% | Count of missed doses in preceding 7-day window. |
| `missed_doses_last_30d` | `int64` | 0 | 0.00% | Count of missed doses in preceding 30-day window. |
| `snoozes_last_7d` | `int64` | 0 | 0.00% | Count of snoozes in preceding 7-day window. |
| `previous_dose_delay_avg` | `float64` | 1,242 | 0.98% | Historical average dose delay (nullable). |
| `time_since_last_dose` | `float64` | 1,242 | 0.98% | Elapsed time since previous dose (nullable). |
| `reminder_response_rate` | `float64` | 919 | 0.72% | Historical reminder response rate in [0, 1] (nullable). |
| `is_weekend` | `int64` | 0 | 0.00% | Binary weekend indicator (0 or 1). |
| `recent_missed_streak` | `int64` | 0 | 0.00% | Consecutive missed doses count. |
| `adherence_trend_7d_vs_30d` | `float64` | 4,595 | 3.61% | 7-day vs 30-day adherence trend (nullable). |
| `target_missed_next_dose` | `int64` | 0 | 0.00% | Binary target: 1 = missed, 0 = taken/not missed. |

## 5. Missing-Value Investigation

Missing values appear in exactly five historical columns:
- First occurrence per `(user_id, medication_id)` rows: 919
- First occurrence per `user_id` rows: 500
- Missing counts on first `(user_id, medication_id)` row: `{'previous_adherence': 919, 'previous_dose_delay_avg': 919, 'time_since_last_dose': 919, 'reminder_response_rate': 919, 'adherence_trend_7d_vs_30d': 919}`
- Missing counts on first `user_id` row: `{'previous_adherence': 500, 'previous_dose_delay_avg': 500, 'time_since_last_dose': 500, 'reminder_response_rate': 500, 'adherence_trend_7d_vs_30d': 500}`
- Missing counts for `day_index > 7`: `{'previous_adherence': 385, 'previous_dose_delay_avg': 543, 'time_since_last_dose': 543, 'reminder_response_rate': 385, 'adherence_trend_7d_vs_30d': 2455}`

Interpretation: Missingness is concentrated in early-history / cold-start rows (e.g., no prior dose for `time_since_last_dose`/`previous_dose_delay_avg`, or insufficient 7d/30d window for `adherence_trend_7d_vs_30d`). Rows with missing historical values are **not** deleted; they will be handled via training-only imputation and missingness indicators.

## 6. Numeric Feature Distributions

| Feature | Mean | Std | Min | 25% | 50% | 75% | Max |
|---|---:|---:|---:|---:|---:|---:|---:|
| `day_index` | 48.2504 | 24.4677 | 1.0000 | 27.0000 | 48.0000 | 69.0000 | 90.0000 |
| `previous_adherence` | 0.6657 | 0.2158 | 0.0000 | 0.5000 | 0.6833 | 0.8500 | 1.0000 |
| `missed_doses_last_7d` | 4.2051 | 3.5510 | 0.0000 | 1.0000 | 3.0000 | 6.0000 | 20.0000 |
| `missed_doses_last_30d` | 15.8491 | 13.7980 | 0.0000 | 5.0000 | 12.0000 | 23.0000 | 75.0000 |
| `snoozes_last_7d` | 7.0278 | 4.7189 | 0.0000 | 4.0000 | 6.0000 | 10.0000 | 32.0000 |
| `previous_dose_delay_avg` | 55.8538 | 36.2769 | 0.0000 | 29.9300 | 45.8600 | 71.4200 | 475.0000 |
| `time_since_last_dose` | 19.8222 | 16.8938 | -2.9300 | 10.7500 | 12.7000 | 23.7300 | 335.3000 |
| `reminder_response_rate` | 0.8136 | 0.1487 | 0.0000 | 0.7241 | 0.8333 | 0.9333 | 1.0000 |
| `is_weekend` | 0.2879 | 0.4528 | 0.0000 | 0.0000 | 0.0000 | 1.0000 | 1.0000 |
| `recent_missed_streak` | 0.6878 | 1.4214 | 0.0000 | 0.0000 | 0.0000 | 1.0000 | 25.0000 |
| `adherence_trend_7d_vs_30d` | -0.0014 | 0.1107 | -0.6000 | -0.0632 | 0.0000 | 0.0640 | 0.6897 |
| `target_missed_next_dose` | 0.3366 | 0.4725 | 0.0000 | 0.0000 | 0.0000 | 1.0000 | 1.0000 |

## 7. Categorical Feature Distributions

- **`time_of_day`:** `morning`: 77,586 (61.0%), `evening`: 30,360 (23.9%), `afternoon`: 9,597 (7.5%), `night`: 9,597 (7.5%)
- **`day_of_week`:** `Tuesday`: 18,806 (14.8%), `Monday`: 18,684 (14.7%), `Sunday`: 18,436 (14.5%), `Saturday`: 18,170 (14.3%), `Friday`: 17,927 (14.1%), `Thursday`: 17,675 (13.9%), `Wednesday`: 17,442 (13.7%)
- **`dose_frequency`:** `Twice daily`: 60,720 (47.8%), `Once daily`: 37,629 (29.6%), `Thrice daily`: 28,791 (22.6%)
- **`medication_id`:** `M01`: 68,972 (54.2%), `M02`: 45,973 (36.2%), `M03`: 12,195 (9.6%)

## 8. Outlier Investigation (1.5 × IQR Rule)

| Feature | Q1 | Q3 | Lower Fence | Upper Fence | Outlier Count | Outlier % |
|---|---:|---:|---:|---:|---:|---:|
| `day_index` | 27.000 | 69.000 | -36.000 | 132.000 | 0 | 0.00% |
| `previous_adherence` | 0.500 | 0.850 | -0.025 | 1.375 | 0 | 0.00% |
| `missed_doses_last_7d` | 1.000 | 6.000 | -6.500 | 13.500 | 2,193 | 1.72% |
| `missed_doses_last_30d` | 5.000 | 23.000 | -22.000 | 50.000 | 3,191 | 2.51% |
| `snoozes_last_7d` | 4.000 | 10.000 | -5.000 | 19.000 | 2,016 | 1.59% |
| `previous_dose_delay_avg` | 29.930 | 71.420 | -32.305 | 133.655 | 4,407 | 3.50% |
| `time_since_last_dose` | 10.750 | 23.730 | -8.720 | 43.200 | 11,322 | 8.99% |
| `reminder_response_rate` | 0.724 | 0.933 | 0.410 | 1.247 | 1,240 | 0.98% |
| `is_weekend` | 0.000 | 1.000 | -1.500 | 2.500 | 0 | 0.00% |
| `recent_missed_streak` | 0.000 | 1.000 | -1.500 | 2.500 | 10,106 | 7.95% |
| `adherence_trend_7d_vs_30d` | -0.063 | 0.064 | -0.254 | 0.255 | 4,096 | 3.34% |
| `target_missed_next_dose` | 0.000 | 1.000 | -1.500 | 2.500 | 0 | 0.00% |

## 9. Temporal Consistency & Leakage Risk Assessment

- **`day_index` vs calendar date:** Exact 1-to-1 match with `(date - 2026-01-01).days + 1`: `True`. `day_index` is redundant with `scheduled_datetime` and must not be blindly included as a linear numeric feature.
- **Validation temporal checks:** `day_of_week` mismatches = 0, `is_weekend` mismatches = 0, `scheduled_time` mismatches = 0, `missed_doses_last_7d > missed_doses_last_30d` = 0.
- **Empirical `recent_missed_streak` lag check:** Streak resets to 0 after `prev_target == 0`: `100.0000%`; Streak increments by +1 after `prev_target == 1`: `100.0000%`; Rows where `target == 1` and `recent_missed_streak == 0`: `23,407`.

### Critical Leakage & Validity Findings

1. **No explicit `asOf` timestamp:** Because the CSV lacks an `asOf` timestamp (e.g., `scheduled_datetime - 3h`), it is **not possible to prove from the file alone** that `previous_adherence`, `missed_doses_last_7d`, `missed_doses_last_30d`, `snoozes_last_7d`, `previous_dose_delay_avg`, `time_since_last_dose`, `reminder_response_rate`, and `adherence_trend_7d_vs_30d` were computed strictly at `scheduled_datetime - 3h` rather than at `scheduled_datetime` (for example, a dose due 1–2 hours earlier could have finalized or not finalized).
2. **Identifier leakage risk:** `user_id` and `medication_id` must be excluded from default model inputs.
3. **Calendar-index leakage / drift risk:** `day_index` encodes absolute calendar position and should not be used directly.
4. **Preprocessing leakage risk:** All imputers, scalers, and encoders must be fitted on training splits only.

## 11. Validation Errors

- Column 'time_since_last_dose' has 215 values below minimum 0.0.
