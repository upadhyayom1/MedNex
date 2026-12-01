import { prisma } from '../../config/prisma.js';
import { logger } from '../../config/logger.js';
import { WebPushClient } from '../../integrations/web-push/web-push.client.js';
import { NotificationService } from '../../modules/notifications/notifications.service.js';
import { PushService } from '../../modules/notifications/push.service.js';
import {
  getQuietHoursEndUtc,
  isQuietHoursActive,
  ReminderService,
} from '../../modules/reminders/reminders.service.js';
import { enqueueReminderJob, getQueue, QUEUE_NAMES, toBullJobId } from '../queues.js';

const reminderServiceHelper = new ReminderService();

export async function queueUpcomingReminder(reminder) {
  return enqueueReminderJob({
    reminderId: reminder.id,
    occurrenceId: reminder.occurrenceId,
    rangerId: reminder.rangerId,
    scheduleVersion: reminder.scheduleVersion,
    type: reminder.type,
    plannedAt: reminder.plannedAt,
    dedupeKey: reminder.dedupeKey,
  });
}

function buildReminderContent({ reminderType, capsule, occurrence, revealName }) {
  const medLabel = `${capsule.name} (${capsule.strength} ${capsule.unit})`;

  if (reminderType === 'MISSED') {
    return {
      category: 'DOSE_MISSED',
      inAppTitle: 'Missed dose logged',
      inAppBody: `Your scheduled dose for ${medLabel} at ${occurrence.dueAt.toISOString()} was marked missed.`,
      pushTitle: 'Ranger Med-Core Alert',
      pushBody: revealName
        ? `Missed dose: ${medLabel}. Check your schedule.`
        : 'A scheduled Ranger dose was missed. Open the app to review.',
    };
  }

  if (reminderType === 'HIGH_RISK_EARLY') {
    return {
      category: 'DOSE_HIGH_RISK_ALERT',
      inAppTitle: 'Early dose reminder',
      inAppBody: `Heads up: your ${medLabel} dose is coming up soon.`,
      pushTitle: 'Ranger Med-Core Priority Reminder',
      pushBody: revealName
        ? `Upcoming dose soon: ${medLabel}.`
        : 'Priority reminder: you have an upcoming scheduled dose soon.',
    };
  }

  return {
    category: reminderType === 'SNOOZED' ? 'DOSE_SNOOZED_REMINDER' : 'DOSE_UPCOMING',
    inAppTitle: reminderType === 'SNOOZED' ? 'Snoozed dose reminder' : 'Dose reminder',
    inAppBody: `Time for your ${medLabel} dose.`,
    pushTitle: 'Ranger Med-Core Reminder',
    pushBody: revealName
      ? `Scheduled dose due: ${medLabel}.`
      : 'You have a scheduled Ranger dose due.',
  };
}

export async function processReminderDelivery(
  jobData,
  {
    now = new Date(),
    webPushClient = new WebPushClient(),
    pushService = new PushService(),
    notificationService = new NotificationService(),
  } = {},
) {
  const reminder = await prisma.reminder.findUnique({
    where: { id: jobData.reminderId },
    include: {
      occurrence: {
        include: {
          capsule: true,
        },
      },
      ranger: {
        select: {
          id: true,
          rangerProfile: {
            select: {
              timezone: true,
              notificationPreferences: true,
            },
          },
        },
      },
    },
  });

  if (!reminder || reminder.state === 'CANCELLED' || reminder.state === 'SENT') {
    return { status: 'SKIPPED_STALE', reason: 'REMINDER_INACTIVE' };
  }

  const occurrence = reminder.occurrence;
  const capsule = occurrence?.capsule;

  if (!occurrence || !capsule || capsule.deletedAt !== null || capsule.status !== 'ACTIVE') {
    await prisma.reminder.update({
      where: { id: reminder.id },
      data: { state: 'CANCELLED' },
    });
    return { status: 'SKIPPED_STALE', reason: 'CAPSULE_INACTIVE' };
  }

  if (
    jobData.scheduleVersion !== undefined &&
    occurrence.scheduleVersion !== jobData.scheduleVersion
  ) {
    await prisma.reminder.update({
      where: { id: reminder.id },
      data: { state: 'CANCELLED' },
    });
    return { status: 'SKIPPED_STALE', reason: 'SCHEDULE_VERSION_MISMATCH' };
  }

  if (
    reminder.type !== 'MISSED' &&
    occurrence.status !== 'SCHEDULED'
  ) {
    await prisma.reminder.update({
      where: { id: reminder.id },
      data: { state: 'CANCELLED' },
    });
    return { status: 'SKIPPED_STALE', reason: 'OCCURRENCE_ALREADY_FINALIZED' };
  }

  const prefs = reminderServiceHelper.normalizePreferences(reminder.ranger?.rangerProfile);
  const timeZone = reminder.ranger?.rangerProfile?.timezone ?? 'UTC';

  const inQuietHours = isQuietHoursActive({
    date: now,
    timeZone,
    quietHoursStart: prefs.quietHoursStart,
    quietHoursEnd: prefs.quietHoursEnd,
    reminderType: reminder.type,
  });

  let allowPush = prefs.channels.includes('WEB_PUSH') && (reminder.channel === 'WEB_PUSH' || reminder.channel === 'BOTH');

  if (inQuietHours) {
    const quietEnd = getQuietHoursEndUtc({
      date: now,
      timeZone,
      quietHoursStart: prefs.quietHoursStart,
      quietHoursEnd: prefs.quietHoursEnd,
    });
    if (quietEnd && quietEnd > now && quietEnd < occurrence.dueAt) {
      await prisma.reminder.update({
        where: { id: reminder.id },
        data: { plannedAt: quietEnd },
      });
      await enqueueReminderJob({
        reminderId: reminder.id,
        occurrenceId: occurrence.id,
        rangerId: reminder.rangerId,
        scheduleVersion: occurrence.scheduleVersion,
        type: reminder.type,
        plannedAt: quietEnd,
        dedupeKey: `${reminder.dedupeKey}:qh`,
      }).catch(() => {});
      return { status: 'DEFERRED_QUIET_HOURS', deferredUntil: quietEnd.toISOString() };
    }
    // Past due or no room before dueAt during quiet hours: deliver silently in-app only.
    allowPush = false;
  }

  const content = buildReminderContent({
    reminderType: reminder.type,
    capsule,
    occurrence,
    revealName: prefs.revealMedicationNameInPush,
  });

  let pushDeliveredCount = 0;
  let pushAttemptedCount = 0;

  if (allowPush) {
    const subscriptions = await pushService.getActiveSubscriptionsForUser(reminder.rangerId);
    for (const sub of subscriptions) {
      pushAttemptedCount += 1;
      const result = await webPushClient.send(sub.subscription, {
        title: content.pushTitle,
        body: content.pushBody,
        data: {
          occurrenceId: occurrence.id,
          reminderId: reminder.id,
          category: content.category,
        },
      });
      if (result.sent) {
        pushDeliveredCount += 1;
        await pushService.markUsed(sub.id);
      } else if (result.expired) {
        await pushService.markExpired(sub.id);
      }
    }
  }

  // Always store an in-app notification fallback even when Web Push is unavailable or fails.
  const notification = await notificationService.createInApp({
    recipientId: reminder.rangerId,
    category: content.category,
    title: content.inAppTitle,
    body: content.inAppBody,
    payload: {
      occurrenceId: occurrence.id,
      capsuleId: capsule.id,
      reminderId: reminder.id,
      dueAt: occurrence.dueAt.toISOString(),
    },
    deliveryState: 'DELIVERED',
  });

  await prisma.reminder.update({
    where: { id: reminder.id },
    data: {
      state: 'SENT',
      deliveredAt: now,
    },
  });

  return {
    status: 'SENT',
    notificationId: notification.id,
    pushAttemptedCount,
    pushDeliveredCount,
    inAppFallbackUsed: pushDeliveredCount === 0,
  };
}

export async function sendUpcomingReminder(jobData, deps) {
  return processReminderDelivery(jobData, deps);
}

export async function sendMissedReminder(jobData, deps) {
  return processReminderDelivery(jobData, deps);
}

export async function sendHighRiskEarlyAlert(jobData, deps) {
  return processReminderDelivery(jobData, deps);
}

export async function retryDelivery(reminderId, deps) {
  const reminder = await prisma.reminder.findUnique({ where: { id: reminderId } });
  if (!reminder || reminder.state === 'CANCELLED' || reminder.state === 'SENT') {
    return { status: 'SKIPPED_STALE' };
  }
  return processReminderDelivery(
    {
      reminderId: reminder.id,
      occurrenceId: reminder.occurrenceId,
      rangerId: reminder.rangerId,
      scheduleVersion: reminder.scheduleVersion,
      type: reminder.type,
      dedupeKey: reminder.dedupeKey,
    },
    deps,
  );
}

/**
 * Daily reconciliation job:
 * 1. Cancels stale PENDING/SNOOZED reminders for finalized/archived/paused/version-changed doses.
 * 2. Re-queues active PENDING reminders in the next 48 hours whose BullMQ job is missing.
 */
export async function reconcileReminders({ asOf = new Date() } = {}) {
  const pending = await prisma.reminder.findMany({
    where: {
      state: { in: ['PENDING', 'SNOOZED'] },
    },
    include: {
      occurrence: {
        include: {
          capsule: { select: { status: true, deletedAt: true } },
        },
      },
    },
    take: 1000,
  });

  const staleIds = [];
  const toEnsureQueued = [];
  const horizon = new Date(asOf.getTime() + 48 * 3_600_000);

  for (const rem of pending) {
    const occ = rem.occurrence;
    const cap = occ?.capsule;
    const isStale =
      !occ ||
      !cap ||
      cap.deletedAt !== null ||
      cap.status !== 'ACTIVE' ||
      occ.scheduleVersion !== rem.scheduleVersion ||
      (rem.type !== 'MISSED' && occ.status !== 'SCHEDULED');

    if (isStale) {
      staleIds.push(rem.id);
    } else if (rem.plannedAt <= horizon) {
      toEnsureQueued.push(rem);
    }
  }

  if (staleIds.length > 0) {
    await prisma.reminder.updateMany({
      where: { id: { in: staleIds } },
      data: { state: 'CANCELLED' },
    });
  }

  let requeuedCount = 0;
  try {
    const queue = getQueue(QUEUE_NAMES.REMINDERS);
    for (const rem of toEnsureQueued) {
      const existing = await queue.getJob(toBullJobId(rem.dedupeKey));
      if (!existing) {
        await queueUpcomingReminder(rem);
        requeuedCount += 1;
      }
    }
  } catch (err) {
    logger.warn({ errName: err?.name }, 'Reminder queue reconciliation skipped Redis check');
  }

  return {
    inspected: pending.length,
    cancelledStale: staleIds.length,
    requeuedCount,
  };
}
