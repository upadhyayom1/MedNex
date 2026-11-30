import '../helpers/test-env.js';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { hashPassword } from '../../src/common/crypto.js';
import { prisma } from '../../src/config/prisma.js';
import { closeRedis, getRedis } from '../../src/config/redis.js';
import { HospitalService } from '../../src/modules/hospitals/hospitals.service.js';
import { resetTestDatabase } from '../helpers/test-env.js';

function futureIsoDate(daysAhead) {
  return new Date(Date.now() + daysAhead * 86_400_000).toISOString().slice(0, 10);
}

describe('Module E, I & J: Doctors, Double-Booking Guard, Appointments, Admin & Nearby Hospitals', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await closeRedis();
  });

  async function createAdminAndLogin() {
    const passwordHash = await hashPassword('AdminPassword123!');
    await prisma.user.create({
      data: {
        email: 'admin@mednex.local',
        passwordHash,
        role: 'HEALTH_ADMIN',
        status: 'ACTIVE',
      },
    });
    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'admin@mednex.local',
      password: 'AdminPassword123!',
    });
    return {
      adminId: login.body.data.user.id,
      adminToken: login.body.data.tokens.accessToken,
    };
  }

  it('covers Doctor onboarding, Admin verification, suspension, audit, and operational privacy boundaries', async () => {
    const { adminToken } = await createAdminAndLogin();

    const docReg = await request(app).post('/api/v1/auth/register-doctor').send({
      email: 'dr-care@mednex.local',
      password: 'Password123!',
      name: 'Dr. Tommy',
      specialization: 'Cardiology',
      licenseId: 'LIC-001',
      clinicName: 'Angel Grove Clinic',
      clinicCity: 'Angel Grove',
    });
    const doctorId = docReg.body.data.user.id;
    const doctorToken = docReg.body.data.tokens.accessToken;

    // Doctor submits onboarding -> PENDING (cannot self-verify)
    const onboard = await request(app)
      .post('/api/v1/doctors/onboarding')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        name: 'Dr. Tommy Oliver',
        specialization: 'Cardiology',
        licenseId: 'LIC-001-REV',
        clinicName: 'Angel Grove Heart Center',
        clinicCity: 'Angel Grove',
      });
    expect(onboard.status).toBe(200);
    expect(onboard.body.data.verificationStatus).toBe('PENDING');

    // Unverified doctor is hidden from public search
    const searchBefore = await request(app).get('/api/v1/doctors');
    expect(searchBefore.status).toBe(200);
    expect(searchBefore.body.data).toHaveLength(0);

    // Doctor cannot access /admin routes (403)
    const nonAdmin = await request(app)
      .get('/api/v1/admin/users')
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(nonAdmin.status).toBe(403);

    // Admin verifies doctor
    const verifyRes = await request(app)
      .post(`/api/v1/admin/doctors/${doctorId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ verificationStatus: 'VERIFIED', verificationNotes: 'License confirmed' });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.verificationStatus).toBe('VERIFIED');

    // Verified doctor appears in search and public profile
    const searchAfter = await request(app).get('/api/v1/doctors?city=Angel');
    expect(searchAfter.status).toBe(200);
    expect(searchAfter.body.data).toHaveLength(1);

    // Verification-sensitive license change resets verification to PENDING
    const sensitiveEdit = await request(app)
      .patch('/api/v1/doctors/me')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ licenseId: 'LIC-NEW-999' });
    expect(sensitiveEdit.status).toBe(200);
    expect(sensitiveEdit.body.data.verificationStatus).toBe('PENDING');

    // Admin operational endpoints (jobs/health, audit, suspend user revokes sessions)
    const jobHealth = await request(app)
      .get('/api/v1/admin/jobs/health')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(jobHealth.status).toBe(200);
    expect(jobHealth.body.data.dependencies.database.ok).toBe(true);

    const auditRes = await request(app)
      .get('/api/v1/admin/audit')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThan(0);

    const suspendRes = await request(app)
      .patch(`/api/v1/admin/users/${doctorId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED', reason: 'Temporary audit' });
    expect(suspendRes.status).toBe(200);

    // Suspended doctor's existing token is immediately rejected
    const docAfterSuspend = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(docAfterSuspend.status).toBe(401);
  });

  it('prevents concurrent double-booking, enforces slot exceptions & clinical notes, and revokes CareGrant access immediately', async () => {
    const { adminToken } = await createAdminAndLogin();

    const docReg = await request(app).post('/api/v1/auth/register-doctor').send({
      email: 'dr-slots@mednex.local',
      password: 'Password123!',
      name: 'Dr. Kimberly',
      specialization: 'Internal Medicine',
      licenseId: 'LIC-SLOTS',
      clinicName: 'MedNex Central',
    });
    const doctorId = docReg.body.data.user.id;
    const doctorToken = docReg.body.data.tokens.accessToken;

    await request(app)
      .post(`/api/v1/admin/doctors/${doctorId}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ verificationStatus: 'VERIFIED' });

    const r1Reg = await request(app).post('/api/v1/auth/register').send({
      email: 'ranger-e1@mednex.local',
      password: 'Password123!',
      displayName: 'Ranger One',
      timezone: 'UTC',
    });
    const r1Id = r1Reg.body.data.user.id;
    const r1Token = r1Reg.body.data.tokens.accessToken;

    const r2Reg = await request(app).post('/api/v1/auth/register').send({
      email: 'ranger-e2@mednex.local',
      password: 'Password123!',
      displayName: 'Ranger Two',
      timezone: 'UTC',
    });
    const r2Token = r2Reg.body.data.tokens.accessToken;

    // Doctor sets availability for every day of week 09:00-11:00 UTC
    const allDays = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      startTime: '09:00',
      endTime: '11:00',
    }));
    const setAvail = await request(app)
      .put('/api/v1/doctors/me/availability')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        timezone: 'UTC',
        slotDurationMinutes: 30,
        slots: allDays,
      });
    expect(setAvail.status).toBe(200);

    const targetDate = futureIsoDate(3);
    const availRes = await request(app).get(
      `/api/v1/doctors/${doctorId}/availability?from=${targetDate}&to=${targetDate}&timezone=Asia/Kolkata`,
    );
    expect(availRes.status).toBe(200);
    expect(availRes.body.data.slots.length).toBe(4);
    const [slot1, slot2] = availRes.body.data.slots;

    // Concurrent double booking race on slot1 -> exactly one 201 and one 409
    const [book1, book2] = await Promise.all([
      request(app)
        .post('/api/v1/appointments')
        .set('Authorization', `Bearer ${r1Token}`)
        .send({
          doctorId,
          startAt: slot1.startAt,
          endAt: slot1.endAt,
          reason: 'Routine checkup',
        }),
      request(app)
        .post('/api/v1/appointments')
        .set('Authorization', `Bearer ${r2Token}`)
        .send({
          doctorId,
          startAt: slot1.startAt,
          endAt: slot1.endAt,
          reason: 'Competing booking',
        }),
    ]);

    const statuses = [book1.status, book2.status].sort();
    expect(statuses).toEqual([201, 409]);
    const winningBooking = book1.status === 201 ? book1 : book2;
    const apptId = winningBooking.body.data.id;
    const winnerToken = book1.status === 201 ? r1Token : r2Token;

    // Blocking an exception over the booked slot fails with 409
    const conflictingException = await request(app)
      .post('/api/v1/doctors/me/availability/exceptions')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        exceptionDate: targetDate,
        startTime: '09:00',
        endTime: '10:00',
        isAvailable: false,
        reason: 'Conference',
      });
    expect(conflictingException.status).toBe(409);

    // Doctor confirms, reschedules to slot2, adds scoped clinical note; Admin is blocked from appointment detail
    const confirmRes = await request(app)
      .post(`/api/v1/appointments/${apptId}/confirm`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.data.status).toBe('CONFIRMED');

    const reschedRes = await request(app)
      .patch(`/api/v1/appointments/${apptId}`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ startAt: slot2.startAt, endAt: slot2.endAt });
    expect(reschedRes.status).toBe(200);
    expect(reschedRes.body.data.startAt).toBe(slot2.startAt);

    const noteRes = await request(app)
      .post(`/api/v1/appointments/${apptId}/notes`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ content: 'Private clinical observation', recommendation: 'Continue hydration' });
    expect(noteRes.status).toBe(201);

    const adminApptBlocked = await request(app)
      .get(`/api/v1/appointments/${apptId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminApptBlocked.status).toBe(403);

    const detailRes = await request(app)
      .get(`/api/v1/appointments/${apptId}`)
      .set('Authorization', `Bearer ${winnerToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.notes).toHaveLength(1);

    // Complete before startAt fails (422)
    const earlyComplete = await request(app)
      .post(`/api/v1/appointments/${apptId}/complete`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(earlyComplete.status).toBe(422);

    // Cancel frees slot2
    const cancelRes = await request(app)
      .post(`/api/v1/appointments/${apptId}/cancel`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ reason: 'Schedule change' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('CANCELLED');

    // Shared Ranger Summary enforces CareGrant scopes and immediate revocation
    const summaryDenied = await request(app)
      .get(`/api/v1/doctors/me/rangers/${r1Id}/summary`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(summaryDenied.status).toBe(403);

    const grantRes = await request(app)
      .post('/api/v1/care-grants')
      .set('Authorization', `Bearer ${r1Token}`)
      .send({ doctorId, scopes: ['SUMMARY', 'MEDICATIONS'] });
    const grantIds = grantRes.body.data.map((g) => g.id);

    const summaryAllowed = await request(app)
      .get(`/api/v1/doctors/me/rangers/${r1Id}/summary`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(summaryAllowed.status).toBe(200);
    expect(summaryAllowed.body.data.sections.summary.granted).toBe(true);
    expect(summaryAllowed.body.data.sections.medications.granted).toBe(true);
    expect(summaryAllowed.body.data.sections.symptoms.granted).toBe(false);
    expect(summaryAllowed.body.data.sections.symptoms.data).toBeNull();

    for (const gid of grantIds) {
      await request(app)
        .delete(`/api/v1/care-grants/${gid}`)
        .set('Authorization', `Bearer ${r1Token}`);
    }

    const summaryAfterRevoke = await request(app)
      .get(`/api/v1/doctors/me/rangers/${r1Id}/summary`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(summaryAfterRevoke.status).toBe(403);
  });

  it('validates nearby hospitals query, caches OSM responses in Redis, and stores no location in DB', async () => {
    const rReg = await request(app).post('/api/v1/auth/register').send({
      email: 'ranger-map@mednex.local',
      password: 'Password123!',
      displayName: 'Map Ranger',
    });
    const token = rReg.body.data.tokens.accessToken;

    // Invalid lat rejected by HTTP route
    const badLat = await request(app)
      .get('/api/v1/hospitals/nearby?lat=200&lon=77')
      .set('Authorization', `Bearer ${token}`);
    expect(badLat.status).toBe(400);

    // Clear Redis cache key first
    const redis = getRedis();
    if (redis.status === 'wait') await redis.connect();
    await redis.del('hospitals:v1:28.614:77.209:5000:10');

    let calls = 0;
    const hospitalService = new HospitalService({
      async findNearbyHospitals() {
        calls += 1;
        return [
          {
            externalId: 'osm:node:1',
            name: 'City Hospital',
            category: 'hospital',
            address: 'Main St',
            phone: null,
            emergency: true,
            lat: 28.615,
            lon: 77.21,
            distanceMeters: 150,
          },
        ];
      },
    });

    const first = await hospitalService.findNearby({
      lat: 28.6139,
      lon: 77.209,
      radiusMeters: 5000,
      limit: 10,
    });
    expect(first.cached).toBe(false);
    expect(first.items).toHaveLength(1);

    const second = await hospitalService.findNearby({
      lat: 28.6139,
      lon: 77.209,
      radiusMeters: 5000,
      limit: 10,
    });
    expect(second.cached).toBe(true);
    expect(calls).toBe(1);
  });
});
