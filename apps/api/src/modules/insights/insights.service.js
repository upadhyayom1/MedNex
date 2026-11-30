import { prisma } from '../../config/prisma.js';
import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import { IntelligenceClient } from '../../integrations/intelligence/intelligence.client.js';
import { getQueue, QUEUE_NAMES } from '../../jobs/queues.js';
import { sanitizeAssistantOutput } from '../assistant/assistant.safety.js';
import { computeAdherenceMetrics, computeMissedStreak } from '../dashboard/metrics.js';
import { addDaysToLocalDate, getLocalDateString, getZonedParts } from '../doses/schedule-time.js';

function mapReport(r) {
  return {
    id: r.id,
    rangerId: r.rangerId,
    weekStart: r.weekStart.toISOString().slice(0, 10),
    weekEnd: r.weekEnd.toISOString().slice(0, 10),
    summary: r.summary,
    adherenceMetrics: r.adherenceMetrics,
    symptomInsights: r.symptomInsights,
    tips: r.tips,
    generatorVersion: r.generatorVersion,
    modelVersion: r.modelVersion,
    status: r.status,
    generatedAt: r.generatedAt.toISOString(),
  };
}

function filterSafeTips(tips) {
  return tips.filter((tip) => sanitizeAssistantOutput(tip).safe);
}

export class InsightService {
  constructor(intelligenceClient = new IntelligenceClient()) {
    this.intelligenceClient = intelligenceClient;
  }

  parseWeekWindow(weekStartStr) {
    const startUtc = new Date(`${weekStartStr}T00:00:00.000Z`);
    if (Number.isNaN(startUtc.getTime())) {
      throw AppError.badRequest('Invalid weekStart date');
    }
    const weekEndStr = addDaysToLocalDate(weekStartStr, 6);
    const endUtc = new Date(`${weekEndStr}T23:59:59.999Z`);
    return { weekStartStr, weekEndStr, startUtc, endUtc };
  }

  async list(rangerId, query) {
    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const where = {
      rangerId,
      ...(query.from || query.to
        ? {
            weekStart: {
              ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
              ...(query.to ? { lte: new Date(`${query.to}T00:00:00.000Z`) } : {}),
            },
          }
        : {}),
    };

    if (decodedCursor) {
      const cursorDate = new Date(decodedCursor.weekStart);
      where.OR = [
        { weekStart: { lt: cursorDate } },
        { weekStart: cursorDate, id: { lt: decodedCursor.id } },
      ];
    }

    const rows = await prisma.insightReport.findMany({
      where,
      orderBy: [{ weekStart: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      weekStart: row.weekStart.toISOString(),
      id: row.id,
    }));

    return {
      items: items.map(mapReport),
      nextCursor,
    };
  }

  async getOrGenerate(rangerId, weekStartStr) {
    const { startUtc, endUtc } = this.parseWeekWindow(weekStartStr);
    const existing = await prisma.insightReport.findUnique({
      where: {
        rangerId_weekStart: {
          rangerId,
          weekStart: startUtc,
        },
      },
    });

    if (existing) {
      return {
        report: mapReport(existing),
        queued: existing.status === 'PENDING',
      };
    }

    const pending = await prisma.insightReport.create({
      data: {
        rangerId,
        weekStart: startUtc,
        weekEnd: endUtc,
        summary: 'Weekly insight generation is queued.',
        adherenceMetrics: {},
        symptomInsights: {},
        tips: [],
        generatorVersion: 'pending-v1',
        modelVersion: 'pending',
        status: 'PENDING',
      },
    });

    const queue = getQueue(QUEUE_NAMES.WEEKLY_INSIGHTS);
    await queue
      .add(
        'generate_weekly_insight',
        { rangerId, weekStart: weekStartStr },
        { jobId: `weekly_insight__${rangerId}__${weekStartStr}` },
      )
      .catch(() => {});

    return {
      report: mapReport(pending),
      queued: true,
    };
  }

  async generateWeeklyReport(rangerId, weekStartStr, requestId = 'weekly-job') {
    const { weekEndStr, startUtc, endUtc } = this.parseWeekWindow(weekStartStr);
    const now = new Date();
    const effectiveEnd = endUtc > now ? now : endUtc;

    const [occurrences, symptoms, appointmentCount] = await Promise.all([
      prisma.doseOccurrence.findMany({
        where: {
          rangerId,
          dueAt: { gte: startUtc, lte: effectiveEnd },
        },
        select: { dueAt: true, status: true },
        orderBy: { dueAt: 'asc' },
      }),
      prisma.symptomEntry.findMany({
        where: {
          rangerId,
          deletedAt: null,
          startedAt: { gte: startUtc, lte: effectiveEnd },
        },
        select: { severity: true, symptomName: true },
      }),
      prisma.appointment.count({
        where: {
          rangerId,
          startAt: { gte: startUtc, lte: endUtc },
          status: { in: ['REQUESTED', 'CONFIRMED', 'COMPLETED'] },
        },
      }),
    ]);

    const adherence = computeAdherenceMetrics(occurrences, now);
    const missedStreak = computeMissedStreak(occurrences, now);
    const symptomCount = symptoms.length;
    const averageSeverity =
      symptomCount > 0
        ? Math.round((symptoms.reduce((s, e) => s + e.severity, 0) / symptomCount) * 10) / 10
        : null;

    // Only send aggregate metrics (never raw personal notes) to FastAPI
    const remote = await this.intelligenceClient.generateWeeklyInsight({
      requestId,
      payload: {
        rangerPseudonym: `ranger-${rangerId.slice(0, 8)}`,
        weekStart: weekStartStr,
        weekEnd: weekEndStr,
        eligibleDoses: adherence.eligibleCount,
        takenDoses: adherence.takenCount,
        missedDoses: adherence.missedCount,
        skippedDoses: adherence.skippedCount,
        missedStreak,
        symptomCount,
        averageSeverity,
        appointmentCount,
      },
    });

    const summary =
      remote?.summary ??
      (adherence.eligibleCount > 0
        ? `Completed ${adherence.takenCount} of ${adherence.eligibleCount} eligible doses (${adherence.adherencePct}% adherence).`
        : 'Insufficient finalized dose data for this week to compute an adherence trend.');

    const rawTips =
      remote?.tips ??
      (adherence.missedCount > 0
        ? ['Review your reminder lead time in settings to reduce missed doses.']
        : ['Maintain your current reminder routine and check in with your clinician as scheduled.']);

    const safeTips = filterSafeTips(rawTips);
    const symptomObservations =
      remote?.symptomObservations ??
      (symptomCount > 0
        ? [`${symptomCount} self-reported symptom entry(ies) logged (avg severity ${averageSeverity}/10).`]
        : ['No self-reported symptoms logged during this period (missing logs do not imply clinical status).']);

    const saved = await prisma.insightReport.upsert({
      where: {
        rangerId_weekStart: { rangerId, weekStart: startUtc },
      },
      update: {
        weekEnd: endUtc,
        summary,
        adherenceMetrics: { ...adherence, missedStreak, appointmentCount },
        symptomInsights: {
          dataSource: 'SELF_REPORTED',
          symptomCount,
          averageSeverity,
          observations: symptomObservations,
          urgentFlag: remote?.urgentFlag ?? false,
        },
        tips: safeTips,
        generatorVersion: remote?.generatorVersion ?? 'weekly-fallback-v1',
        modelVersion: remote?.modelVersion ?? 'deterministic-aggregate-v1',
        status: 'COMPLETED',
        generatedAt: now,
      },
      create: {
        rangerId,
        weekStart: startUtc,
        weekEnd: endUtc,
        summary,
        adherenceMetrics: { ...adherence, missedStreak, appointmentCount },
        symptomInsights: {
          dataSource: 'SELF_REPORTED',
          symptomCount,
          averageSeverity,
          observations: symptomObservations,
          urgentFlag: remote?.urgentFlag ?? false,
        },
        tips: safeTips,
        generatorVersion: remote?.generatorVersion ?? 'weekly-fallback-v1',
        modelVersion: remote?.modelVersion ?? 'deterministic-aggregate-v1',
        status: 'COMPLETED',
        generatedAt: now,
      },
    });

    return mapReport(saved);
  }

  async regenerate(rangerId, weekStartStr, requestId) {
    const report = await this.generateWeeklyReport(rangerId, weekStartStr, requestId);
    await recordAuditLog({
      actorUserId: rangerId,
      actorRole: 'RANGER',
      objectType: 'InsightReport',
      objectId: report.id,
      action: 'WEEKLY_INSIGHT_REGENERATED',
      metadata: {
        weekStart: weekStartStr,
        modelVersion: report.modelVersion,
      },
      requestId,
    });
    return report;
  }

  async symptomRisk(rangerId, requestId, now = new Date()) {
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 86_400_000);
    const [profile, entries, assessments] = await Promise.all([
      prisma.rangerProfile.findUnique({
        where: { userId: rangerId },
        select: { timezone: true },
      }),
      prisma.symptomEntry.findMany({
        where: { rangerId, deletedAt: null, startedAt: { gte: fourteenDaysAgo } },
        select: { id: true, severity: true, startedAt: true },
        orderBy: { startedAt: 'desc' },
        take: 50,
      }),
      prisma.symptomAssessment.findMany({
        where: { rangerId, generatedAt: { gte: fourteenDaysAgo } },
        select: { id: true, urgency: true },
        orderBy: { generatedAt: 'desc' },
        take: 20,
      }),
    ]);

    const timezone = profile?.timezone ?? 'UTC';
    const byDate = new Map();
    for (const e of entries) {
      const d = getLocalDateString(e.startedAt, timezone);
      if (!byDate.has(d)) byDate.set(d, []);
      byDate.get(d).push(e.severity);
    }
    const trends = [...byDate.entries()].map(([date, sevs]) => ({
      date,
      count: sevs.length,
      averageSeverity: Math.round((sevs.reduce((a, b) => a + b, 0) / sevs.length) * 10) / 10,
    }));

    const remote = await this.intelligenceClient.getSymptomRisk({
      requestId,
      payload: {
        trends,
        assessmentIds: assessments.map((a) => a.id),
      },
    });

    if (remote) {
      return {
        source: 'INTELLIGENCE',
        isDiagnosis: false,
        ...remote,
      };
    }

    const hasEmergency = assessments.some((a) => a.urgency === 'EMERGENCY');
    const hasUrgent = assessments.some((a) => a.urgency === 'URGENT');

    return {
      source: 'FALLBACK',
      version: 'symptom-risk-fallback-v1',
      isDiagnosis: false,
      urgency: hasEmergency ? 'EMERGENCY' : hasUrgent ? 'URGENT' : entries.length === 0 ? 'UNCERTAIN' : 'ROUTINE',
      observations:
        entries.length > 0
          ? [`${entries.length} self-reported symptom entry(ies) recorded over the past 14 days.`]
          : ['No self-reported symptoms logged in the past 14 days.'],
      uncertainty:
        'Symptom trend observations are derived from self-reported logs only and are not a medical diagnosis.',
    };
  }

  async routineTips(rangerId, requestId, now = new Date()) {
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);

    const [profile, occurrences] = await Promise.all([
      prisma.rangerProfile.findUnique({
        where: { userId: rangerId },
        select: { timezone: true },
      }),
      prisma.doseOccurrence.findMany({
        where: { rangerId, dueAt: { gte: thirtyDaysAgo, lte: now } },
        select: { dueAt: true, status: true },
      }),
    ]);

    const timezone = profile?.timezone ?? 'UTC';
    const adherence30d = computeAdherenceMetrics(occurrences, now);
    const adherence7d = computeAdherenceMetrics(
      occurrences.filter((o) => o.dueAt >= sevenDaysAgo),
      now,
    );

    const missByHour = new Map();
    for (const occ of occurrences) {
      if (occ.status === 'MISSED') {
        const hour = getZonedParts(occ.dueAt, timezone).hour;
        missByHour.set(hour, (missByHour.get(hour) ?? 0) + 1);
      }
    }
    const peakMissHours = [...missByHour.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([h]) => h);

    const remote = await this.intelligenceClient.getRoutineTips({
      requestId,
      payload: {
        adherence7dPct: adherence7d.adherencePct,
        adherence30dPct: adherence30d.adherencePct,
        peakMissHours,
      },
    });

    if (remote) {
      return {
        source: 'INTELLIGENCE',
        version: remote.version,
        tips: filterSafeTips(remote.tips),
      };
    }

    const fallbackTips = [];
    if (peakMissHours.length > 0) {
      fallbackTips.push(
        `Consider increasing reminder lead time around hour ${String(peakMissHours[0]).padStart(2, '0')}:00 when missed doses occurred most often.`,
      );
    }
    fallbackTips.push(
      'Keep Web Push or in-app reminders enabled and review any dosing questions with your prescribing doctor.',
    );

    return {
      source: 'FALLBACK',
      version: 'routine-tips-fallback-v1',
      tips: fallbackTips,
    };
  }
}
