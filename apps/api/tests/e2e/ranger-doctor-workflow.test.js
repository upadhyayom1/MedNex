import '../helpers/test-env.js';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { hashPassword } from '../../src/common/crypto.js';
import { prisma } from '../../src/config/prisma.js';
import { closeRedis } from '../../src/config/redis.js';
import { closeQueues } from '../../src/jobs/queues.js';
import { resetTestDatabase } from '../helpers/test-env.js';

describe('E2E: Complete Ranger, Doctor, and Health Admin workflows', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await closeQueues();
    await prisma.$disconnect();
    await closeRedis();
  });

  it('executes end-to-end Ranger & Doctor care journey across all modules', async () => {
    // 1. Health Admin setup
    const adminPass = await hashPassword('AdminE2EPass!123');
    await prisma.user.create({
      data: { email: 'admin-e2e@mednex.local', passwordHash: adminPass, role: 'HEALTH_ADMIN', status: 'ACTIVE' },
    });
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admin-e2e@mednex.local',
      password: 'AdminE2EPass!123',
    });
    const adminToken = adminLogin.body.data.tokens.accessToken;

    // 2. Doctor registers, submits onboarding, gets verified by Admin, sets availability
    const docReg = await request(app).post('/api/v1/auth/register-doctor').send({
      email: 'doc-e2e@mednex.local',
      password: 'DoctorE2EPass!123',
      name: 'Dr. E2E',
      specialization: 'Family Medicine',
      licenseId: 'E2E-LIC-1',
      clinicName: 'MedNex E2E Clinic',
      clinicCity: 'Bengaluru',
    });
    const doctorId = docReg.body.data.user.id;
    const doctorToken = docReg.body.data.tokens.accessToken;

    await request(app)
      .post('/api/v1/doctors/onboarding')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        name: 'Dr. E2E Verified',
        specialization: 'Family Medicine',
        licenseId: 'E2E-LIC-1',
        clinicName: 'MedNex E2E Clinic',
        clinicCity: 'Bengaluru',
      });

    await request(app)
      .post(`/api/v1/admin/doctors/${doctorId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ verificationStatus: 'VERIFIED' });

    await request(app)
      .put('/api/v1/doctors/me/availability')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        timezone: 'UTC',
        slotDurationMinutes: 30,
        slots: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          dayOfWeek,
          startTime: '09:00',
          endTime: '12:00',
        })),
      });

    // 3. Ranger registers, updates reminder settings, registers push subscription, creates Power Capsule
    const rangerReg = await request(app).post('/api/v1/auth/register').send({
      email: 'ranger-e2e@mednex.local',
      password: 'RangerE2EPass!123',
      displayName: 'E2E Ranger',
      timezone: 'Asia/Kolkata',
      birthYear: 1996,
    });
    const rangerId = rangerReg.body.data.user.id;
    const rangerToken = rangerReg.body.data.tokens.accessToken;

    await request(app)
      .put('/api/v1/reminder-settings')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({
        leadMinutes: 15,
        quietHoursStart: '22:30',
        quietHoursEnd: '06:30',
        channels: ['IN_APP', 'WEB_PUSH'],
        revealMedicationNameInPush: false,
      });

    await request(app)
      .post('/api/v1/push-subscriptions')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({
        endpoint: 'https://push.example.com/e2e-sub-1',
        keys: { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQ', auth: 'tBHItJI5svbpez7K' },
      });

    const nowMs = Date.now();
    const oneHourAgo = new Date(nowMs - 3600_000);
    const twoHoursAhead = new Date(nowMs + 2 * 3600_000);
    const fmtKolkata = (d) =>
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(d);
    const startDateStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(oneHourAgo);

    const capRes = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({
        name: 'PowerOmega3',
        strength: '1000',
        unit: 'mg',
        dosageInstructions: 'Take 1 capsule with lunch',
        route: 'ORAL',
        startDate: startDateStr,
        prescribingDoctorId: doctorId,
        schedule: {
          timezone: 'Asia/Kolkata',
          localTimes: [fmtKolkata(oneHourAgo), fmtKolkata(twoHoursAhead)],
          recurrenceType: 'DAILY',
          effectiveFrom: new Date(nowMs - 2 * 3600_000).toISOString(),
        },
      });
    expect(capRes.status).toBe(201);
    const [occ1, occ2] = capRes.body.data.nextDoses;

    // 4. Take dose 1 idempotently, snooze dose 2, log symptom, verify dashboard & timeline
    const takeRes = await request(app)
      .post(`/api/v1/doses/${occ1.id}/take`)
      .set('Authorization', `Bearer ${rangerToken}`)
      .set('Idempotency-Key', 'e2e-take-occ1')
      .send({});
    expect(takeRes.status).toBe(200);

    const snoozeRes = await request(app)
      .post(`/api/v1/doses/${occ2.id}/snooze`)
      .set('Authorization', `Bearer ${rangerToken}`)
      .set('Idempotency-Key', 'e2e-snooze-occ2')
      .send({ minutes: 15 });
    expect(snoozeRes.status).toBe(200);

    const symRes = await request(app)
      .post('/api/v1/symptoms')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({
        symptomName: 'Mild fatigue',
        severity: 3,
        startedAt: new Date(Date.now() - 1800_000).toISOString(),
      });
    expect(symRes.status).toBe(201);

    const dashRes = await request(app)
      .get('/api/v1/dashboard/today')
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.adherence.rolling7d.takenCount).toBe(1);

    const tlRes = await request(app)
      .get('/api/v1/timeline')
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(tlRes.status).toBe(200);
    expect(tlRes.body.data.length).toBeGreaterThanOrEqual(2);

    // 5. Ranger searches doctor, checks availability, books appointment; Doctor confirms & adds clinical note
    const docsRes = await request(app).get('/api/v1/doctors?city=Bengaluru');
    expect(docsRes.body.data).toHaveLength(1);

    const targetDate = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10);
    const availRes = await request(app).get(
      `/api/v1/doctors/${doctorId}/availability?from=${targetDate}&to=${targetDate}`,
    );
    const slot = availRes.body.data.slots[0];

    const bookRes = await request(app)
      .post('/api/v1/appointments')
      .set('Authorization', `Bearer ${rangerToken}`)
      .set('Idempotency-Key', 'e2e-book-slot1')
      .send({
        doctorId,
        startAt: slot.startAt,
        endAt: slot.endAt,
        reason: 'Quarterly check-in',
      });
    expect(bookRes.status).toBe(201);
    const apptId = bookRes.body.data.id;

    await request(app)
      .post(`/api/v1/appointments/${apptId}/confirm`)
      .set('Authorization', `Bearer ${doctorToken}`);

    await request(app)
      .post(`/api/v1/appointments/${apptId}/notes`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ content: 'E2E confidential note', recommendation: 'Stay hydrated' });

    // 6. CareGrant -> Doctor reads scoped summary -> Ranger revokes -> Doctor blocked
    const grantRes = await request(app)
      .post('/api/v1/care-grants')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({ doctorId, scopes: ['SUMMARY', 'MEDICATIONS'] });
    const grantIds = grantRes.body.data.map((g) => g.id);

    const sharedSummary = await request(app)
      .get(`/api/v1/doctors/me/rangers/${rangerId}/summary`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(sharedSummary.status).toBe(200);
    expect(sharedSummary.body.data.sections.summary.granted).toBe(true);
    expect(sharedSummary.body.data.sections.symptoms.granted).toBe(false);

    for (const gid of grantIds) {
      await request(app)
        .delete(`/api/v1/care-grants/${gid}`)
        .set('Authorization', `Bearer ${rangerToken}`);
    }
    const revokedSummary = await request(app)
      .get(`/api/v1/doctors/me/rangers/${rangerId}/summary`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(revokedSummary.status).toBe(403);

    // 7. Assistant, insights, predictions refresh, ICS export, and Admin health
    const conv = await request(app)
      .post('/api/v1/assistant/conversations')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({ title: 'E2E Chat' });
    const msg = await request(app)
      .post(`/api/v1/assistant/conversations/${conv.body.data.id}/messages`)
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({ content: 'How should I stay consistent with afternoon capsules?' });
    expect(msg.status).toBe(201);

    const weekStart = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
    const insight = await request(app)
      .post(`/api/v1/insights/weekly/${weekStart}/regenerate`)
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(insight.status).toBe(200);

    const predRefresh = await request(app)
      .post('/api/v1/predictions/refresh')
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(predRefresh.status).toBe(202);

    const ics = await request(app)
      .get('/api/v1/calendar/export.ics')
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(ics.status).toBe(200);
    expect(ics.text).toContain('BEGIN:VCALENDAR');

    const adminHealth = await request(app)
      .get('/api/v1/admin/jobs/health')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminHealth.status).toBe(200);
    expect(adminHealth.body.data.dependencies.database.ok).toBe(true);
  });
});
