import '../helpers/test-env.js';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { closeRedis } from '../../src/config/redis.js';
import { DoseService } from '../../src/modules/doses/doses.service.js';
import { resetTestDatabase } from '../helpers/test-env.js';

function isoDateDaysFromNow(days) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

describe('Module B: Capsules, Versioned Schedules, Doses, Idempotency & Concurrency', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await closeRedis();
  });

  async function registerRanger(email = 'ranger-b@mednex.local', timezone = 'Asia/Kolkata') {
    const res = await request(app).post('/api/v1/auth/register').send({
      email,
      password: 'Password123!',
      displayName: 'Ranger B',
      timezone,
    });
    return {
      userId: res.body.data.user.id,
      token: res.body.data.tokens.accessToken,
    };
  }

  it('creates capsule, lists/searches/paginates, updates metadata, and returns fallback explanation', async () => {
    const { token } = await registerRanger();
    const other = await registerRanger('other-ranger-b@mednex.local');

    const createRes = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Power Vitamin D3',
        strength: '1000',
        unit: 'IU',
        dosageInstructions: 'Take 1 capsule after breakfast',
        route: 'ORAL',
        startDate: isoDateDaysFromNow(-1),
        schedule: {
          localTimes: ['09:00', '21:00'],
          recurrenceType: 'DAILY',
          quantityPerDose: 1,
        },
      });

    expect(createRes.status).toBe(201);
    const capsuleId = createRes.body.data.id;
    expect(createRes.body.data.activeSchedule.version).toBe(1);
    expect(createRes.body.data.activeSchedule.timezone).toBe('Asia/Kolkata');
    expect(createRes.body.data.nextDoses.length).toBeGreaterThan(0);

    // Other Ranger cannot access capsule (404)
    const otherGet = await request(app)
      .get(`/api/v1/capsules/${capsuleId}`)
      .set('Authorization', `Bearer ${other.token}`);
    expect(otherGet.status).toBe(404);

    // Search and list
    const listRes = await request(app)
      .get('/api/v1/capsules?q=Vitamin&status=ACTIVE')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    // PATCH rejects unknown/schedule fields (.strict())
    const badPatch = await request(app)
      .patch(`/api/v1/capsules/${capsuleId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ localTimes: ['10:00'] });
    expect(badPatch.status).toBe(400);

    // Valid metadata patch
    const patchRes = await request(app)
      .patch(`/api/v1/capsules/${capsuleId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ notes: 'With food' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.notes).toBe('With food');

    // Explanation fallback never fabricates drug facts
    const explainRes = await request(app)
      .get(`/api/v1/capsules/${capsuleId}/explanation`)
      .set('Authorization', `Bearer ${token}`);
    expect(explainRes.status).toBe(200);
    expect(explainRes.body.data.source).toBe('FALLBACK');
    expect(explainRes.body.data.unknownFactsWarning).toBeTypeOf('string');
  });

  it('versions schedule edits without erasing past or taken future doses, and supports pause/resume/archive', async () => {
    const { token } = await registerRanger('sched@mednex.local', 'UTC');

    const created = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Morphin-B',
        strength: '500',
        unit: 'mg',
        dosageInstructions: 'Take 1 tablet daily',
        startDate: isoDateDaysFromNow(0),
        schedule: {
          localTimes: ['23:55'],
          recurrenceType: 'DAILY',
        },
      });
    expect(created.status).toBe(201);
    const capsuleId = created.body.data.id;
    const firstOccId = created.body.data.nextDoses[0].id;

    // Mark first occurrence TAKEN before changing schedule
    const takenRes = await request(app)
      .post(`/api/v1/doses/${firstOccId}/take`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'take-before-sched-edit')
      .send({});
    expect(takenRes.status).toBe(200);
    expect(takenRes.body.data.occurrence.status).toBe('TAKEN');

    // Replace schedule -> creates v2, preserves taken occurrence
    const replaceRes = await request(app)
      .put(`/api/v1/capsules/${capsuleId}/schedule`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        localTimes: ['07:30', '19:30'],
        recurrenceType: 'DAILY',
      });
    expect(replaceRes.status).toBe(200);
    expect(replaceRes.body.data.schedule.version).toBe(2);

    const historyBeforePause = await request(app)
      .get(`/api/v1/capsules/${capsuleId}/history`)
      .set('Authorization', `Bearer ${token}`);
    expect(historyBeforePause.status).toBe(200);
    const preservedTaken = historyBeforePause.body.data.occurrences.find(
      (o) => o.id === firstOccId,
    );
    expect(preservedTaken.status).toBe('TAKEN');
    expect(preservedTaken.scheduleVersion).toBe(1);

    // Pause cancels future SCHEDULED doses
    const pauseRes = await request(app)
      .post(`/api/v1/capsules/${capsuleId}/pause`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.data.status).toBe('PAUSED');

    const getPaused = await request(app)
      .get(`/api/v1/capsules/${capsuleId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(getPaused.body.data.nextDoses).toHaveLength(0);

    // Resume rematerializes future doses
    const resumeRes = await request(app)
      .post(`/api/v1/capsules/${capsuleId}/resume`)
      .set('Authorization', `Bearer ${token}`);
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.data.status).toBe('ACTIVE');
    expect(resumeRes.body.data.nextDoses.length).toBeGreaterThan(0);

    // Soft-delete archive hides from GET /capsules/:id but retains history
    const archiveRes = await request(app)
      .delete(`/api/v1/capsules/${capsuleId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(archiveRes.status).toBe(200);
    expect(archiveRes.body.data.archived).toBe(true);

    const getAfterArchive = await request(app)
      .get(`/api/v1/capsules/${capsuleId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(getAfterArchive.status).toBe(404);

    const historyAfterArchive = await request(app)
      .get(`/api/v1/capsules/${capsuleId}/history`)
      .set('Authorization', `Bearer ${token}`);
    expect(historyAfterArchive.status).toBe(200);
    expect(
      historyAfterArchive.body.data.occurrences.some(
        (o) => o.id === firstOccId && o.status === 'TAKEN',
      ),
    ).toBe(true);
  });

  it('enforces idempotent take, duplicate take conflict, skip, doctor-granted correction, and today grouping', async () => {
    const { userId: rangerId, token: rangerToken } = await registerRanger(
      'doses@mednex.local',
      'UTC',
    );

    const docReg = await request(app).post('/api/v1/auth/register-doctor').send({
      email: 'dr-meds@mednex.local',
      password: 'Password123!',
      name: 'Dr. Meds',
      specialization: 'Cardiology',
      licenseId: 'LIC-200',
      clinicName: 'MedNex Clinic',
    });
    const doctorId = docReg.body.data.user.id;
    const doctorToken = docReg.body.data.tokens.accessToken;

    await prisma.doctorProfile.update({
      where: { userId: doctorId },
      data: { verificationStatus: 'VERIFIED', verifiedAt: new Date() },
    });

    const capRes = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({
        name: 'Amlodipine',
        strength: '5',
        unit: 'mg',
        dosageInstructions: 'Take once daily',
        startDate: isoDateDaysFromNow(0),
        schedule: {
          localTimes: ['23:50', '23:55'],
          recurrenceType: 'DAILY',
        },
      });
    const capsuleId = capRes.body.data.id;
    const [occ1, occ2] = capRes.body.data.nextDoses;

    // Idempotent take
    const take1 = await request(app)
      .post(`/api/v1/doses/${occ1.id}/take`)
      .set('Authorization', `Bearer ${rangerToken}`)
      .set('Idempotency-Key', 'idem-take-1')
      .send({ notes: 'Taken with water' });
    expect(take1.status).toBe(200);

    // Replay returns identical payload and does not duplicate events
    const take1Replay = await request(app)
      .post(`/api/v1/doses/${occ1.id}/take`)
      .set('Authorization', `Bearer ${rangerToken}`)
      .set('Idempotency-Key', 'idem-take-1')
      .send({ notes: 'Taken with water' });
    expect(take1Replay.status).toBe(200);
    expect(take1Replay.body.data.event.id).toBe(take1.body.data.event.id);

    // Same idempotency key with different body -> 409
    const take1Mismatch = await request(app)
      .post(`/api/v1/doses/${occ1.id}/take`)
      .set('Authorization', `Bearer ${rangerToken}`)
      .set('Idempotency-Key', 'idem-take-1')
      .send({ notes: 'Different note' });
    expect(take1Mismatch.status).toBe(409);

    // Different idempotency key on already-taken dose -> 409 state conflict
    const duplicateTake = await request(app)
      .post(`/api/v1/doses/${occ1.id}/take`)
      .set('Authorization', `Bearer ${rangerToken}`)
      .set('Idempotency-Key', 'idem-take-2')
      .send({});
    expect(duplicateTake.status).toBe(409);

    // Skip occ2
    const skipRes = await request(app)
      .post(`/api/v1/doses/${occ2.id}/skip`)
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({ reason: 'Fasting lab draw' });
    expect(skipRes.status).toBe(200);
    expect(skipRes.body.data.occurrence.status).toBe('SKIPPED');

    // Doctor without MEDICATIONS grant cannot correct dose -> 403
    const ungrantedCorrect = await request(app)
      .post(`/api/v1/doses/${occ2.id}/correct`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ newStatus: 'TAKEN', reason: 'Verified patient log' });
    expect(ungrantedCorrect.status).toBe(403);

    // Grant MEDICATIONS scope -> Doctor can correct
    await request(app)
      .post('/api/v1/care-grants')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({ doctorId, scopes: ['MEDICATIONS'] });

    const grantedCorrect = await request(app)
      .post(`/api/v1/doses/${occ2.id}/correct`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ newStatus: 'TAKEN', reason: 'Patient confirmed taken after lab' });
    expect(grantedCorrect.status).toBe(200);
    expect(grantedCorrect.body.data.occurrence.status).toBe('TAKEN');
    expect(grantedCorrect.body.data.event.action).toBe('CORRECTED');

    // Detail endpoint shows append-only event trail
    const detail = await request(app)
      .get(`/api/v1/doses/${occ2.id}`)
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.events.map((e) => e.action)).toEqual(['SKIPPED', 'CORRECTED']);

    // Today view & list doses
    const today = await request(app)
      .get('/api/v1/doses/today')
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(today.status).toBe(200);
    expect(today.body.data.taken.length).toBeGreaterThanOrEqual(2);

    const listDoses = await request(app)
      .get(`/api/v1/doses?capsuleId=${capsuleId}&limit=5`)
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(listDoses.status).toBe(200);
    expect(listDoses.body.data.length).toBeGreaterThan(0);
    expect(rangerId).toBeTypeOf('string');
  });

  it('handles concurrent markTaken vs finalizeMissedDoses safely and never marks future doses missed', async () => {
    const { userId: rangerId, token } = await registerRanger('race@mednex.local', 'UTC');

    const capRes = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Race Capsule',
        strength: '10',
        unit: 'mg',
        dosageInstructions: 'Take once daily',
        startDate: isoDateDaysFromNow(-1),
        schedule: {
          localTimes: ['23:55'],
          recurrenceType: 'DAILY',
        },
      });
    const capsuleId = capRes.body.data.id;
    const scheduleId = capRes.body.data.activeSchedule.id;

    // Insert one overdue SCHEDULED occurrence (2 hours ago) and verify future occurrences stay SCHEDULED
    const pastDue = new Date(Date.now() - 2 * 3_600_000);
    const overdueOcc = await prisma.doseOccurrence.create({
      data: {
        capsuleId,
        scheduleId,
        rangerId,
        scheduleVersion: 1,
        dueAt: pastDue,
        localDate: pastDue.toISOString().slice(0, 10),
        status: 'SCHEDULED',
      },
    });

    const doseService = new DoseService();
    const [takeOutcome, finalizeOutcome] = await Promise.allSettled([
      doseService.markTaken(rangerId, overdueOcc.id, {}, 'race-req-1'),
      doseService.finalizeMissedDoses({ asOf: new Date(), graceMinutes: 60 }),
    ]);

    // Exactly one transition succeeded in setting TAKEN or AUTO_MISSED; no crash.
    const finalOcc = await prisma.doseOccurrence.findUnique({
      where: { id: overdueOcc.id },
      include: { events: true },
    });
    expect(['TAKEN', 'MISSED']).toContain(finalOcc.status);
    expect(finalOcc.events).toHaveLength(1);
    if (finalOcc.status === 'TAKEN') {
      expect(takeOutcome.status).toBe('fulfilled');
    } else {
      expect(finalizeOutcome.status).toBe('fulfilled');
      expect(takeOutcome.status).toBe('rejected');
    }

    // Future scheduled occurrences must still be SCHEDULED (never marked MISSED).
    const futureMissed = await prisma.doseOccurrence.count({
      where: {
        capsuleId,
        dueAt: { gt: new Date() },
        status: 'MISSED',
      },
    });
    expect(futureMissed).toBe(0);
  });

  it('recalculates future occurrences when Ranger updates profile timezone', async () => {
    const { token } = await registerRanger('tz-shift@mednex.local', 'UTC');

    const capRes = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Chrono Pill',
        strength: '25',
        unit: 'mg',
        dosageInstructions: 'Take at 08:00 local time',
        startDate: isoDateDaysFromNow(0),
        schedule: {
          localTimes: ['08:00'],
          recurrenceType: 'DAILY',
        },
      });
    const capsuleId = capRes.body.data.id;

    // Update profile timezone UTC -> Asia/Tokyo (+09:00)
    const patchTz = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ timezone: 'Asia/Tokyo' });
    expect(patchTz.status).toBe(200);

    const updatedCap = await request(app)
      .get(`/api/v1/capsules/${capsuleId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(updatedCap.status).toBe(200);
    expect(updatedCap.body.data.activeSchedule.timezone).toBe('Asia/Tokyo');
    expect(updatedCap.body.data.activeSchedule.version).toBe(2);

    // 08:00 Asia/Tokyo == 23:00 UTC previous day
    const nextDue = new Date(updatedCap.body.data.nextDoses[0].dueAt);
    expect(nextDue.getUTCHours()).toBe(23);
    expect(nextDue.getUTCMinutes()).toBe(0);
  });
});
