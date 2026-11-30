import '../helpers/test-env.js';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { closeRedis } from '../../src/config/redis.js';
import {
  closeQueues,
  enqueueReminderJob,
  getQueue,
  QUEUE_NAMES,
  toBullJobId,
} from '../../src/jobs/queues.js';
import {
  processReminderDelivery,
  reconcileReminders,
} from '../../src/jobs/reminders/reminder.jobs.js';
import { resetTestDatabase } from '../helpers/test-env.js';

function isoDateDaysFromNow(days) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

describe('Module C: Communicator, Push Subscriptions, Snooze, Stale Jobs & Reconciliation', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetTestDatabase();
    const q = getQueue(QUEUE_NAMES.REMINDERS);
    await q.obliterate({ force: true });
  });

  afterAll(async () => {
    await closeQueues();
    await prisma.$disconnect();
    await closeRedis();
  });

  async function registerRanger(email = 'ranger-c@mednex.local', timezone = 'UTC') {
    const res = await request(app).post('/api/v1/auth/register').send({
      email,
      password: 'Password123!',
      displayName: 'Ranger C',
      timezone,
    });
    return {
      userId: res.body.data.user.id,
      token: res.body.data.tokens.accessToken,
    };
  }

  it('encrypts push subscriptions, enforces ownership, and updates reminder settings with rescheduling', async () => {
    const { userId, token } = await registerRanger();
    const other = await registerRanger('other-c@mednex.local');

    const subRes = await request(app)
      .post('/api/v1/push-subscriptions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        endpoint: 'https://push.example.com/sub/secret-device-1',
        keys: {
          p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
          auth: 'tBHItJI5svbpez7KI4CCXg',
        },
        browserMeta: { platform: 'macOS', deviceLabel: 'Chrome' },
      });
    expect(subRes.status).toBe(201);
    const subId = subRes.body.data.id;
    expect(JSON.stringify(subRes.body)).not.toContain('secret-device-1');
    expect(JSON.stringify(subRes.body)).not.toContain('tBHItJI5svbpez7KI4CCXg');

    const dbSub = await prisma.pushSubscription.findUnique({ where: { id: subId } });
    expect(dbSub.encryptedPayload).not.toContain('secret-device-1');

    // Other Ranger cannot delete subscription (404)
    const otherDel = await request(app)
      .delete(`/api/v1/push-subscriptions/${subId}`)
      .set('Authorization', `Bearer ${other.token}`);
    expect(otherDel.status).toBe(404);

    // Create capsule so reminders exist to reschedule
    await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'SecretMed',
        strength: '50',
        unit: 'mg',
        dosageInstructions: 'Take daily',
        startDate: isoDateDaysFromNow(0),
        schedule: { localTimes: ['23:55'], recurrenceType: 'DAILY' },
      });

    const getSettings = await request(app)
      .get('/api/v1/reminder-settings')
      .set('Authorization', `Bearer ${token}`);
    expect(getSettings.status).toBe(200);
    expect(getSettings.body.data.revealMedicationNameInPush).toBe(false);

    const putSettings = await request(app)
      .put('/api/v1/reminder-settings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        leadMinutes: 30,
        quietHoursStart: '22:00',
        quietHoursEnd: '06:00',
        channels: ['IN_APP', 'WEB_PUSH'],
        revealMedicationNameInPush: false,
      });
    expect(putSettings.status).toBe(200);
    expect(putSettings.body.data.leadMinutes).toBe(30);
    expect(putSettings.body.data.rescheduledCount).toBeGreaterThan(0);
    expect(userId).toBeTypeOf('string');

    const delRes = await request(app)
      .delete(`/api/v1/push-subscriptions/${subId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(200);
  });

  it('enforces snooze safety bounds, max snooze cap, and idempotency without altering dueAt', async () => {
    const { token } = await registerRanger('snooze@mednex.local', 'UTC');

    const capRes = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'SnoozeMed',
        strength: '10',
        unit: 'mg',
        dosageInstructions: 'Take twice daily',
        startDate: isoDateDaysFromNow(1),
        schedule: {
          localTimes: ['08:00', '20:00'],
          recurrenceType: 'DAILY',
        },
      });
    const [occ1] = capRes.body.data.nextDoses;
    const originalDueAt = occ1.dueAt;

    // Snooze 15m with Idempotency-Key
    const s1 = await request(app)
      .post(`/api/v1/doses/${occ1.id}/snooze`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'snooze-key-1')
      .send({ minutes: 15, reason: 'In a meeting' });
    expect(s1.status).toBe(200);
    expect(s1.body.data.snoozeCount).toBe(1);
    expect(s1.body.data.originalDueAt).toBe(originalDueAt);

    // Idempotent replay returns identical response without incrementing snooze count
    const s1Replay = await request(app)
      .post(`/api/v1/doses/${occ1.id}/snooze`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'snooze-key-1')
      .send({ minutes: 15, reason: 'In a meeting' });
    expect(s1Replay.status).toBe(200);
    expect(s1Replay.body.data.reminderId).toBe(s1.body.data.reminderId);

    // Snooze 2 and 3 succeed; snooze 4 hits cap (422)
    const s2 = await request(app)
      .post(`/api/v1/doses/${occ1.id}/snooze`)
      .set('Authorization', `Bearer ${token}`)
      .send({ minutes: 10 });
    expect(s2.status).toBe(200);
    expect(s2.body.data.snoozeCount).toBe(2);

    const s3 = await request(app)
      .post(`/api/v1/doses/${occ1.id}/snooze`)
      .set('Authorization', `Bearer ${token}`)
      .send({ minutes: 10 });
    expect(s3.status).toBe(200);
    expect(s3.body.data.snoozeCount).toBe(3);

    const s4 = await request(app)
      .post(`/api/v1/doses/${occ1.id}/snooze`)
      .set('Authorization', `Bearer ${token}`)
      .send({ minutes: 10 });
    expect(s4.status).toBe(422);

    // Verify original dueAt never changed
    const doseDetail = await request(app)
      .get(`/api/v1/doses/${occ1.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(doseDetail.body.data.dueAt).toBe(originalDueAt);

    // Verify cannot snooze past next occurrence (create tight 30-min spacing starting right now)
    const nowUtc = new Date();
    const plus20 = new Date(nowUtc.getTime() + 20 * 60_000);
    const plus40 = new Date(nowUtc.getTime() + 40 * 60_000);
    const t1 = `${String(plus20.getUTCHours()).padStart(2, '0')}:${String(plus20.getUTCMinutes()).padStart(2, '0')}`;
    const t2 = `${String(plus40.getUTCHours()).padStart(2, '0')}:${String(plus40.getUTCMinutes()).padStart(2, '0')}`;
    const tightCap = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'TightMed',
        strength: '5',
        unit: 'mg',
        dosageInstructions: 'Tight window',
        startDate: isoDateDaysFromNow(0),
        schedule: { localTimes: [t1, t2].sort(), recurrenceType: 'DAILY' },
      });
    const tightOcc1 = tightCap.body.data.nextDoses[0];
    const pastNext = await request(app)
      .post(`/api/v1/doses/${tightOcc1.id}/snooze`)
      .set('Authorization', `Bearer ${token}`)
      .send({ minutes: 60 });
    expect(pastNext.status).toBe(422);
  });

  it('delivers lock-screen-safe push, revokes 410 subscriptions, falls back to in-app, and blocks stale jobs', async () => {
    const { userId, token } = await registerRanger('delivery@mednex.local', 'UTC');

    const subRes = await request(app)
      .post('/api/v1/push-subscriptions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        endpoint: 'https://push.example.com/sub/expired-device',
        keys: {
          p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
          auth: 'tBHItJI5svbpez7KI4CCXg',
        },
      });
    const subId = subRes.body.data.id;

    const capRes = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'ConfidentialInsulin',
        strength: '10',
        unit: 'IU',
        dosageInstructions: 'Inject before dinner',
        startDate: isoDateDaysFromNow(1),
        schedule: { localTimes: ['18:00'], recurrenceType: 'DAILY' },
      });
    const capsuleId = capRes.body.data.id;
    const occ1 = capRes.body.data.nextDoses[0];

    const reminder = await prisma.reminder.findFirst({
      where: { occurrenceId: occ1.id, state: 'PENDING' },
    });

    // Mock WebPushClient: returns 410 expired on first call, capturing sent payload
    const capturedPushPayloads = [];
    const mockPushClient = {
      async send(_sub, payload) {
        capturedPushPayloads.push(payload);
        return { sent: false, expired: true, reason: 'HTTP_410' };
      },
    };

    // 1) Delivery hides medication name from lock-screen push body and stores in-app notification fallback
    const delivery = await processReminderDelivery(
      {
        reminderId: reminder.id,
        occurrenceId: occ1.id,
        rangerId: userId,
        scheduleVersion: 1,
        type: 'UPCOMING',
      },
      { webPushClient: mockPushClient },
    );

    expect(delivery.status).toBe('SENT');
    expect(delivery.inAppFallbackUsed).toBe(true);
    expect(capturedPushPayloads).toHaveLength(1);
    expect(capturedPushPayloads[0].body).not.toContain('ConfidentialInsulin');

    // Expired subscription was automatically revoked
    const revokedSub = await prisma.pushSubscription.findUnique({ where: { id: subId } });
    expect(revokedSub.revokedAt).not.toBeNull();

    // 2) Notifications endpoints list & mark read
    const notifList = await request(app)
      .get('/api/v1/notifications?unreadOnly=true')
      .set('Authorization', `Bearer ${token}`);
    expect(notifList.status).toBe(200);
    expect(notifList.body.data).toHaveLength(1);
    const notifId = notifList.body.data[0].id;

    const markRead = await request(app)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${token}`);
    expect(markRead.status).toBe(200);
    expect(markRead.body.data.readAt).not.toBeNull();

    const readAll = await request(app)
      .post('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${token}`);
    expect(readAll.status).toBe(200);

    // 3) Stale job check: schedule replaced (v1 -> v2) or dose taken -> stale v1 job must NOT send
    const occ2 = capRes.body.data.nextDoses[1];
    const rem2 = await prisma.reminder.findFirst({
      where: { occurrenceId: occ2.id, state: 'PENDING' },
    });

    await request(app)
      .put(`/api/v1/capsules/${capsuleId}/schedule`)
      .set('Authorization', `Bearer ${token}`)
      .send({ localTimes: ['19:00'], recurrenceType: 'DAILY' });

    const staleResult = await processReminderDelivery({
      reminderId: rem2.id,
      occurrenceId: occ2.id,
      rangerId: userId,
      scheduleVersion: 1,
      type: 'UPCOMING',
    });
    expect(staleResult.status).toBe('SKIPPED_STALE');
  });

  it('deduplicates BullMQ jobs and reconciles orphaned or missing reminders', async () => {
    const { userId, token } = await registerRanger('reconcile@mednex.local', 'UTC');

    const capRes = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'ReconcileMed',
        strength: '20',
        unit: 'mg',
        dosageInstructions: 'Daily',
        startDate: isoDateDaysFromNow(0),
        schedule: { localTimes: ['23:55'], recurrenceType: 'DAILY' },
      });
    const occ1 = capRes.body.data.nextDoses[0];
    const rem1 = await prisma.reminder.findFirst({
      where: { occurrenceId: occ1.id, state: 'PENDING' },
    });

    // Enqueueing the same dedupeKey twice produces a single BullMQ job
    const queue = getQueue(QUEUE_NAMES.REMINDERS);
    await queue.obliterate({ force: true });

    await enqueueReminderJob({
      reminderId: rem1.id,
      occurrenceId: occ1.id,
      rangerId: userId,
      scheduleVersion: 1,
      type: 'UPCOMING',
      plannedAt: new Date(Date.now() + 60_000),
      dedupeKey: rem1.dedupeKey,
    });
    await enqueueReminderJob({
      reminderId: rem1.id,
      occurrenceId: occ1.id,
      rangerId: userId,
      scheduleVersion: 1,
      type: 'UPCOMING',
      plannedAt: new Date(Date.now() + 60_000),
      dedupeKey: rem1.dedupeKey,
    });

    const job = await queue.getJob(toBullJobId(rem1.dedupeKey));
    expect(job).not.toBeNull();
    const counts = await queue.getJobCounts('delayed', 'waiting');
    expect(counts.delayed + counts.waiting).toBe(1);

    // Clear queue and verify reconcileReminders re-queues missing upcoming reminder
    await queue.obliterate({ force: true });
    const rec1 = await reconcileReminders();
    expect(rec1.requeuedCount).toBeGreaterThanOrEqual(1);

    // Mark occurrence TAKEN in DB directly (simulating out-of-band state) -> reconcile cancels stale reminder
    await prisma.doseOccurrence.update({
      where: { id: occ1.id },
      data: { status: 'TAKEN', takenAt: new Date(), finalizedAt: new Date() },
    });
    const rec2 = await reconcileReminders();
    expect(rec2.cancelledStale).toBeGreaterThanOrEqual(1);
    const updatedRem = await prisma.reminder.findUnique({ where: { id: rem1.id } });
    expect(updatedRem.state).toBe('CANCELLED');
  });
});
