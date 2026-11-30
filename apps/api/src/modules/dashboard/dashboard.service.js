import { AppError } from '../../common/errors.js';
import { getLocalDateString } from '../doses/schedule-time.js';
import { DoseService } from '../doses/doses.service.js';
import { DashboardRepository } from './dashboard.repository.js';
import {
  computeAdherenceMetrics,
  computeMissedStreak,
  computeWellnessScore,
} from './metrics.js';

function getBucketKey(date, timeZone, granularity) {
  const localDate = getLocalDateString(date, timeZone);
  if (granularity === 'day') {
    return localDate;
  }
  const [y, m, d] = localDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return dt.toISOString().slice(0, 10);
}

export class DashboardService {
  constructor(
    repo = new DashboardRepository(),
    doseService = new DoseService(),
  ) {
    this.repo = repo;
    this.doseService = doseService;
  }

  async today(rangerId, now = new Date()) {
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);

    const [todayDoses, timezone, occurrences30d, recentSymptoms, nextAppointment, highRiskAlerts] =
      await Promise.all([
        this.doseService.today(rangerId, now),
        this.repo.getRangerTimezone(rangerId),
        this.repo.findOccurrencesInRange(rangerId, thirtyDaysAgo, now),
        this.repo.findSymptomsInRange(rangerId, sevenDaysAgo, now),
        this.repo.findNextAppointment(rangerId, now),
        this.repo.findHighRiskAlerts(rangerId, now),
      ]);

    const occurrences7d = occurrences30d.filter((o) => o.dueAt >= sevenDaysAgo);
    const adherence7d = computeAdherenceMetrics(occurrences7d, now);
    const adherence30d = computeAdherenceMetrics(occurrences30d, now);
    const missedStreak = computeMissedStreak(occurrences30d, now);

    const activeDays = new Set();
    for (const occ of occurrences7d) {
      if (occ.status === 'TAKEN' && occ.takenAt) {
        activeDays.add(getLocalDateString(occ.takenAt, timezone));
      }
    }
    for (const sym of recentSymptoms) {
      activeDays.add(getLocalDateString(sym.startedAt, timezone));
    }

    const wellnessScore = computeWellnessScore({
      adherence7d,
      adherence30d,
      recentSymptoms,
      activeDaysLast7: activeDays.size,
    });

    const avgSeverity =
      recentSymptoms.length > 0
        ? Math.round(
            (recentSymptoms.reduce((acc, s) => acc + s.severity, 0) / recentSymptoms.length) * 10,
          ) / 10
        : null;

    return {
      asOf: now.toISOString(),
      timezone,
      todayDoses,
      adherence: {
        rolling7d: adherence7d,
        rolling30d: adherence30d,
      },
      missedStreak,
      latestSymptoms: {
        dataSource: 'SELF_REPORTED',
        countLast7d: recentSymptoms.length,
        averageSeverityLast7d: avgSeverity,
        items: recentSymptoms.slice(0, 5).map((s) => ({
          id: s.id,
          symptomName: s.symptomName,
          severity: s.severity,
          startedAt: s.startedAt.toISOString(),
        })),
      },
      nextAppointment: nextAppointment
        ? {
            id: nextAppointment.id,
            doctorId: nextAppointment.doctorId,
            doctorName: nextAppointment.doctor?.doctorProfile?.name ?? null,
            specialization: nextAppointment.doctor?.doctorProfile?.specialization ?? null,
            startAt: nextAppointment.startAt.toISOString(),
            endAt: nextAppointment.endAt.toISOString(),
            status: nextAppointment.status,
          }
        : null,
      highRiskAlerts: highRiskAlerts.map((p) => ({
        predictionId: p.id,
        occurrenceId: p.occurrenceId,
        capsuleId: p.occurrence.capsule.id,
        capsuleName: p.occurrence.capsule.name,
        dueAt: p.occurrence.dueAt.toISOString(),
        probability: p.probability,
        riskBand: p.riskBand,
        factors: p.factors,
      })),
      wellnessScore,
    };
  }

  async adherence(rangerId, query, now = new Date()) {
    const from = query.from ? new Date(query.from) : new Date(now.getTime() - 30 * 86_400_000);
    const to = query.to ? new Date(query.to) : now;
    if (from > to) {
      throw AppError.unprocessable('from must be on or before to');
    }

    const effectiveTo = to > now ? now : to;
    const [timezone, occurrences] = await Promise.all([
      this.repo.getRangerTimezone(rangerId),
      this.repo.findOccurrencesInRange(rangerId, from, effectiveTo),
    ]);

    const summary = computeAdherenceMetrics(occurrences, now);
    const buckets = new Map();

    for (const occ of occurrences) {
      if (occ.dueAt > now || occ.status === 'SCHEDULED') {
        continue;
      }
      const key = getBucketKey(occ.dueAt, timezone, query.granularity);
      if (!buckets.has(key)) {
        buckets.set(key, []);
      }
      buckets.get(key).push(occ);
    }

    const series = [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([periodStart, rows]) => ({
        periodStart,
        ...computeAdherenceMetrics(rows, now),
      }));

    return {
      from: from.toISOString(),
      to: effectiveTo.toISOString(),
      granularity: query.granularity,
      timezone,
      summary,
      series,
    };
  }

  async symptomTrends(rangerId, query, now = new Date()) {
    const from = query.from ? new Date(query.from) : new Date(now.getTime() - 30 * 86_400_000);
    const to = query.to ? new Date(query.to) : now;
    if (from > to) {
      throw AppError.unprocessable('from must be on or before to');
    }

    const [timezone, symptoms] = await Promise.all([
      this.repo.getRangerTimezone(rangerId),
      this.repo.findSymptomsInRange(rangerId, from, to),
    ]);

    const buckets = new Map();
    for (const entry of symptoms) {
      const key = getBucketKey(entry.startedAt, timezone, query.granularity);
      if (!buckets.has(key)) {
        buckets.set(key, []);
      }
      buckets.get(key).push(entry);
    }

    const series = [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([periodStart, entries]) => ({
        periodStart,
        count: entries.length,
        averageSeverity:
          Math.round((entries.reduce((s, e) => s + e.severity, 0) / entries.length) * 10) / 10,
        maxSeverity: Math.max(...entries.map((e) => e.severity)),
      }));

    return {
      dataSource: 'SELF_REPORTED',
      disclaimer: 'Trends reflect self-reported symptom entries only.',
      from: from.toISOString(),
      to: to.toISOString(),
      granularity: query.granularity,
      timezone,
      totalEntries: symptoms.length,
      series,
    };
  }
}
