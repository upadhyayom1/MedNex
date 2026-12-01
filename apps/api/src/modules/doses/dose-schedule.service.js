import crypto from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { isValidIanaTimezone } from '../../common/validation.js';
import { enqueueReminderJob, removeReminderJobs } from '../../jobs/queues.js';
import { calculateScheduleOccurrences } from './schedule-time.js';

export const DEFAULT_MATERIALIZE_DAYS = 30;
const DEFAULT_LEAD_MINUTES = 15;

export class DoseScheduleService {
  validateRule(input) {
    if (input.timezone && !isValidIanaTimezone(input.timezone)) {
      throw AppError.validation('Invalid IANA timezone');
    }

    if (input.recurrenceType !== 'AS_NEEDED' && !input.localTimes?.length) {
      throw AppError.unprocessable('At least one local time is required');
    }

    if (input.recurrenceType === 'WEEKLY' && (!input.daysOfWeek || input.daysOfWeek.length === 0)) {
      throw AppError.unprocessable('daysOfWeek is required for WEEKLY recurrence');
    }

    if (
      input.recurrenceType === 'INTERVAL_DAYS' &&
      (!input.intervalDays || input.intervalDays < 1)
    ) {
      throw AppError.unprocessable('intervalDays >= 1 is required for INTERVAL_DAYS recurrence');
    }
  }

  calculateOccurrences(params) {
    return params.recurrenceType === 'AS_NEEDED' ? [] : calculateScheduleOccurrences(params);
  }

  async cancelFutureJobs({ capsuleId, fromUtc, tx = prisma }) {
    const futureUnfinalized = await tx.doseOccurrence.findMany({
      where: {
        capsuleId,
        status: 'SCHEDULED',
        dueAt: { gte: fromUtc },
      },
      select: { id: true },
    });

    if (futureUnfinalized.length === 0) {
      return { cancelledOccurrences: 0 };
    }

    const ids = futureUnfinalized.map((o) => o.id);

    const pendingReminders = await tx.reminder.findMany({
      where: {
        occurrenceId: { in: ids },
        state: { in: ['PENDING', 'SNOOZED'] },
      },
      select: { dedupeKey: true },
    });

    await tx.reminder.updateMany({
      where: {
        occurrenceId: { in: ids },
        state: { in: ['PENDING', 'SNOOZED'] },
      },
      data: { state: 'CANCELLED' },
    });

    await removeReminderJobs(pendingReminders.map((r) => r.dedupeKey)).catch(() => {});

    await tx.calendarEventLink.updateMany({
      where: {
        internalType: 'DOSE',
        internalId: { in: ids },
        syncState: { not: 'DELETED' },
      },
      data: { syncState: 'DELETED' },
    });

    const deleted = await tx.doseOccurrence.deleteMany({
      where: {
        id: { in: ids },
        status: 'SCHEDULED',
      },
    });

    return { cancelledOccurrences: deleted.count };
  }

  async materializeWindow({
    capsule,
    schedule,
    fromUtc = new Date(),
    windowDays = DEFAULT_MATERIALIZE_DAYS,
    leadMinutes = DEFAULT_LEAD_MINUTES,
    tx = prisma,
  }) {
    if (capsule.status !== 'ACTIVE' || capsule.deletedAt !== null) {
      return [];
    }

    const effectiveFrom =
      schedule.effectiveFrom > fromUtc ? schedule.effectiveFrom : fromUtc;
    const windowEndUtc = new Date(fromUtc.getTime() + windowDays * 86_400_000);

    const planned = this.calculateOccurrences({
      timezone: schedule.timezone,
      localTimes: schedule.localTimes,
      recurrenceType: schedule.recurrenceType,
      daysOfWeek: schedule.daysOfWeek,
      intervalDays: schedule.intervalDays ?? 1,
      capsuleStartDate: capsule.startDate,
      capsuleEndDate: capsule.endDate,
      effectiveFrom,
      effectiveTo: schedule.effectiveTo,
      windowEndUtc,
    });

    if (planned.length === 0) {
      return [];
    }

    // Avoid recreating occurrences at due times that were already finalized under an earlier schedule.
    const existingFinalized = await tx.doseOccurrence.findMany({
      where: {
        capsuleId: capsule.id,
        dueAt: { in: planned.map((p) => p.dueAt) },
        status: { not: 'SCHEDULED' },
      },
      select: { dueAt: true },
    });
    const finalizedSet = new Set(existingFinalized.map((o) => o.dueAt.getTime()));

    const toCreate = planned.filter((p) => !finalizedSet.has(p.dueAt.getTime()));
    if (toCreate.length === 0) {
      return [];
    }

    await tx.doseOccurrence.createMany({
      data: toCreate.map((item) => ({
        capsuleId: capsule.id,
        scheduleId: schedule.id,
        rangerId: capsule.rangerId,
        scheduleVersion: schedule.version,
        dueAt: item.dueAt,
        localDate: item.localDate,
        status: 'SCHEDULED',
      })),
      skipDuplicates: true,
    });

    const materialized = await tx.doseOccurrence.findMany({
      where: {
        scheduleId: schedule.id,
        dueAt: { in: toCreate.map((p) => p.dueAt) },
        status: 'SCHEDULED',
      },
      orderBy: { dueAt: 'asc' },
    });

    if (capsule.reminderEnabled === false) return materialized;

    const now = new Date();
    const reminderRows = materialized
      .filter((occ) => occ.dueAt > now)
      .map((occ) => {
        const plannedAt = new Date(
          Math.max(now.getTime(), occ.dueAt.getTime() - leadMinutes * 60_000),
        );
        return {
          id: crypto.randomUUID(),
          occurrenceId: occ.id,
          rangerId: capsule.rangerId,
          type: 'UPCOMING',
          plannedAt,
          state: 'PENDING',
          channel: 'BOTH',
          dedupeKey: `upcoming:${occ.id}:v${schedule.version}`,
          scheduleVersion: schedule.version,
        };
      });

    if (reminderRows.length > 0) {
      await tx.reminder.createMany({
        data: reminderRows,
        skipDuplicates: true,
      });

      const horizon = new Date(now.getTime() + 48 * 3_600_000);
      for (const rem of reminderRows) {
        if (rem.plannedAt <= horizon) {
          await enqueueReminderJob({
            reminderId: rem.id,
            occurrenceId: rem.occurrenceId,
            rangerId: rem.rangerId,
            scheduleVersion: rem.scheduleVersion,
            type: rem.type,
            plannedAt: rem.plannedAt,
            dedupeKey: rem.dedupeKey,
          }).catch(() => {});
        }
      }
    }

    return materialized;
  }

  async replace(rangerId, capsuleId, input, requestId) {
    this.validateRule(input);

    const capsule = await prisma.capsule.findUnique({
      where: { id: capsuleId },
      include: {
        ranger: {
          select: {
            rangerProfile: {
              select: { timezone: true, notificationPreferences: true },
            },
          },
        },
        schedules: {
          orderBy: { version: 'desc' },
          take: 1,
        },
      },
    });

    if (!capsule || capsule.rangerId !== rangerId || capsule.deletedAt !== null) {
      throw AppError.notFound('Capsule not found');
    }

    const effectiveFrom = input.effectiveFrom ? new Date(input.effectiveFrom) : new Date();
    const resolvedTimezone =
      input.timezone ?? capsule.ranger?.rangerProfile?.timezone ?? 'UTC';
    const leadMinutes =
      Number(capsule.ranger?.rangerProfile?.notificationPreferences?.leadMinutes) ||
      DEFAULT_LEAD_MINUTES;

    const latestVersion = capsule.schedules[0]?.version ?? 0;

    const result = await prisma.$transaction(async (tx) => {
      await tx.doseSchedule.updateMany({
        where: { capsuleId, isActive: true },
        data: { isActive: false, effectiveTo: effectiveFrom },
      });

      const newSchedule = await tx.doseSchedule.create({
        data: {
          capsuleId,
          version: latestVersion + 1,
          timezone: resolvedTimezone,
          localTimes: [...new Set(input.localTimes)].sort(),
          recurrenceType: input.recurrenceType,
          daysOfWeek: input.recurrenceType === 'WEEKLY' ? [...new Set(input.daysOfWeek)].sort() : [],
          intervalDays: input.recurrenceType === 'INTERVAL_DAYS' ? input.intervalDays : null,
          quantityPerDose: input.quantityPerDose ?? 1,
          effectiveFrom,
          effectiveTo: input.effectiveTo ? new Date(input.effectiveTo) : null,
          isActive: true,
        },
      });

      const cancelled = await this.cancelFutureJobs({
        capsuleId,
        fromUtc: effectiveFrom,
        tx,
      });

      const occurrences = await this.materializeWindow({
        capsule,
        schedule: newSchedule,
        fromUtc: effectiveFrom,
        leadMinutes,
        tx,
      });

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'DoseSchedule',
          objectId: newSchedule.id,
          action: 'CAPSULE_SCHEDULE_REPLACED',
          metadata: {
            capsuleId,
            previousVersion: latestVersion,
            newVersion: newSchedule.version,
            cancelledOccurrences: cancelled.cancelledOccurrences,
            materializedCount: occurrences.length,
          },
          requestId,
        },
        tx,
      );

      return { schedule: newSchedule, nextOccurrences: occurrences.slice(0, 10) };
    });

    return result;
  }

  async recalculateForTimezoneChange({ rangerId, previousTimezone, newTimezone }) {
    const capsules = await prisma.capsule.findMany({
      where: {
        rangerId,
        deletedAt: null,
        status: 'ACTIVE',
      },
      include: {
        schedules: {
          where: { isActive: true },
          take: 1,
        },
      },
    });

    const now = new Date();
    for (const capsule of capsules) {
      const activeSchedule = capsule.schedules[0];
      if (!activeSchedule) {
        continue;
      }
      if (activeSchedule.timezone !== previousTimezone) {
        continue;
      }

      await prisma.$transaction(async (tx) => {
        await tx.doseSchedule.update({
          where: { id: activeSchedule.id },
          data: { isActive: false, effectiveTo: now },
        });

        const nextSchedule = await tx.doseSchedule.create({
          data: {
            capsuleId: capsule.id,
            version: activeSchedule.version + 1,
            timezone: newTimezone,
            localTimes: activeSchedule.localTimes,
            recurrenceType: activeSchedule.recurrenceType,
            daysOfWeek: activeSchedule.daysOfWeek,
            intervalDays: activeSchedule.intervalDays,
            quantityPerDose: activeSchedule.quantityPerDose,
            effectiveFrom: now,
            effectiveTo: activeSchedule.effectiveTo,
            isActive: true,
          },
        });

        await this.cancelFutureJobs({ capsuleId: capsule.id, fromUtc: now, tx });
        await this.materializeWindow({
          capsule,
          schedule: nextSchedule,
          fromUtc: now,
          tx,
        });
      });
    }
  }

  async replenishRollingWindows(windowDays = DEFAULT_MATERIALIZE_DAYS) {
    const activeCapsules = await prisma.capsule.findMany({
      where: { status: 'ACTIVE', deletedAt: null },
      include: {
        schedules: { where: { isActive: true }, take: 1 },
      },
    });

    let createdTotal = 0;
    const now = new Date();
    for (const capsule of activeCapsules) {
      const activeSchedule = capsule.schedules[0];
      if (!activeSchedule) {
        continue;
      }
      const created = await this.materializeWindow({
        capsule,
        schedule: activeSchedule,
        fromUtc: now,
        windowDays,
      });
      createdTotal += created.length;
    }
    return { capsulesProcessed: activeCapsules.length, occurrencesCreated: createdTotal };
  }
}
