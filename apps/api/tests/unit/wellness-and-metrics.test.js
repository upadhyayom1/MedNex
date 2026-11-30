import { describe, expect, it } from 'vitest';
import {
  computeAdherenceMetrics,
  computeMissedStreak,
  computeWellnessScore,
  WELLNESS_FORMULA_VERSION,
} from '../../src/modules/dashboard/metrics.js';
import {
  evaluateRedFlagsFallback,
  NON_DIAGNOSTIC_DISCLAIMER,
} from '../../src/modules/symptoms/red-flags.js';

describe('Dashboard metrics and pure wellness formula', () => {
  it('never counts future SCHEDULED doses as missed and handles zero eligible denominator', () => {
    const now = new Date('2026-11-30T12:00:00.000Z');
    const occurrences = [
      { dueAt: new Date('2026-11-29T08:00:00.000Z'), status: 'TAKEN' },
      { dueAt: new Date('2026-11-29T20:00:00.000Z'), status: 'MISSED' },
      { dueAt: new Date('2026-11-30T08:00:00.000Z'), status: 'SKIPPED' },
      { dueAt: new Date('2026-12-01T08:00:00.000Z'), status: 'SCHEDULED' },
      { dueAt: new Date('2026-12-02T08:00:00.000Z'), status: 'SCHEDULED' },
    ];

    const metrics = computeAdherenceMetrics(occurrences, now);
    expect(metrics).toEqual({
      takenCount: 1,
      missedCount: 1,
      skippedCount: 1,
      eligibleCount: 2,
      adherencePct: 50,
      insufficientData: false,
    });

    const empty = computeAdherenceMetrics(
      [{ dueAt: new Date('2026-12-05T08:00:00.000Z'), status: 'SCHEDULED' }],
      now,
    );
    expect(empty.adherencePct).toBeNull();
    expect(empty.insufficientData).toBe(true);
  });

  it('computes missed streak accurately with TAKEN reset and SKIPPED separation', () => {
    const now = new Date('2026-11-30T23:00:00.000Z');
    const occurrences = [
      { dueAt: new Date('2026-11-28T08:00:00.000Z'), status: 'MISSED' },
      { dueAt: new Date('2026-11-28T20:00:00.000Z'), status: 'TAKEN' },
      { dueAt: new Date('2026-11-29T08:00:00.000Z'), status: 'MISSED' },
      { dueAt: new Date('2026-11-29T20:00:00.000Z'), status: 'SKIPPED' },
      { dueAt: new Date('2026-11-30T08:00:00.000Z'), status: 'MISSED' },
      { dueAt: new Date('2026-12-01T08:00:00.000Z'), status: 'SCHEDULED' },
    ];
    expect(computeMissedStreak(occurrences, now)).toBe(2);
  });

  it('computes transparent non-clinical wellness score and never infers health from no symptom logs', () => {
    const adherence7d = { takenCount: 6, missedCount: 1, skippedCount: 0, eligibleCount: 7, adherencePct: 85.7, insufficientData: false };
    const noSymptomsScore = computeWellnessScore({
      adherence7d,
      adherence30d: adherence7d,
      recentSymptoms: [],
      activeDaysLast7: 6,
    });

    expect(noSymptomsScore.formulaVersion).toBe(WELLNESS_FORMULA_VERSION);
    expect(noSymptomsScore.isClinicalAssessment).toBe(false);
    expect(noSymptomsScore.components.selfReportedSymptoms.insufficientData).toBe(true);
    expect(noSymptomsScore.components.selfReportedSymptoms.score).toBeNull();
    expect(noSymptomsScore.overallScore).toBeTypeOf('number');

    const withSymptomsScore = computeWellnessScore({
      adherence7d,
      adherence30d: adherence7d,
      recentSymptoms: [{ severity: 8 }],
      activeDaysLast7: 6,
    });
    expect(withSymptomsScore.components.selfReportedSymptoms.insufficientData).toBe(false);
    expect(withSymptomsScore.components.selfReportedSymptoms.score).toBe(30);
    expect(withSymptomsScore.overallScore).toBeLessThan(noSymptomsScore.overallScore);
  });
});

describe('Deterministic emergency red-flag fallback', () => {
  it('flags emergency patterns and critical vitals with non-diagnostic disclaimer', () => {
    const chest = evaluateRedFlagsFallback([
      { symptomName: 'Sharp chest pain', severity: 9, measuredValues: null },
    ]);
    expect(chest.isRedFlag).toBe(true);
    expect(chest.urgency).toBe('EMERGENCY');
    expect(chest.ruleHits).toContain('RF_CHEST_PAIN');
    expect(chest.disclaimer).toBe(NON_DIAGNOSTIC_DISCLAIMER);

    const hypoxia = evaluateRedFlagsFallback([
      { symptomName: 'Fatigue', severity: 6, measuredValues: { spo2Pct: 87 } },
    ]);
    expect(hypoxia.isRedFlag).toBe(true);
    expect(hypoxia.ruleHits).toContain('RF_LOW_SPO2');

    const mild = evaluateRedFlagsFallback([
      { symptomName: 'Mild headache', severity: 3, measuredValues: { temperatureC: 37.1 } },
    ]);
    expect(mild.isRedFlag).toBe(false);
    expect(mild.urgency).toBe('UNCERTAIN');
  });
});
