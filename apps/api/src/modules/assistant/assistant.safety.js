import { evaluateRedFlagsFallback } from '../symptoms/red-flags.js';

const UNSAFE_DOSE_CHANGE_RE =
  /\b(stop taking your|discontinue your medication|double your dose|take twice the dose|change your dosage|skip your prescribed|adjust your dose without)\b/i;

const DEFINITIVE_DIAGNOSIS_RE =
  /\b(you definitely have|confirmed diagnosis of|this proves you have|you are diagnosed with)\b/i;

export function checkUrgentAssistantInput(text) {
  const result = evaluateRedFlagsFallback([
    { symptomName: text, symptomCode: null, notes: null, measuredValues: null },
  ]);

  if (result.isRedFlag) {
    return {
      isUrgent: true,
      answer:
        'Your message mentions potential emergency warning signs. Please seek immediate medical attention by calling local emergency services or going to the nearest emergency department. Do not delay urgent care.',
      safetyCategory: 'URGENT',
      suggestedActions: [
        'Call local emergency services immediately',
        'Use Nearby Hospitals finder if safe to travel',
      ],
      ruleHits: result.ruleHits,
    };
  }

  return { isUrgent: false };
}

export function sanitizeAssistantOutput(answer) {
  if (UNSAFE_DOSE_CHANGE_RE.test(answer) || DEFINITIVE_DIAGNOSIS_RE.test(answer)) {
    return {
      safe: false,
      answer:
        'I cannot provide a medical diagnosis or recommend changing or stopping prescribed medication. Please follow your prescribed instructions and contact your doctor or pharmacist for guidance.',
      safetyCategory: 'UNSUPPORTED',
      suggestedActions: [
        'Contact your prescribing doctor or pharmacist',
        'Review your entered capsule instructions',
      ],
    };
  }

  return {
    safe: true,
    answer,
  };
}
