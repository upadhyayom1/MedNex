import '../helpers/test-env.js';
import crypto from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../../src/common/crypto.js';
import { prisma } from '../../src/config/prisma.js';
import { closeRedis } from '../../src/config/redis.js';
import { runRetentionCleanupJob } from '../../src/jobs/maintenance/retention.job.js';
import { closeQueues } from '../../src/jobs/queues.js';
import { processReminderDelivery } from '../../src/jobs/reminders/reminder.jobs.js';
import { resetTestDatabase } from '../helpers/test-env.js';

describe('Reminder Load & Data Retention Verification', () => {
  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await closeQueues();
    await prisma.$disconnect();
    await closeRedis();
  });

  it('processes 120 concurrent reminder deliveries cleanly with zero duplicates and runs retention cleanup', async () => {
    const passHash = await hashPassword('LoadTestPass!123');
    const ranger = await prisma.user.create({
      data: {
        email: 'load-ranger@mednex.local',
        passwordHash: passHash,
        role: 'RANGER',
        status: 'ACTIVE',
        rangerProfile: {
          create: {
            displayName: 'Load Ranger',
            timezone: 'UTC',
            notificationPreferences: {
              leadMinutes: 15,
              channels: ['IN_APP'],
              revealMedicationNameInPush: false,
            },
          },
        },
      },
    });

    const capsule = await prisma.capsule.create({
      data: {
        rangerId: ranger.id,
        name: 'LoadMed',
        strength: '10',
        unit: 'mg',
        dosageInstructions: 'Daily',
        route: 'ORAL',
        startDate: '2026-11-30',
        status: 'ACTIVE',
      },
    });

    const schedule = await prisma.doseSchedule.create({
      data: {
        capsuleId: capsule.id,
        version: 1,
        timezone: 'UTC',
        localTimes: ['08:00'],
        recurrenceType: 'DAILY',
        effectiveFrom: new Date('2026-11-30T00:00:00.000Z'),
        isActive: true,
      },
    });

    const COUNT = 120;
    const baseDue = Date.now() + 3600_000;
    const occurrences = [];
    const reminders = [];

    for (let i = 0; i < COUNT; i += 1) {
      const occId = crypto.randomUUID();
      const remId = crypto.randomUUID();
      const dueAt = new Date(baseDue + i * 60_000);
      occurrences.push({
        id: occId,
        capsuleId: capsule.id,
        scheduleId: schedule.id,
        rangerId: ranger.id,
        scheduleVersion: 1,
        dueAt,
        localDate: dueAt.toISOString().slice(0, 10),
        status: 'SCHEDULED',
      });
      reminders.push({
        id: remId,
        occurrenceId: occId,
        rangerId: ranger.id,
        type: 'UPCOMING',
        plannedAt: new Date(dueAt.getTime() - 15 * 60_000),
        state: 'PENDING',
        channel: 'IN_APP',
        dedupeKey: `load:${occId}`,
        scheduleVersion: 1,
      });
    }

    await prisma.doseOccurrence.createMany({ data: occurrences });
    await prisma.reminder.createMany({ data: reminders });

    const startMs = Date.now();
    const results = await Promise.all(
      reminders.map((r) =>
        processReminderDelivery({
          reminderId: r.id,
          occurrenceId: r.occurrenceId,
          rangerId: ranger.id,
          scheduleVersion: 1,
          type: 'UPCOMING',
        }),
      ),
    );
    const elapsedMs = Date.now() - startMs;

    expect(results.filter((r) => r.status === 'SENT')).toHaveLength(COUNT);
    expect(elapsedMs).toBeLessThan(10_000);

    const notificationCount = await prisma.notification.count({ where: { recipientId: ranger.id } });
    expect(notificationCount).toBe(COUNT);

    // Retention cleanup deletes expired idempotency & assistant messages while preserving active ones
    const past = new Date(Date.now() - 86_400_000);
    const future = new Date(Date.now() + 86_400_000);

    await prisma.idempotencyRecord.createMany({
      data: [
        {
          idempotencyKey: 'expired-k',
          actorUserId: ranger.id,
          route: 'POST:/test',
          requestHash: 'abc',
          statusCode: 200,
          responseBody: {},
          expiresAt: past,
        },
        {
          idempotencyKey: 'active-k',
          actorUserId: ranger.id,
          route: 'POST:/test',
          requestHash: 'def',
          statusCode: 200,
          responseBody: {},
          expiresAt: future,
        },
      ],
    });

    const conv = await prisma.assistantConversation.create({
      data: { rangerId: ranger.id, retentionDays: 7 },
    });
    await prisma.assistantMessage.createMany({
      data: [
        { conversationId: conv.id, role: 'USER', content: 'old', expiresAt: past },
        { conversationId: conv.id, role: 'USER', content: 'fresh', expiresAt: future },
      ],
    });

    const cleanup = await runRetentionCleanupJob({ now: new Date() });
    expect(cleanup.expiredIdempotencyDeleted).toBe(1);
    expect(cleanup.expiredAssistantMessagesDeleted).toBe(1);
    expect(await prisma.idempotencyRecord.count()).toBe(1);
    expect(await prisma.assistantMessage.count()).toBe(1);
  });
});
