export const NON_DIAGNOSTIC_DISCLAIMER =
  'This guidance is informational triage support only and is NOT a medical diagnosis. Contact emergency services or a qualified clinician for urgent concerns.';

export const RED_FLAG_RULESET_VERSION = 'express-fallback-redflags-v1';

const RED_FLAG_PATTERNS = [
  {
    code: 'RF_CHEST_PAIN',
    regex: /\b(chest pain|chest tightness|chest pressure|crushing chest)\b/i,
    explanation: 'Chest pain or pressure requires immediate emergency evaluation.',
  },
  {
    code: 'RF_BREATHING_DIFFICULTY',
    regex: /\b(shortness of breath|difficulty breathing|can't breathe|cannot breathe|trouble breathing|wheezing severely)\b/i,
    explanation: 'Severe breathing difficulty requires urgent emergency care.',
  },
  {
    code: 'RF_SEVERE_ALLERGY',
    regex: /\b(anaphylaxis|throat swelling|tongue swelling|lips swelling|severe allergic)\b/i,
    explanation: 'Swelling of the throat, tongue, or airway can indicate anaphylaxis.',
  },
  {
    code: 'RF_STROKE_SIGNS',
    regex: /\b(facial droop|slurred speech|sudden weakness|sudden numbness|confusion|vision loss)\b/i,
    explanation: 'Sudden neurological changes require immediate emergency assessment.',
  },
  {
    code: 'RF_CRISIS_OR_OVERDOSE',
    regex: /\b(overdose|suicidal|self[- ]?harm|unconscious|fainting|passed out|seizure)\b/i,
    explanation: 'Loss of consciousness, seizure, overdose, or crisis signals require immediate help.',
  },
  {
    code: 'RF_SEVERE_BLEEDING',
    regex: /\b(severe bleeding|coughing blood|vomiting blood|uncontrolled bleeding)\b/i,
    explanation: 'Severe or internal bleeding signals require immediate emergency care.',
  },
];

/**
 * Deterministic emergency fallback checked when FastAPI is unavailable.
 * Never invents diagnoses or non-urgent clinical claims.
 */
export function evaluateRedFlagsFallback(entries) {
  const ruleHits = new Set();
  const possibleExplanations = [];

  for (const entry of entries) {
    const text = `${entry.symptomName ?? ''} ${entry.symptomCode ?? ''} ${entry.notes ?? ''}`;
    for (const rule of RED_FLAG_PATTERNS) {
      if (rule.regex.test(text) && !ruleHits.has(rule.code)) {
        ruleHits.add(rule.code);
        possibleExplanations.push({
          label: 'Potential emergency warning sign (not a diagnosis)',
          note: rule.explanation,
        });
      }
    }

    const mv = entry.measuredValues;
    if (mv && typeof mv === 'object') {
      if (typeof mv.spo2Pct === 'number' && mv.spo2Pct < 90 && !ruleHits.has('RF_LOW_SPO2')) {
        ruleHits.add('RF_LOW_SPO2');
        possibleExplanations.push({
          label: 'Critically low oxygen saturation reading (not a diagnosis)',
          note: 'Measured SpO2 below 90% warrants immediate emergency medical evaluation.',
        });
      }
      if (
        typeof mv.temperatureC === 'number' &&
        mv.temperatureC >= 40.5 &&
        !ruleHits.has('RF_HYPERPYREXIA')
      ) {
        ruleHits.add('RF_HYPERPYREXIA');
        possibleExplanations.push({
          label: 'Very high fever reading (not a diagnosis)',
          note: 'Temperature >= 40.5°C requires urgent medical evaluation.',
        });
      }
    }
  }

  if (ruleHits.size > 0) {
    return {
      isRedFlag: true,
      urgency: 'EMERGENCY',
      ruleHits: [...ruleHits],
      possibleExplanations,
      guidance:
        'Emergency warning signs detected. Seek emergency medical care immediately (call local emergency services or go to the nearest emergency department).',
      modelVersion: RED_FLAG_RULESET_VERSION,
      disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
    };
  }

  return {
    isRedFlag: false,
    urgency: 'UNCERTAIN',
    ruleHits: [],
    possibleExplanations: [],
    guidance:
      'Automated symptom assessment is temporarily unavailable. Your symptom entry has been saved; contact a healthcare professional if symptoms persist or worsen.',
    modelVersion: RED_FLAG_RULESET_VERSION,
    disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
  };
}
