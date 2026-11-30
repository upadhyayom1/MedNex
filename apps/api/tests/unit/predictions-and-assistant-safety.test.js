import { describe, expect, it } from 'vitest';
import {
  checkUrgentAssistantInput,
  sanitizeAssistantOutput,
} from '../../src/modules/assistant/assistant.safety.js';
import {
  BASELINE_MODEL_VERSION,
  baselinePredictOccurrence,
  buildOccurrenceFeatures,
} from '../../src/modules/predictions/predictions.baseline.js';

describe('Prediction feature builder & rule-based baseline', () => {
  it('builds strictly non-sensitive numeric features using only pre-asOf history', () => {
    const asOf = new Date('2026-11-30T10:00:00.000Z');
    const dueAt = new Date('2026-11-30T12:00:00.000Z');
    const features = buildOccurrenceFeatures({
      occurrence: { dueAt, localDate: '2026-11-30' },
      historyOccurrences: [
        // Post-asOf entry must be ignored to prevent target leakage
        { dueAt: new Date('2026-12-01T12:00:00.000Z'), localDate: '2026-12-01', status: 'MISSED' },
        { dueAt: new Date('2026-11-29T12:00:00.000Z'), localDate: '2026-11-29', status: 'MISSED' },
        { dueAt: new Date('2026-11-28T12:00:00.000Z'), localDate: '2026-11-28', status: 'MISSED' },
        { dueAt: new Date('2026-11-27T12:00:00.000Z'), localDate: '2026-11-27', status: 'TAKEN' },
        { dueAt: new Date('2026-11-26T12:00:00.000Z'), localDate: '2026-11-26', status: 'TAKEN' },
      ],
      recentSnoozeCount: 2,
      timezone: 'UTC',
      asOf,
    });

    expect(features.historyCount).toBe(4);
    expect(features.consecutiveMisses).toBe(2);
    expect(features.takenLast7).toBe(2);
    expect(features.eligibleLast7).toBe(4);
    expect(features.minutesUntilDue).toBe(120);
    expect(Object.keys(features)).not.toContain('capsuleName');

    const pred = baselinePredictOccurrence(
      { occurrenceId: '11111111-1111-4111-8111-111111111111', dueAt, features },
      asOf,
    );
    expect(pred.predictionSource).toBe('BASELINE');
    expect(pred.modelVersion).toBe(BASELINE_MODEL_VERSION);
    expect(pred.riskBand).toBe('HIGH');
    expect(pred.factors.length).toBeLessThanOrEqual(3);
  });

  it('returns INSUFFICIENT_DATA on cold start (<3 history doses)', () => {
    const asOf = new Date('2026-11-30T10:00:00.000Z');
    const dueAt = new Date('2026-11-30T12:00:00.000Z');
    const pred = baselinePredictOccurrence({
      occurrenceId: '11111111-1111-4111-8111-111111111111',
      dueAt,
      features: buildOccurrenceFeatures({
        occurrence: { dueAt, localDate: '2026-11-30' },
        historyOccurrences: [],
        asOf,
      }),
    });
    expect(pred.riskBand).toBe('INSUFFICIENT_DATA');
  });
});

describe('Assistant safety precheck and postcheck', () => {
  it('flags urgent symptom text immediately and blocks unsafe dose-change/diagnosis advice', () => {
    const urgent = checkUrgentAssistantInput('I am having severe chest pain and difficulty breathing');
    expect(urgent.isUrgent).toBe(true);
    expect(urgent.safetyCategory).toBe('URGENT');

    const unsafeDose = sanitizeAssistantOutput('You should double your dose tonight.');
    expect(unsafeDose.safe).toBe(false);
    expect(unsafeDose.safetyCategory).toBe('UNSUPPORTED');

    const unsafeDiag = sanitizeAssistantOutput('You definitely have pneumonia.');
    expect(unsafeDiag.safe).toBe(false);

    const safeReply = sanitizeAssistantOutput('Setting a reminder 15 minutes early can help.');
    expect(safeReply.safe).toBe(true);
  });
});
