import { prisma } from '../../config/prisma.js';
import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { hasActiveCareGrant } from '../../common/ownership.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import { removeReminderJobs } from '../../jobs/queues.js';
import { getLocalDayBoundsUtc } from './schedule-time.js';
import { DosesRepository } from './doses.repository.js';

const MAX_FUTURE_TAKE_SKEW_MS = 15 * 60_000;
const MAX_PAST_TAKE_AGE_MS = 7 * 86_400_000;

function mapEvent(ev) {
  return {
    id: ev.id,
    occurrenceId: ev.occurrenceId,
    actorUserId: ev.actorUserId,
    action: ev.action,
    recordedAt: ev.recordedAt.toISOString(),
    reason: ev.reason,
    metadata: ev.metadata ?? null,
  };
}

function mapOccurrence(occ) {
  const latestPred = occ.predictions?.[0] ?? null;
  return {
    id: occ.id,
    capsuleId: occ.capsuleId,
    ...(occ.capsule
      ? {
          capsuleName: occ.capsule.name,
          strength: occ.capsule.strength,
          unit: occ.capsule.unit,
          route: occ.capsule.route,
        }
      : {}),
    quantityPerDose: occ.schedule?.quantityPerDose,
    snoozedUntil: occ.reminders?.find((reminder) => reminder.type === 'SNOOZED' && reminder.state === 'PENDING')?.plannedAt.toISOString(),
    scheduleId: occ.scheduleId,
    scheduleVersion: occ.scheduleVersion,
    dueAt: occ.dueAt.toISOString(),
    localDate: occ.localDate,
    status: occ.status,
    takenAt: occ.takenAt ? occ.takenAt.toISOString() : null,
    finalizedAt: occ.finalizedAt ? occ.finalizedAt.toISOString() : null,
    ...(occ.predictions !== undefined
      ? {
          latestPrediction: latestPred
            ? {
                probability: latestPred.probability,
                riskBand: latestPred.riskBand,
                predictedAt: latestPred.predictedAt.toISOString(),
              }
            : null,
        }
      : {}),
  };
}

export class DoseService {
  constructor(repo = new DosesRepository()) {
    this.repo = repo;
  }

  async today(rangerId, now = new Date()) {
    const timezone = await this.repo.getRangerTimezone(rangerId);
    const { localDate, startUtc, endUtc } = getLocalDayBoundsUtc(now, timezone);

    const rows = await this.repo.findTodayOccurrences(rangerId, startUtc, endUtc);
    const grouped = {
      localDate,
      timezone,
      overdue: [],
      upcoming: [],
      taken: [],
      missed: [],
      skipped: [],
    };

    for (const row of rows) {
      const mapped = mapOccurrence(row);
      if (row.status === 'TAKEN') {
        grouped.taken.push(mapped);
      } else if (row.status === 'MISSED') {
        grouped.missed.push(mapped);
      } else if (row.status === 'SKIPPED') {
        grouped.skipped.push(mapped);
      } else if (row.dueAt < now) {
        grouped.overdue.push(mapped);
      } else {
        grouped.upcoming.push(mapped);
      }
    }

    return grouped;
  }

  async list(rangerId, query) {
    const now = new Date();
    const from = query.from ? new Date(query.from) : new Date(now.getTime() - 7 * 86_400_000);
    const to = query.to ? new Date(query.to) : new Date(now.getTime() + 7 * 86_400_000);

    if (from > to) {
      throw AppError.unprocessable('from must be on or before to');
    }

    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const rows = await this.repo.listOccurrences({
      rangerId,
      from,
      to,
      status: query.status,
      capsuleId: query.capsuleId,
      limit: query.limit,
      cursor: decodedCursor,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      dueAt: row.dueAt.toISOString(),
      id: row.id,
    }));

    return {
      items: items.map(mapOccurrence),
      nextCursor,
    };
  }

  async get(rangerId, occurrenceId) {
    const detail = await this.repo.findOccurrenceDetail(occurrenceId, rangerId);
    if (!detail) {
      throw AppError.notFound('Dose occurrence not found');
    }

    return {
      ...mapOccurrence(detail),
      events: detail.events.map(mapEvent),
      reminders: detail.reminders.map((r) => ({
        id: r.id,
        type: r.type,
        plannedAt: r.plannedAt.toISOString(),
        deliveredAt: r.deliveredAt ? r.deliveredAt.toISOString() : null,
        state: r.state,
        snoozeCount: r.snoozeCount,
        channel: r.channel,
      })),
    };
  }

  async markTaken(rangerId, occurrenceId, input, requestId) {
    const now = new Date();
    const takenAt = input?.takenAt ? new Date(input.takenAt) : now;

    if (takenAt.getTime() > now.getTime() + MAX_FUTURE_TAKE_SKEW_MS) {
      throw AppError.unprocessable('takenAt cannot be significantly in the future');
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.doseOccurrence.findFirst({
        where: { id: occurrenceId, rangerId },
        include: {
          capsule: { select: { id: true, name: true, strength: true, unit: true, route: true } },
        },
      });

      if (!existing) {
        throw AppError.notFound('Dose occurrence not found');
      }

      if (takenAt.getTime() < existing.dueAt.getTime() - MAX_PAST_TAKE_AGE_MS) {
        throw AppError.unprocessable('takenAt is outside the valid dosing window');
      }

      const updated = await tx.doseOccurrence.updateMany({
        where: {
          id: occurrenceId,
          rangerId,
          status: 'SCHEDULED',
        },
        data: {
          status: 'TAKEN',
          takenAt,
          finalizedAt: now,
        },
      });

      if (updated.count === 0) {
        throw AppError.conflict(
          'Dose is already finalized; use POST /doses/:id/correct to amend it',
        );
      }

      const event = await tx.doseEvent.create({
        data: {
          occurrenceId,
          actorUserId: rangerId,
          action: 'TAKEN',
          recordedAt: now,
          reason: input?.notes ?? null,
        },
      });

      const cancelledReminders = await tx.reminder.findMany({
        where: { occurrenceId, state: { in: ['PENDING', 'SNOOZED'] } },
        select: { dedupeKey: true },
      });

      await tx.reminder.updateMany({
        where: {
          occurrenceId,
          state: { in: ['PENDING', 'SNOOZED'] },
        },
        data: { state: 'CANCELLED' },
      });

      const refreshed = await tx.doseOccurrence.findUnique({
        where: { id: occurrenceId },
        include: {
          capsule: { select: { id: true, name: true, strength: true, unit: true, route: true } },
        },
      });

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'DoseOccurrence',
          objectId: occurrenceId,
          action: 'DOSE_MARKED_TAKEN',
          metadata: { capsuleId: existing.capsuleId },
          requestId,
        },
        tx,
      );

      return {
        occurrence: refreshed,
        event,
        cancelledKeys: cancelledReminders.map((r) => r.dedupeKey),
      };
    });

    await removeReminderJobs(result.cancelledKeys).catch(() => {});

    return {
      occurrence: mapOccurrence(result.occurrence),
      event: mapEvent(result.event),
    };
  }

  async skip(rangerId, occurrenceId, input, requestId) {
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.doseOccurrence.findFirst({
        where: { id: occurrenceId, rangerId },
        select: { id: true, capsuleId: true },
      });

      if (!existing) {
        throw AppError.notFound('Dose occurrence not found');
      }

      const updated = await tx.doseOccurrence.updateMany({
        where: {
          id: occurrenceId,
          rangerId,
          status: 'SCHEDULED',
        },
        data: {
          status: 'SKIPPED',
          finalizedAt: now,
        },
      });

      if (updated.count === 0) {
        throw AppError.conflict(
          'Dose is already finalized; use POST /doses/:id/correct to amend it',
        );
      }

      const event = await tx.doseEvent.create({
        data: {
          occurrenceId,
          actorUserId: rangerId,
          action: 'SKIPPED',
          recordedAt: now,
          reason: input?.reason ?? null,
        },
      });

      const cancelledReminders = await tx.reminder.findMany({
        where: { occurrenceId, state: { in: ['PENDING', 'SNOOZED'] } },
        select: { dedupeKey: true },
      });

      await tx.reminder.updateMany({
        where: {
          occurrenceId,
          state: { in: ['PENDING', 'SNOOZED'] },
        },
        data: { state: 'CANCELLED' },
      });

      const refreshed = await tx.doseOccurrence.findUnique({
        where: { id: occurrenceId },
        include: {
          capsule: { select: { id: true, name: true, strength: true, unit: true, route: true } },
        },
      });

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'DoseOccurrence',
          objectId: occurrenceId,
          action: 'DOSE_SKIPPED',
          metadata: { capsuleId: existing.capsuleId },
          requestId,
        },
        tx,
      );

      return {
        occurrence: refreshed,
        event,
        cancelledKeys: cancelledReminders.map((r) => r.dedupeKey),
      };
    });

    await removeReminderJobs(result.cancelledKeys).catch(() => {});

    return {
      occurrence: mapOccurrence(result.occurrence),
      event: mapEvent(result.event),
    };
  }

  async correct(actor, occurrenceId, input, requestId) {
    const existing = await this.repo.findOccurrenceById(occurrenceId);
    if (!existing) {
      throw AppError.notFound('Dose occurrence not found');
    }

    if (actor.role === 'RANGER') {
      if (existing.rangerId !== actor.userId) {
        throw AppError.notFound('Dose occurrence not found');
      }
    } else if (actor.role === 'DOCTOR') {
      const profile = await prisma.doctorProfile.findUnique({
        where: { userId: actor.userId },
        select: { verificationStatus: true },
      });
      if (!profile || profile.verificationStatus !== 'VERIFIED') {
        throw AppError.forbidden('Doctor account is not verified');
      }
      const granted = await hasActiveCareGrant(existing.rangerId, actor.userId, 'MEDICATIONS');
      if (!granted) {
        throw AppError.forbidden('Active MEDICATIONS CareGrant required');
      }
    } else {
      throw AppError.forbidden('Insufficient permissions to correct dose');
    }

    const now = new Date();
    const resolvedTakenAt =
      input.newStatus === 'TAKEN'
        ? input.takenAt
          ? new Date(input.takenAt)
          : existing.takenAt ?? now
        : null;
    const resolvedFinalizedAt = input.newStatus === 'SCHEDULED' ? null : now;

    if (resolvedTakenAt && resolvedTakenAt.getTime() > now.getTime() + MAX_FUTURE_TAKE_SKEW_MS) {
      throw AppError.unprocessable('takenAt cannot be significantly in the future');
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.doseOccurrence.update({
        where: { id: occurrenceId },
        data: {
          status: input.newStatus,
          takenAt: resolvedTakenAt,
          finalizedAt: resolvedFinalizedAt,
        },
        include: {
          capsule: { select: { id: true, name: true, strength: true, unit: true, route: true } },
        },
      });

      const event = await tx.doseEvent.create({
        data: {
          occurrenceId,
          actorUserId: actor.userId,
          action: 'CORRECTED',
          recordedAt: now,
          reason: input.reason,
          metadata: {
            previousStatus: existing.status,
            newStatus: input.newStatus,
          },
        },
      });

      await recordAuditLog(
        {
          actorUserId: actor.userId,
          actorRole: actor.role,
          objectType: 'DoseOccurrence',
          objectId: occurrenceId,
          action: 'DOSE_CORRECTED',
          metadata: {
            previousStatus: existing.status,
            newStatus: input.newStatus,
          },
          requestId,
        },
        tx,
      );

      return { occurrence: updated, event };
    });

    return {
      occurrence: mapOccurrence(result.occurrence),
      event: mapEvent(result.event),
    };
  }

  async history(rangerId, capsuleId, query) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from > to) {
      throw AppError.unprocessable('from must be on or before to');
    }

    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const result = await this.repo.findCapsuleHistory({
      capsuleId,
      rangerId,
      from,
      to,
      limit: query.limit,
      cursor: decodedCursor,
    });

    if (!result) {
      throw AppError.notFound('Capsule not found');
    }

    const { items, nextCursor } = paginateRows(result.rows, query.limit, (row) => ({
      dueAt: row.dueAt.toISOString(),
      id: row.id,
    }));

    return {
      capsule: result.capsule,
      items: items.map((occ) => ({
        ...mapOccurrence(occ),
        events: occ.events.map(mapEvent),
      })),
      nextCursor,
    };
  }

  /**
   * Marks due SCHEDULED occurrences as MISSED once past the grace period.
   * Uses conditional status updates inside a transaction so concurrent markTaken calls never collide.
   */
  async finalizeMissedDoses({ asOf = new Date(), graceMinutes = 60 } = {}) {
    const cutoff = new Date(asOf.getTime() - graceMinutes * 60_000);
    const candidates = await prisma.doseOccurrence.findMany({
      where: {
        status: 'SCHEDULED',
        dueAt: { lte: cutoff },
      },
      select: { id: true, rangerId: true, capsuleId: true },
      take: 500,
    });

    let finalizedCount = 0;
    for (const candidate of candidates) {
      const won = await prisma.$transaction(async (tx) => {
        const res = await tx.doseOccurrence.updateMany({
          where: { id: candidate.id, status: 'SCHEDULED' },
          data: { status: 'MISSED', finalizedAt: asOf },
        });
        if (res.count === 0) {
          return false;
        }
        await tx.doseEvent.create({
          data: {
            occurrenceId: candidate.id,
            actorUserId: candidate.rangerId,
            action: 'AUTO_MISSED',
            recordedAt: asOf,
            metadata: { graceMinutes },
          },
        });
        await tx.reminder.updateMany({
          where: {
            occurrenceId: candidate.id,
            state: { in: ['PENDING', 'SNOOZED'] },
          },
          data: { state: 'CANCELLED' },
        });
        return true;
      });

      if (won) {
        finalizedCount += 1;
      }
    }

    return { checked: candidates.length, finalizedCount };
  }
}
