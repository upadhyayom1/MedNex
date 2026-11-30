# Missed-Dose Model Calibration & Evaluation Report

> **Provenance & Validity Note:** Dataset provenance is **unknown / unverified**. The raw CSV lacks an explicit `asOf` forecast timestamp, and 215 rows contain `time_since_last_dose < 0` (coerced to `NaN` during feature transformation). These metrics evaluate generalization on this dataset only and **do not** establish clinical validity or real-world pre-dose lead time.

## Evaluation Protocol
- **Hyperparameters, calibration, and alert thresholds** were selected strictly on validation splits.
- **Held-out test splits** were evaluated once after locking model, calibrator, and thresholds.
- **History-length stratification note:** Because the CSV lacks an explicit `history_count` column, stratification uses missing-history completeness (`complete_history_0_missing` vs `partial_history_1_to_4_missing` vs `cold_start_all_5_missing`).
- **Early-alert lead-time note:** Lead time before `scheduled_datetime` (e.g., 3-hour horizon in `ADYA.md`) cannot be empirically verified from the CSV due to missing `asOf` timestamps.

## Scenario A — Chronological Future Predictions (Known Users)

### Validation-Only Calibration Selection
- **Selected calibration method:** `isotonic`
- **Selected risk-band thresholds:** `LOW < 0.35`, `MODERATE [0.35, 0.45)`, `HIGH >= 0.45`

| Method (5-fold CV on Validation) | Brier Score | ECE | Log Loss |
|---|---:|---:|---:|
| `none` | 0.188626 | 0.019182 | 0.557704 |
| `sigmoid` | 0.188571 | 0.020017 | 0.556985 |
| `isotonic` | 0.188161 | 0.003158 | 0.555972 |

### Held-Out Test Model Comparison (Alert Threshold = 0.45)

| Model | AUROC | PR-AUC | Brier Score | ECE | Precision | Recall | F1 | False Alerts / Ranger-Week |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Majority baseline | 0.500000 | 0.335518 | 0.222946 | 0.000928 | 0.0000 | 0.0000 | 0.0000 | 0.000 |
| Recent miss-rate baseline | 0.739245 | 0.562002 | 0.188800 | 0.018958 | 0.5696 | 0.5078 | 0.5369 | 2.612 |
| Rules baseline | 0.726887 | 0.549894 | 0.196810 | 0.048340 | 0.5380 | 0.5671 | 0.5522 | 3.316 |
| Logistic Regression (raw) | 0.739267 | 0.559316 | 0.189004 | 0.020364 | 0.5776 | 0.4836 | 0.5264 | 2.408 |
| Logistic Regression (calibrated: isotonic) | 0.738985 | 0.554575 | 0.188629 | 0.008102 | 0.5715 | 0.4973 | 0.5318 | 2.538 |
| Decision Tree challenger | 0.737038 | 0.550999 | 0.188579 | 0.008012 | 0.5877 | 0.4546 | 0.5127 | 2.171 |

### Held-Out Test Calibration & Confusion Matrix
- **Raw Test:** Brier = `0.189004`, ECE = `0.020364`
- **Calibrated Test (`isotonic`):** Brier = `0.188629`, ECE = `0.008102`
- **Confusion Matrix @ 0.45:** TN=`13006`, FP=`3016`, FN=`4067`, TP=`4023` (Alert rate: `29.19%`, False alerts/Ranger-week: `2.538`)

![Calibration Curve](figures/scenario_a_calibration.png)
![Confusion Matrix](figures/scenario_a_confusion_matrix.png)

### Threshold Trade-off on Held-Out Test (Calibrated Model)

| Threshold | Alert Rate | Precision | Recall | F1 | False Alerts / Ranger-Week |
|---:|---:|---:|---:|---:|---:|
| 0.35 | 40.44% | 0.5244 | 0.6321 | 0.5733 | 3.903 |
| 0.40 | 35.51% | 0.5447 | 0.5765 | 0.5601 | 3.281 |
| 0.45 | 29.19% | 0.5715 | 0.4973 | 0.5318 | 2.538 |
| 0.50 | 21.18% | 0.6148 | 0.3880 | 0.4758 | 1.655 |
| 0.55 | 17.36% | 0.6281 | 0.3251 | 0.4284 | 1.310 |
| 0.60 | 15.95% | 0.6337 | 0.3014 | 0.4085 | 1.186 |
| 0.65 | 2.55% | 0.6688 | 0.0509 | 0.0946 | 0.172 |
| 0.70 | 1.74% | 0.6730 | 0.0349 | 0.0663 | 0.115 |

### Risk-Band Empirical Outcomes on Held-Out Test

| Risk Band | Count | Share | Empirical Miss Rate |
|---|---:|---:|---:|
| `LOW` | 14,360 | 59.56% | 20.72% |
| `MODERATE` | 2,713 | 11.25% | 40.21% |
| `HIGH` | 7,039 | 29.19% | 57.15% |
| `INSUFFICIENT_DATA` | 0 | 0.00% | N/A |

### Stratified Test Performance — History Completeness (Proxy for History Length)

| History Group | Samples | Positive Rate | AUROC | PR-AUC | Brier | Precision | Recall |
|---|---:|---:|---:|---:|---:|---:|---:|
| `complete_history_0_missing` | 24,068 | 33.53% | 0.7393 | 0.5553 | 0.1885 | 0.5721 | 0.4972 |
| `partial_history_1_to_4_missing` | 44 | 43.18% | 0.4579 | 0.4144 | 0.2720 | 0.4000 | 0.5263 |

### Stratified Test Performance — Time of Day

| Time of Day | Samples | Positive Rate | AUROC | PR-AUC | Brier | Precision | Recall |
|---|---:|---:|---:|---:|---:|---:|---:|
| `afternoon` | 1,824 | 32.02% | 0.7480 | 0.5603 | 0.1824 | 0.5655 | 0.5171 |
| `evening` | 5,760 | 34.44% | 0.7347 | 0.5540 | 0.1921 | 0.5749 | 0.5202 |
| `morning` | 14,704 | 33.58% | 0.7387 | 0.5571 | 0.1885 | 0.5756 | 0.4893 |
| `night` | 1,824 | 32.02% | 0.7448 | 0.5359 | 0.1847 | 0.5322 | 0.4675 |

## Scenario B — Generalization to Unseen Users

### Validation-Only Calibration Selection
- **Selected calibration method:** `none`
- **Selected risk-band thresholds:** `LOW < 0.35`, `MODERATE [0.35, 0.40)`, `HIGH >= 0.40`

| Method (5-fold CV on Validation) | Brier Score | ECE | Log Loss |
|---|---:|---:|---:|
| `none` | 0.191445 | 0.015417 | 0.564868 |
| `sigmoid` | 0.191441 | 0.016638 | 0.564886 |
| `isotonic` | 0.191384 | 0.003592 | 0.564495 |

### Held-Out Test Model Comparison (Alert Threshold = 0.40)

| Model | AUROC | PR-AUC | Brier Score | ECE | Precision | Recall | F1 | False Alerts / Ranger-Week |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Majority baseline | 0.500000 | 0.334683 | 0.222678 | 0.002804 | 0.0000 | 0.0000 | 0.0000 | 0.000 |
| Recent miss-rate baseline | 0.743080 | 0.548353 | 0.189589 | 0.029120 | 0.5328 | 0.6443 | 0.5833 | 3.359 |
| Rules baseline | 0.733776 | 0.549320 | 0.194995 | 0.047479 | 0.5234 | 0.6274 | 0.5707 | 3.397 |
| Logistic Regression (raw) | 0.745518 | 0.558292 | 0.187311 | 0.022026 | 0.5520 | 0.5894 | 0.5701 | 2.844 |
| Logistic Regression (calibrated: none) | 0.745518 | 0.558292 | 0.187311 | 0.022026 | 0.5520 | 0.5894 | 0.5701 | 2.844 |
| Decision Tree challenger | 0.744149 | 0.548770 | 0.187034 | 0.011740 | 0.5544 | 0.5658 | 0.5600 | 2.705 |

### Held-Out Test Calibration & Confusion Matrix
- **Raw Test:** Brier = `0.187311`, ECE = `0.022026`
- **Calibrated Test (`none`):** Brier = `0.187311`, ECE = `0.022026`
- **Confusion Matrix @ 0.40:** TN=`10110`, FP=`3203`, FN=`2750`, TP=`3947` (Alert rate: `35.73%`, False alerts/Ranger-week: `2.844`)

![Calibration Curve](figures/scenario_b_calibration.png)
![Confusion Matrix](figures/scenario_b_confusion_matrix.png)

### Threshold Trade-off on Held-Out Test (Calibrated Model)

| Threshold | Alert Rate | Precision | Recall | F1 | False Alerts / Ranger-Week |
|---:|---:|---:|---:|---:|---:|
| 0.35 | 42.76% | 0.5258 | 0.6718 | 0.5899 | 3.602 |
| 0.40 | 35.73% | 0.5520 | 0.5894 | 0.5701 | 2.844 |
| 0.45 | 29.54% | 0.5733 | 0.5060 | 0.5376 | 2.239 |
| 0.50 | 23.50% | 0.5932 | 0.4165 | 0.4893 | 1.699 |
| 0.55 | 17.13% | 0.6164 | 0.3155 | 0.4174 | 1.168 |
| 0.60 | 11.81% | 0.6358 | 0.2244 | 0.3318 | 0.765 |
| 0.65 | 7.02% | 0.6503 | 0.1363 | 0.2254 | 0.436 |
| 0.70 | 3.05% | 0.6563 | 0.0599 | 0.1097 | 0.186 |

### Risk-Band Empirical Outcomes on Held-Out Test

| Risk Band | Count | Share | Empirical Miss Rate |
|---|---:|---:|---:|
| `LOW` | 11,301 | 56.48% | 19.01% |
| `MODERATE` | 1,406 | 7.03% | 39.26% |
| `HIGH` | 7,150 | 35.73% | 55.20% |
| `INSUFFICIENT_DATA` | 153 | 0.76% | 32.68% |

### Stratified Test Performance — History Completeness (Proxy for History Length)

| History Group | Samples | Positive Rate | AUROC | PR-AUC | Brier | Precision | Recall |
|---|---:|---:|---:|---:|---:|---:|---:|
| `cold_start_all_5_missing` | 153 | 32.68% | 0.4108 | 0.2708 | 0.2229 | 0.0000 | 0.0000 |
| `complete_history_0_missing` | 19,221 | 33.59% | 0.7488 | 0.5621 | 0.1867 | 0.5545 | 0.5956 |
| `partial_history_1_to_4_missing` | 636 | 30.03% | 0.6714 | 0.4807 | 0.1969 | 0.4722 | 0.5340 |

### Stratified Test Performance — Time of Day

| Time of Day | Samples | Positive Rate | AUROC | PR-AUC | Brier | Precision | Recall |
|---|---:|---:|---:|---:|---:|---:|---:|
| `afternoon` | 1,005 | 31.94% | 0.8233 | 0.6762 | 0.1547 | 0.6460 | 0.6822 |
| `evening` | 5,155 | 33.70% | 0.7430 | 0.5397 | 0.1892 | 0.5521 | 0.6097 |
| `morning` | 12,845 | 33.50% | 0.7329 | 0.5441 | 0.1910 | 0.5379 | 0.5691 |
| `night` | 1,005 | 33.43% | 0.8095 | 0.6451 | 0.1631 | 0.6471 | 0.6548 |
