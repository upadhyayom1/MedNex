import { getWeekdayOfLocalDate, getZonedParts } from '../doses/schedule-time.js';

export const FEATURE_SCHEMA_VERSION = 'missed_dose_features_v1';
export const BASELINE_MODEL_VERSION = 'baseline-rules-v1';

/**
 * Pure non-sensitive numeric feature builder for missed-dose prediction.
 * Excludes medication names, emails, symptom text, clinical notes, and any post-asOf data.
 */
export function buildOccurrenceFeatures({
  occurrence,
  historyOccurrences,
  recentSnoozeCount = 0,
  timezone = 'UTC',
  asOf = new Date(),
  scheduleCreatedAt = null,
}) {
  const dueAt = occurrence.dueAt instanceof Date ? occurrence.dueAt : new Date(occurrence.dueAt);
  const sevenDaysAgo = new Date(asOf.getTime() - 7 * 86_400_000);
  const thirtyDaysAgo = new Date(asOf.getTime() - 30 * 86_400_000);

  const eligibleHistory = historyOccurrences
    .filter((h) => {
      const hDue = h.dueAt instanceof Date ? h.dueAt : new Date(h.dueAt);
      return hDue <= asOf && (h.status === 'TAKEN' || h.status === 'MISSED');
    })
    .sort((a, b) => new Date(b.dueAt).getTime() - new Date(a.dueAt).getTime());

  let takenLast7 = 0;
  let eligibleLast7 = 0;
  let takenLast30 = 0;
  let eligibleLast30 = 0;

  const targetHour = getZonedParts(dueAt, timezone).hour;
  const targetWeekday = getWeekdayOfLocalDate(occurrence.localDate);
  let sameHourTotal = 0;
  let sameHourMissed = 0;
  let sameWeekdayTotal = 0;
  let sameWeekdayMissed = 0;

  for (const h of eligibleHistory) {
    const hDue = h.dueAt instanceof Date ? h.dueAt : new Date(h.dueAt);
    const isTaken = h.status === 'TAKEN';

    if (hDue >= thirtyDaysAgo) {
      eligibleLast30 += 1;
      if (isTaken) takenLast30 += 1;
    }
    if (hDue >= sevenDaysAgo) {
      eligibleLast7 += 1;
      if (isTaken) takenLast7 += 1;
    }

    const hHour = getZonedParts(hDue, timezone).hour;
    if (Math.abs(hHour - targetHour) <= 1) {
      sameHourTotal += 1;
      if (!isTaken) sameHourMissed += 1;
    }

    const hWeekday = getWeekdayOfLocalDate(h.localDate);
    if (hWeekday === targetWeekday) {
      sameWeekdayTotal += 1;
      if (!isTaken) sameWeekdayMissed += 1;
    }
  }

  let consecutiveMisses = 0;
  for (const h of eligibleHistory) {
    if (h.status === 'MISSED') consecutiveMisses += 1;
    else break;
  }

  const overallMissRate =
    eligibleLast30 > 0 ? (eligibleLast30 - takenLast30) / eligibleLast30 : 0.15;

  const sameHourMissRate =
    sameHourTotal > 0 ? Math.round((sameHourMissed / sameHourTotal) * 1000) / 1000 : overallMissRate;
  const sameWeekdayMissRate =
    sameWeekdayTotal > 0
      ? Math.round((sameWeekdayMissed / sameWeekdayTotal) * 1000) / 1000
      : overallMissRate;

  const minutesUntilDue = Math.max(0, Math.round((dueAt.getTime() - asOf.getTime()) / 60_000));
  const scheduleRecentlyChanged = scheduleCreatedAt
    ? asOf.getTime() - new Date(scheduleCreatedAt).getTime() <= 7 * 86_400_000
    : false;

  return {
    historyCount: eligibleHistory.length,
    takenLast7,
    eligibleLast7,
    takenLast30,
    eligibleLast30,
    consecutiveMisses,
    sameHourMissRate: Math.round(sameHourMissRate * 1000) / 1000,
    sameWeekdayMissRate: Math.round(sameWeekdayMissRate * 1000) / 1000,
    recentSnoozes: recentSnoozeCount,
    minutesUntilDue,
    scheduleRecentlyChanged,
  };
}

export function baselinePredictOccurrence({ occurrenceId, dueAt, features }, asOf = new Date()) {
  if (features.historyCount < 3) {
    return {
      occurrenceId,
      missProbability: 0.2,
      riskBand: 'INSUFFICIENT_DATA',
      factors: [
        {
          code: 'INSUFFICIENT_HISTORY',
          description: 'Fewer than 3 finalized doses available for baseline forecast.',
        },
      ],
      predictionSource: 'BASELINE',
      modelVersion: BASELINE_MODEL_VERSION,
      featureSchemaVersion: FEATURE_SCHEMA_VERSION,
      generatedAt: asOf.toISOString(),
      expiresAt: new Date(dueAt).toISOString(),
    };
  }

  const missRate30 =
    features.eligibleLast30 > 0
      ? (features.eligibleLast30 - features.takenLast30) / features.eligibleLast30
      : 0.15;
  const missRate7 =
    features.eligibleLast7 > 0
      ? (features.eligibleLast7 - features.takenLast7) / features.eligibleLast7
      : missRate30;

  let score =
    0.4 * missRate7 +
    0.25 * missRate30 +
    0.2 * features.sameHourMissRate +
    0.15 * features.sameWeekdayMissRate;

  if (features.consecutiveMisses >= 2) {
    score += Math.min(0.3, features.consecutiveMisses * 0.1);
  } else if (features.consecutiveMisses === 1) {
    score += 0.08;
  }

  if (features.recentSnoozes >= 2) {
    score += 0.08;
  }
  if (features.scheduleRecentlyChanged) {
    score += 0.05;
  }

  const probability = Math.max(0.02, Math.min(0.98, Math.round(score * 1000) / 1000));
  const riskBand = probability >= 0.65 ? 'HIGH' : probability >= 0.35 ? 'MODERATE' : 'LOW';

  const factors = [];
  if (features.consecutiveMisses >= 1) {
    factors.push({
      code: 'CONSECUTIVE_MISSES',
      description: `${features.consecutiveMisses} recent consecutive missed dose(s)`,
    });
  }
  if (features.sameHourMissRate >= 0.4) {
    factors.push({
      code: 'TIME_OF_DAY_PATTERN',
      description: `Higher historical miss rate around this time of day (${Math.round(features.sameHourMissRate * 100)}%)`,
    });
  }
  if (features.recentSnoozes >= 2) {
    factors.push({
      code: 'FREQUENT_SNOOZES',
      description: `${features.recentSnoozes} snoozes recorded in the past 7 days`,
    });
  }
  if (features.scheduleRecentlyChanged) {
    factors.push({
      code: 'RECENT_SCHEDULE_CHANGE',
      description: 'Schedule changed within the last 7 days',
    });
  }
  if (factors.length === 0) {
    factors.push({
      code: 'STEADY_ROUTINE',
      description: 'Consistent recent dose adherence history',
    });
  }

  return {
    occurrenceId,
    missProbability: probability,
    riskBand,
    factors: factors.slice(0, 3),
    predictionSource: 'BASELINE',
    modelVersion: BASELINE_MODEL_VERSION,
    featureSchemaVersion: FEATURE_SCHEMA_VERSION,
    generatedAt: asOf.toISOString(),
    expiresAt: new Date(dueAt).toISOString(),
  };
}
