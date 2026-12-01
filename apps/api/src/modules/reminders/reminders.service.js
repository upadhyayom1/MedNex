import { prisma } from '../../config/prisma.js';
import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { enqueueReminderJob, removeReminderJobs } from '../../jobs/queues.js';
import { getZonedParts, localDateTimeToUtc, addDaysToLocalDate, formatLocalDate } from '../doses/schedule-time.js';

export const MAX_SNOOZE_COUNT = 3;
export const MAX_SNOOZE_AFTER_DUE_MS = 4 * 3_600_000;
const HIGH_URGENCY_TYPES = new Set(['HIGH_RISK_EARLY', 'MISSED', 'URGENT_CARE', 'APPOINTMENT_ALERT']);

function toMinutesOfDay(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Checks whether `date` falls inside [quietHoursStart, quietHoursEnd) in `timeZone`.
 * High-urgency notices bypass quiet hours per product safety policy.
 */
export function isQuietHoursActive({ date, timeZone, quietHoursStart, quietHoursEnd, reminderType }) {
  if (reminderType && HIGH_URGENCY_TYPES.has(reminderType)) {
    return false;
  }
  if (!quietHoursStart || !quietHoursEnd) {
    return false;
  }

  const parts = getZonedParts(date, timeZone);
  const currentMins = parts.hour * 60 + parts.minute;
  const startMins = toMinutesOfDay(quietHoursStart);
  const endMins = toMinutesOfDay(quietHoursEnd);

  if (startMins < endMins) {
    return currentMins >= startMins && currentMins < endMins;
  }
  // Wraps midnight (e.g. 22:00 -> 07:00)
  return currentMins >= startMins || currentMins < endMins;
}

export function getQuietHoursEndUtc({ date, timeZone, quietHoursStart, quietHoursEnd }) {
  if (!quietHoursStart || !quietHoursEnd) {
    return null;
  }
  const parts = getZonedParts(date, timeZone);
  const currentDate = formatLocalDate(parts);
  const currentMins = parts.hour * 60 + parts.minute;
  const startMins = toMinutesOfDay(quietHoursStart);
  const endMins = toMinutesOfDay(quietHoursEnd);

  let targetDate = currentDate;
  if (startMins > endMins && currentMins >= startMins) {
    targetDate = addDaysToLocalDate(currentDate, 1);
  }
  return localDateTimeToUtc(targetDate, quietHoursEnd, timeZone).utcDate;
}

export function resolveChannelsEnum(channels) {
  const set = new Set(channels);
  if (set.has('IN_APP') && set.has('WEB_PUSH')) return 'BOTH';
  if (set.has('WEB_PUSH')) return 'WEB_PUSH';
  return 'IN_APP';
}

export class ReminderService {
  normalizePreferences(profile) {
    const raw = profile?.notificationPreferences ?? {};
    return {
      leadMinutes: typeof raw.leadMinutes === 'number' ? raw.leadMinutes : 15,
      quietHoursStart: raw.quietHoursStart ?? null,
      quietHoursEnd: raw.quietHoursEnd ?? null,
      channels: Array.isArray(raw.channels) && raw.channels.length > 0
        ? raw.channels
        : ['IN_APP', 'WEB_PUSH'],
      revealMedicationNameInPush: Boolean(raw.revealMedicationNameInPush),
    };
  }

  async getSettings(rangerId) {
    const profile = await prisma.rangerProfile.findUnique({
      where: { userId: rangerId },
      select: { timezone: true, notificationPreferences: true },
    });
    if (!profile) {
      throw AppError.notFound('Ranger profile not found');
    }

    return {
      timezone: profile.timezone,
      ...this.normalizePreferences(profile),
    };
  }

  async updateSettings(rangerId, input, requestId) {
    const profile = await prisma.rangerProfile.findUnique({
      where: { userId: rangerId },
      select: { timezone: true, notificationPreferences: true },
    });
    if (!profile) {
      throw AppError.notFound('Ranger profile not found');
    }

    const updatedPrefs = {
      ...(profile.notificationPreferences ?? {}),
      leadMinutes: input.leadMinutes,
      quietHoursStart: input.quietHoursStart,
      quietHoursEnd: input.quietHoursEnd,
      channels: [...new Set(input.channels)],
      revealMedicationNameInPush: input.revealMedicationNameInPush,
    };

    const channelEnum = resolveChannelsEnum(updatedPrefs.channels);
    const now = new Date();

    const rescheduled = await prisma.$transaction(async (tx) => {
      await tx.rangerProfile.update({
        where: { userId: rangerId },
        data: { notificationPreferences: updatedPrefs },
      });

      const pendingUpcoming = await tx.reminder.findMany({
        where: {
          rangerId,
          type: 'UPCOMING',
          state: 'PENDING',
          occurrence: {
            status: 'SCHEDULED',
            dueAt: { gt: now },
          },
        },
        include: {
          occurrence: { select: { dueAt: true, scheduleVersion: true } },
        },
      });

      for (const rem of pendingUpcoming) {
        const newPlannedAt = new Date(
          Math.max(now.getTime(), rem.occurrence.dueAt.getTime() - updatedPrefs.leadMinutes * 60_000),
        );
        await tx.reminder.update({
          where: { id: rem.id },
          data: {
            plannedAt: newPlannedAt,
            channel: channelEnum,
          },
        });
      }

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'RangerProfile',
          objectId: rangerId,
          action: 'REMINDER_SETTINGS_UPDATED',
          metadata: {
            leadMinutes: updatedPrefs.leadMinutes,
            rescheduledCount: pendingUpcoming.length,
          },
          requestId,
        },
        tx,
      );

      return pendingUpcoming.map((r) => ({
        ...r,
        plannedAt: new Date(
          Math.max(now.getTime(), r.occurrence.dueAt.getTime() - updatedPrefs.leadMinutes * 60_000),
        ),
      }));
    });

    // Re-queue delayed jobs outside transaction safely
    for (const rem of rescheduled) {
      await enqueueReminderJob({
        reminderId: rem.id,
        occurrenceId: rem.occurrenceId,
        rangerId,
        scheduleVersion: rem.scheduleVersion,
        type: rem.type,
        plannedAt: rem.plannedAt,
        dedupeKey: rem.dedupeKey,
      }).catch(() => {});
    }

    return {
      timezone: profile.timezone,
      ...updatedPrefs,
      rescheduledCount: rescheduled.length,
    };
  }

  async snooze(rangerId, occurrenceId, input, requestId) {
    const now = new Date();
    const snoozedUntil = new Date(now.getTime() + input.minutes * 60_000);

    const outcome = await prisma.$transaction(async (tx) => {
      const occurrence = await tx.doseOccurrence.findFirst({
        where: { id: occurrenceId, rangerId },
        include: {
          capsule: { select: { id: true, status: true, deletedAt: true } },
          reminders: {
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (!occurrence || occurrence.capsule.deletedAt !== null) {
        throw AppError.notFound('Dose occurrence not found');
      }

      if (occurrence.capsule.status !== 'ACTIVE') {
        throw AppError.conflict('Cannot snooze a paused or archived capsule');
      }

      if (occurrence.status !== 'SCHEDULED') {
        throw AppError.conflict('Only scheduled doses can be snoozed');
      }

      const currentMaxSnooze = occurrence.reminders.reduce(
        (max, r) => Math.max(max, r.snoozeCount),
        0,
      );
      if (currentMaxSnooze >= MAX_SNOOZE_COUNT) {
        throw AppError.unprocessable(`Maximum snooze limit (${MAX_SNOOZE_COUNT}) reached for this dose`);
      }

      // Safety rule 1: cannot snooze past max post-due window
      const maxSafetyAt = new Date(
        Math.max(now.getTime(), occurrence.dueAt.getTime()) + MAX_SNOOZE_AFTER_DUE_MS,
      );
      if (snoozedUntil > maxSafetyAt) {
        throw AppError.unprocessable('Snooze duration exceeds safe reminder window');
      }

      // Safety rule 2: cannot snooze past the next scheduled occurrence of the same capsule
      const nextOccurrence = await tx.doseOccurrence.findFirst({
        where: {
          capsuleId: occurrence.capsuleId,
          dueAt: { gt: occurrence.dueAt },
          status: 'SCHEDULED',
        },
        orderBy: { dueAt: 'asc' },
        select: { dueAt: true },
      });

      if (nextOccurrence && snoozedUntil >= nextOccurrence.dueAt) {
        throw AppError.unprocessable('Cannot snooze past the next scheduled dose');
      }

      const activeReminders = occurrence.reminders.filter(
        (r) => r.state === 'PENDING' || r.state === 'SNOOZED',
      );
      const cancelledKeys = activeReminders.map((r) => r.dedupeKey);

      if (activeReminders.length > 0) {
        await tx.reminder.updateMany({
          where: { id: { in: activeReminders.map((r) => r.id) } },
          data: { state: 'CANCELLED' },
        });
      }

      const nextSnoozeCount = currentMaxSnooze + 1;
      const dedupeKey = `snoozed:${occurrence.id}:v${occurrence.scheduleVersion}:s${nextSnoozeCount}`;

      const profile = await tx.rangerProfile.findUnique({
        where: { userId: rangerId },
        select: { notificationPreferences: true },
      });
      const prefs = this.normalizePreferences(profile);

      const snoozedReminder = await tx.reminder.create({
        data: {
          occurrenceId: occurrence.id,
          rangerId,
          type: 'SNOOZED',
          plannedAt: snoozedUntil,
          state: 'PENDING',
          snoozeCount: nextSnoozeCount,
          channel: resolveChannelsEnum(prefs.channels),
          dedupeKey,
          scheduleVersion: occurrence.scheduleVersion,
        },
      });

      const event = await tx.doseEvent.create({
        data: {
          occurrenceId: occurrence.id,
          actorUserId: rangerId,
          action: 'SNOOZED',
          recordedAt: now,
          reason: input.reason ?? null,
          metadata: {
            minutes: input.minutes,
            snoozedUntil: snoozedUntil.toISOString(),
            snoozeCount: nextSnoozeCount,
          },
        },
      });

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'Reminder',
          objectId: snoozedReminder.id,
          action: 'DOSE_REMINDER_SNOOZED',
          metadata: {
            occurrenceId: occurrence.id,
            minutes: input.minutes,
            snoozeCount: nextSnoozeCount,
          },
          requestId,
        },
        tx,
      );

      return { snoozedReminder, cancelledKeys, event, occurrence };
    });

    await removeReminderJobs(outcome.cancelledKeys).catch(() => {});
    await enqueueReminderJob({
      reminderId: outcome.snoozedReminder.id,
      occurrenceId: outcome.occurrence.id,
      rangerId,
      scheduleVersion: outcome.occurrence.scheduleVersion,
      type: outcome.snoozedReminder.type,
      plannedAt: outcome.snoozedReminder.plannedAt,
      dedupeKey: outcome.snoozedReminder.dedupeKey,
    }).catch(() => {});

    return {
      reminderId: outcome.snoozedReminder.id,
      occurrenceId: outcome.occurrence.id,
      originalDueAt: outcome.occurrence.dueAt.toISOString(),
      snoozedUntil: outcome.snoozedReminder.plannedAt.toISOString(),
      snoozeCount: outcome.snoozedReminder.snoozeCount,
      remainingSnoozes: MAX_SNOOZE_COUNT - outcome.snoozedReminder.snoozeCount,
      eventId: outcome.event.id,
    };
  }
}
