export const WELLNESS_FORMULA_VERSION = 'wellness-v1';

export function computeAdherenceMetrics(occurrences, asOf = new Date()) {
  let takenCount = 0;
  let missedCount = 0;
  let skippedCount = 0;

  for (const occ of occurrences) {
    const dueAt = occ.dueAt instanceof Date ? occ.dueAt : new Date(occ.dueAt);
    if (dueAt > asOf) {
      continue;
    }
    if (occ.status === 'TAKEN') {
      takenCount += 1;
    } else if (occ.status === 'MISSED') {
      missedCount += 1;
    } else if (occ.status === 'SKIPPED') {
      skippedCount += 1;
    }
  }

  const eligibleCount = takenCount + missedCount;
  const adherencePct =
    eligibleCount > 0 ? Math.round((takenCount / eligibleCount) * 1000) / 10 : null;

  return {
    takenCount,
    missedCount,
    skippedCount,
    eligibleCount,
    adherencePct,
    insufficientData: eligibleCount === 0,
  };
}

export function computeMissedStreak(occurrences, asOf = new Date()) {
  const finalized = occurrences
    .filter((o) => {
      const dueAt = o.dueAt instanceof Date ? o.dueAt : new Date(o.dueAt);
      return dueAt <= asOf && o.status !== 'SCHEDULED';
    })
    .sort((a, b) => {
      const da = a.dueAt instanceof Date ? a.dueAt.getTime() : new Date(a.dueAt).getTime();
      const db = b.dueAt instanceof Date ? b.dueAt.getTime() : new Date(b.dueAt).getTime();
      return db - da;
    });

  let streak = 0;
  for (const occ of finalized) {
    if (occ.status === 'MISSED') {
      streak += 1;
    } else if (occ.status === 'TAKEN') {
      break;
    }
    // SKIPPED is reported separately and neither increments nor resets streak.
  }
  return streak;
}

/**
 * Pure versioned product wellness indicator (NOT a clinical assessment).
 * Never infers good health from missing symptom logs.
 */
export function computeWellnessScore({
  adherence7d,
  adherence30d,
  recentSymptoms = [],
  activeDaysLast7 = 0,
}) {
  const weights = {
    adherence: 0.55,
    selfReportedSymptoms: 0.25,
    engagement: 0.2,
  };

  const primaryAdherence =
    adherence7d && adherence7d.eligibleCount > 0 ? adherence7d : adherence30d;

  const adherenceComponent =
    primaryAdherence && primaryAdherence.eligibleCount > 0
      ? {
          weight: weights.adherence,
          score: Math.round(primaryAdherence.adherencePct),
          insufficientData: false,
          basis: adherence7d && adherence7d.eligibleCount > 0 ? '7d' : '30d',
        }
      : {
          weight: weights.adherence,
          score: null,
          insufficientData: true,
          basis: null,
        };

  let symptomComponent;
  if (recentSymptoms.length > 0) {
    const avgSeverity =
      recentSymptoms.reduce((sum, s) => sum + s.severity, 0) / recentSymptoms.length;
    const score = Math.max(0, Math.min(100, Math.round(110 - avgSeverity * 10)));
    symptomComponent = {
      weight: weights.selfReportedSymptoms,
      score,
      insufficientData: false,
      averageSeverity: Math.round(avgSeverity * 10) / 10,
      entryCount: recentSymptoms.length,
      note: 'Derived solely from self-reported symptom severity.',
    };
  } else {
    symptomComponent = {
      weight: weights.selfReportedSymptoms,
      score: null,
      insufficientData: true,
      averageSeverity: null,
      entryCount: 0,
      note: 'No symptom entries logged; missing symptom logs are not interpreted as good health.',
    };
  }

  const engagementHasData = activeDaysLast7 > 0 || !adherenceComponent.insufficientData;
  const engagementScore = engagementHasData
    ? Math.max(0, Math.min(100, Math.round((Math.min(7, activeDaysLast7) / 7) * 100)))
    : null;
  const engagementComponent = {
    weight: weights.engagement,
    score: engagementScore,
    insufficientData: !engagementHasData,
    activeDaysLast7,
  };

  let weightedSum = 0;
  let activeWeight = 0;
  for (const comp of [adherenceComponent, symptomComponent, engagementComponent]) {
    if (comp.score !== null) {
      weightedSum += comp.score * comp.weight;
      activeWeight += comp.weight;
    }
  }

  const overallScore =
    !adherenceComponent.insufficientData && activeWeight > 0
      ? Math.round(weightedSum / activeWeight)
      : null;

  return {
    formulaVersion: WELLNESS_FORMULA_VERSION,
    isClinicalAssessment: false,
    disclaimer: 'Product routine indicator only; not a medical or clinical assessment.',
    overallScore,
    insufficientData: adherenceComponent.insufficientData,
    components: {
      adherence: adherenceComponent,
      selfReportedSymptoms: symptomComponent,
      engagement: engagementComponent,
    },
  };
}
