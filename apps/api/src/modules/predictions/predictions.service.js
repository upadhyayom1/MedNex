import crypto from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import { IntelligenceClient } from '../../integrations/intelligence/intelligence.client.js';
import { enqueueReminderJob, getQueue, QUEUE_NAMES } from '../../jobs/queues.js';
import { baselinePredictOccurrence, buildOccurrenceFeatures } from './predictions.baseline.js';

const HIGH_RISK_THRESHOLD = 0.65;
const EARLY_ALERT_MIN_MINUTES = 30;
const EARLY_ALERT_MAX_MINUTES = 240;

function mapPrediction(row) {
  return {
    id: row.id,
    occurrenceId: row.occurrenceId,
    ...(row.occurrence
      ? {
          capsuleId: row.occurrence.capsuleId,
          capsuleName: row.occurrence.capsule?.name,
          dueAt: row.occurrence.dueAt.toISOString(),
          localDate: row.occurrence.localDate,
        }
      : {}),
    probability: row.probability,
    riskBand: row.riskBand,
    factors: row.factors,
    predictionSource: row.predictionSource,
    modelVersion: row.modelVersion,
    predictedAt: row.predictedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  };
}

export class PredictionService {
  constructor(intelligenceClient = new IntelligenceClient()) {
    this.intelligenceClient = intelligenceClient;
  }

  async list(rangerId, query, now = new Date()) {
    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const where = {
      rangerId,
      expiresAt: { gt: now },
      ...(query.riskBand ? { riskBand: query.riskBand } : {}),
      occurrence: {
        status: 'SCHEDULED',
        dueAt: { gt: now },
        capsule: { deletedAt: null, status: 'ACTIVE' },
      },
    };

    if (decodedCursor) {
      const cursorDate = new Date(decodedCursor.predictedAt);
      where.OR = [
        { predictedAt: { lt: cursorDate } },
        { predictedAt: cursorDate, id: { lt: decodedCursor.id } },
      ];
    }

    const rows = await prisma.predictionResult.findMany({
      where,
      distinct: ['occurrenceId'],
      include: {
        occurrence: {
          include: { capsule: { select: { id: true, name: true } } },
        },
      },
      orderBy: [{ predictedAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      predictedAt: row.predictedAt.toISOString(),
      id: row.id,
    }));

    return {
      items: items.map(mapPrediction),
      nextCursor,
    };
  }

  async getLatest(rangerId, occurrenceId, now = new Date()) {
    const occ = await prisma.doseOccurrence.findFirst({
      where: { id: occurrenceId, rangerId },
      include: { capsule: { select: { id: true, name: true } } },
    });
    if (!occ) {
      throw AppError.notFound('Dose occurrence not found');
    }

    const latest = await prisma.predictionResult.findFirst({
      where: {
        occurrenceId,
        rangerId,
        expiresAt: { gt: now },
      },
      include: {
        occurrence: {
          include: { capsule: { select: { id: true, name: true } } },
        },
      },
      orderBy: { predictedAt: 'desc' },
    });

    if (!latest) {
      return {
        available: false,
        occurrenceId,
        reason: 'EXPIRED_OR_UNCOMPUTED',
      };
    }

    return {
      available: true,
      prediction: mapPrediction(latest),
    };
  }

  async enqueueRefresh(rangerId, requestId) {
    const profile = await prisma.rangerProfile.findUnique({
      where: { userId: rangerId },
      select: { consentFlags: true },
    });
    if (profile?.consentFlags?.predictionEnabled === false) {
      throw AppError.forbidden('Prediction processing is disabled in your consent preferences');
    }

    const queue = getQueue(QUEUE_NAMES.PREDICTIONS);
    const job = await queue.add(
      'refresh_ranger_predictions',
      { rangerId, requestId },
      { jobId: `pred_refresh__${rangerId}__${Math.floor(Date.now() / 60_000)}` },
    );

    return {
      accepted: true,
      queued: true,
      jobId: job.id,
    };
  }

  async buildFeatures(rangerId, upcomingOccurrences, asOf = new Date()) {
    const thirtyDaysAgo = new Date(asOf.getTime() - 30 * 86_400_000);
    const sevenDaysAgo = new Date(asOf.getTime() - 7 * 86_400_000);

    const [profile, historyOccurrences, recentSnoozeCount] = await Promise.all([
      prisma.rangerProfile.findUnique({
        where: { userId: rangerId },
        select: { timezone: true, consentFlags: true },
      }),
      prisma.doseOccurrence.findMany({
        where: {
          rangerId,
          dueAt: { gte: thirtyDaysAgo, lte: asOf },
          status: { in: ['TAKEN', 'MISSED'] },
        },
        select: {
          dueAt: true,
          localDate: true,
          status: true,
        },
        orderBy: { dueAt: 'desc' },
      }),
      prisma.doseEvent.count({
        where: {
          actorUserId: rangerId,
          action: 'SNOOZED',
          recordedAt: { gte: sevenDaysAgo, lte: asOf },
        },
      }),
    ]);

    const timezone = profile?.timezone ?? 'UTC';
    return {
      timezone,
      predictionEnabled: profile?.consentFlags?.predictionEnabled !== false,
      items: upcomingOccurrences.map((occ) => ({
        occurrenceId: occ.id,
        dueAt: occ.dueAt.toISOString(),
        timezone,
        features: buildOccurrenceFeatures({
          occurrence: occ,
          historyOccurrences,
          recentSnoozeCount,
          timezone,
          asOf,
          scheduleCreatedAt: occ.schedule?.createdAt ?? null,
        }),
      })),
    };
  }

  async refreshForRanger(rangerId, { asOf = new Date(), requestId = crypto.randomUUID() } = {}) {
    const horizon = new Date(asOf.getTime() + 48 * 3_600_000);
    const upcoming = await prisma.doseOccurrence.findMany({
      where: {
        rangerId,
        status: 'SCHEDULED',
        dueAt: { gt: asOf, lte: horizon },
        capsule: { status: 'ACTIVE', deletedAt: null },
      },
      include: {
        schedule: { select: { createdAt: true } },
      },
      orderBy: { dueAt: 'asc' },
      take: 100,
    });

    if (upcoming.length === 0) {
      return { processed: 0, earlyAlertsQueued: 0, source: 'NONE' };
    }

    const built = await this.buildFeatures(rangerId, upcoming, asOf);
    if (!built.predictionEnabled) {
      return { processed: 0, earlyAlertsQueued: 0, source: 'CONSENT_DISABLED' };
    }

    const remote = await this.intelligenceClient.predictMissedDoseBatch({
      requestId,
      asOf,
      occurrences: built.items,
    });

    const remoteByOccId = new Map((remote?.results ?? []).map((r) => [r.occurrenceId, r]));
    const occById = new Map(upcoming.map((o) => [o.id, o]));
    const featureByOccId = new Map(built.items.map((i) => [i.occurrenceId, i.features]));

    let earlyAlertsQueued = 0;

    for (const item of built.items) {
      const occ = occById.get(item.occurrenceId);
      const pred = remoteByOccId.get(item.occurrenceId) ?? baselinePredictOccurrence(item, asOf);

      const expiresAt = pred.expiresAt ? new Date(pred.expiresAt) : occ.dueAt;

      await prisma.predictionResult.create({
        data: {
          rangerId,
          occurrenceId: occ.id,
          probability: pred.missProbability,
          riskBand: pred.riskBand,
          factors: pred.factors,
          featureSnapshot: featureByOccId.get(occ.id),
          predictionSource: pred.predictionSource ?? (remote ? 'MODEL' : 'BASELINE'),
          modelVersion: pred.modelVersion ?? remote?.modelVersion ?? 'baseline-rules-v1',
          predictedAt: asOf,
          expiresAt,
        },
      });

      const minutesUntilDue = item.features.minutesUntilDue;
      if (
        pred.riskBand === 'HIGH' &&
        pred.missProbability >= HIGH_RISK_THRESHOLD &&
        minutesUntilDue >= EARLY_ALERT_MIN_MINUTES &&
        minutesUntilDue <= EARLY_ALERT_MAX_MINUTES
      ) {
        const dedupeKey = `highrisk:${occ.id}:${occ.localDate}`;
        const existingReminder = await prisma.reminder.findUnique({ where: { dedupeKey } });
        if (!existingReminder) {
          const alertRem = await prisma.reminder.create({
            data: {
              occurrenceId: occ.id,
              rangerId,
              type: 'HIGH_RISK_EARLY',
              plannedAt: asOf,
              state: 'PENDING',
              channel: 'BOTH',
              dedupeKey,
              scheduleVersion: occ.scheduleVersion,
            },
          });

          await enqueueReminderJob({
            reminderId: alertRem.id,
            occurrenceId: occ.id,
            rangerId,
            scheduleVersion: occ.scheduleVersion,
            type: 'HIGH_RISK_EARLY',
            plannedAt: alertRem.plannedAt,
            dedupeKey,
          }).catch(() => {});

          earlyAlertsQueued += 1;
        }
      }
    }

    await recordAuditLog({
      actorUserId: rangerId,
      actorRole: 'RANGER',
      objectType: 'PredictionResult',
      objectId: rangerId,
      action: 'PREDICTIONS_REFRESHED',
      metadata: {
        processed: built.items.length,
        earlyAlertsQueued,
        source: remote ? 'INTELLIGENCE' : 'BASELINE',
      },
      requestId,
    });

    return {
      processed: built.items.length,
      earlyAlertsQueued,
      source: remote ? 'INTELLIGENCE' : 'BASELINE',
    };
  }
}
