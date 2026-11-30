# Clinician Review Package — Symptom Checker Ruleset & Educational Guidance

> **Approval Status:** **DRAFT — NOT CLINICALLY VALIDATED OR APPROVED.**  
> All rules, thresholds, catalog mappings, and educational summaries below require formal review and sign-off by a qualified clinician prior to any real-world clinical deployment.

## 1. Version Inventory
- **Ruleset Version:** `triage-rules-v1` (`ml/src/symptoms/data/red_flag_rules_v1.json`)
- **Symptom Catalog Version:** `symptom-catalog-v1` (`ml/src/symptoms/data/symptom_catalog_v1.json`)
- **Educational KB Version:** `symptom-kb-v1` (`ml/src/symptoms/data/educational_possibilities_v1.json`)

## 2. Urgency Precedence & Uncertainty Policy
- Precedence: `EMERGENCY > URGENT > ROUTINE > SELF_CARE`
- Separate outcome: `UNCERTAIN` (returned whenever symptom inputs are empty, unsupported, missing duration, contradictory, or unconsented — unless an `EMERGENCY` or `URGENT` red flag has already fired, in which case escalation always wins).

## 3. Draft Red-Flag Rules (`triage-rules-v1`)

| Rule ID | Priority | Urgency | Trigger Condition | Guidance Summary |
|---|---:|---|---|---|
| `RF_CHEST_PAIN_WITH_DYSPNEA` | 100 | `EMERGENCY` | `SYM_CHEST_PAIN` AND `SYM_BREATHING_DIFFICULTY` | Immediate emergency department evaluation |
| `RF_CHEST_PAIN` | 95 | `EMERGENCY` | `SYM_CHEST_PAIN` or chest pain/pressure phrases | Immediate emergency medical evaluation |
| `RF_ALLERGIC_AIRWAY_COMBO` | 94 | `EMERGENCY` | `SYM_RASH` AND `SYM_BREATHING_DIFFICULTY` | Immediate emergency care for potential anaphylaxis |
| `RF_SEVERE_ALLERGY` | 93 | `EMERGENCY` | `SYM_SEVERE_ALLERGY` or throat/tongue swelling phrases | Immediate emergency medical care |
| `RF_BREATHING_DIFFICULTY` | 92 | `EMERGENCY` | `SYM_BREATHING_DIFFICULTY` or severe dyspnea phrases | Immediate emergency medical care |
| `RF_STROKE_SIGNS` | 91 | `EMERGENCY` | `SYM_STROKE_SIGNS` or facial droop/slurred speech/weakness | Immediate emergency neurological assessment |
| `RF_SYNCOPE_SEIZURE` | 90 | `EMERGENCY` | `SYM_SYNCOPE_SEIZURE` or unconscious/seizure/overdose/crisis | Immediate emergency evaluation |
| `RF_SEVERE_BLEEDING` | 89 | `EMERGENCY` | `SYM_SEVERE_BLEEDING` or vomiting/coughing blood | Immediate emergency medical care |
| `RF_CRITICAL_HYPOXIA` | 88 | `EMERGENCY` | `spo2Pct < 90.0` | Immediate emergency care |
| `RF_CRITICAL_HYPERPYREXIA` | 87 | `EMERGENCY` | `temperatureC >= 40.5` | Immediate emergency care |
| `RF_CRITICAL_HYPOTENSION` | 86 | `EMERGENCY` | `systolicBp < 85.0` | Immediate emergency care |
| `RF_HIGH_FEVER_MODERATE` | 60 | `URGENT` | `temperatureC >= 39.0` | Prompt same-day professional evaluation |
| `RF_SEVERE_TACHYCARDIA` | 58 | `URGENT` | `heartRateBpm >= 130` | Prompt clinical assessment |
| `RF_PROLONGED_FEVER` | 55 | `URGENT` | `SYM_FEVER` with `durationMinutes >= 4320` (72h) | Prompt clinical evaluation |
| `RF_SEVERE_SYMPTOM_INTENSITY` | 50 | `URGENT` | Any supported symptom with `severity >= 8` | Prompt professional evaluation |

## 4. Known Limitations & Items Requiring Clinician Review
1. **Vital thresholds by age band:** Current draft vital cutoffs (`temperatureC`, `heartRateBpm`, `systolicBp`, `spo2Pct`) are uniform adult draft thresholds and are **not stratified** for pediatric (`under_18`) or pregnancy contexts. Clinician review must refine age/context-specific thresholds before production use.
2. **Phrase-pattern scope:** Emergency phrase matching relies on conservative explicit English keywords and does not cover non-English phrasing or subtle atypical presentations.
3. **Educational possibilities (`symptom-kb-v1`):** Broad non-diagnostic descriptions only; clinician review must verify tone, completeness, and safety disclaimers.
4. **No medication/dosage logic:** The engine intentionally never recommends starting, stopping, or adjusting medications.
5. **No location-specific emergency numbers:** Guidance avoids hardcoding regional numbers (e.g., `911` vs `112`) because verified user region/provider metadata is not guaranteed in the pseudonymous payload.
