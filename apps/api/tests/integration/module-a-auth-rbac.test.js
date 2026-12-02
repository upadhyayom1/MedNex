import '../helpers/test-env.js';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { hasActiveCareGrant } from '../../src/common/ownership.js';
import { prisma } from '../../src/config/prisma.js';
import { closeRedis } from '../../src/config/redis.js';
import { registerTimezoneChangeListener } from '../../src/modules/users/users.service.js';
import { resetTestDatabase } from '../helpers/test-env.js';

describe('Foundation & Module A: Health, Auth, Users, RBAC, CareGrants', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await closeRedis();
  });

  it('returns live and ready health probes without leaking credentials', async () => {
    const live = await request(app).get('/api/v1/health/live');
    expect(live.status).toBe(200);
    expect(live.body.data.status).toBe('ok');

    const ready = await request(app).get('/api/v1/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.data.status).toBe('ready');
    expect(ready.body.data.checks.database.ok).toBe(true);
    expect(ready.body.data.checks.redis.ok).toBe(true);

    const serialized = JSON.stringify(ready.body);
    expect(serialized).not.toContain('postgresql://');
    expect(serialized).not.toContain('redis://');
  });

  it('registers Ranger, logs in, rotates refresh tokens, detects token reuse, and logs out', async () => {
    const reg = await request(app)
      .post('/api/v1/auth/register')
      .set('X-Request-Id', 'req-test-123456')
      .send({
        email: 'ranger1@mednex.local',
        password: 'RangerPassword123!',
        displayName: 'Tommy Oliver',
        timezone: 'America/New_York',
        birthYear: 1995,
        deviceName: 'Web Chrome',
      });

    expect(reg.status).toBe(201);
    expect(reg.headers['x-request-id']).toBe('req-test-123456');
    expect(reg.body.meta.requestId).toBe('req-test-123456');
    expect(reg.body.data.user.role).toBe('RANGER');
    expect(reg.body.data.user).not.toHaveProperty('passwordHash');
    expect(reg.body.data.tokens.accessToken).toBeTypeOf('string');
    expect(reg.body.data.tokens.refreshToken).toBeTypeOf('string');

    const dup = await request(app).post('/api/v1/auth/register').send({
      email: 'ranger1@mednex.local',
      password: 'RangerPassword123!',
      displayName: 'Duplicate',
    });
    expect(dup.status).toBe(409);

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'ranger1@mednex.local',
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);

    const login = await request(app).post('/api/v1/auth/login').send({
      email: 'ranger1@mednex.local',
      password: 'RangerPassword123!',
      deviceName: 'Mobile Safari',
    });
    expect(login.status).toBe(200);
    const oldRefresh = login.body.data.tokens.refreshToken;

    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefresh });
    expect(refreshed.status).toBe(200);
    const newAccess = refreshed.body.data.tokens.accessToken;
    const newRefresh = refreshed.body.data.tokens.refreshToken;
    expect(newRefresh).not.toBe(oldRefresh);

    const reuse = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: oldRefresh });
    expect(reuse.status).toBe(401);

    const afterRevokeRefresh = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: newRefresh });
    expect(afterRevokeRefresh.status).toBe(401);

    const meAfterRevoke = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${newAccess}`);
    expect(meAfterRevoke.status).toBe(401);

    const logout = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${reg.body.data.tokens.accessToken}`);
    expect(logout.status).toBe(200);

    const meAfterLogout = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${reg.body.data.tokens.accessToken}`);
    expect(meAfterLogout.status).toBe(401);
  });

  it('supports profile updates, timezone listener, session listing, and session revocation', async () => {
    const observedTzChanges = [];
    registerTimezoneChangeListener(async (event) => {
      observedTzChanges.push(event);
    });

    const reg = await request(app).post('/api/v1/auth/register').send({
      email: 'tz-ranger@mednex.local',
      password: 'Password123!',
      displayName: 'Kimberly',
      timezone: 'UTC',
      deviceName: 'Laptop',
    });
    const token1 = reg.body.data.tokens.accessToken;
    const session1 = reg.body.data.sessionId;

    const login2 = await request(app).post('/api/v1/auth/login').send({
      email: 'tz-ranger@mednex.local',
      password: 'Password123!',
      deviceName: 'Tablet',
    });
    const token2 = login2.body.data.tokens.accessToken;

    const badTz = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token1}`)
      .send({ timezone: 'Mars/Olympus_Mons' });
    expect(badTz.status).toBe(400);

    const updated = await request(app)
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${token1}`)
      .send({
        displayName: 'Kimberly Hart',
        timezone: 'Asia/Kolkata',
        notificationPreferences: { leadMinutes: 20, revealMedicationNameInPush: true },
      });
    expect(updated.status).toBe(200);
    expect(updated.body.data.profile.displayName).toBe('Kimberly Hart');
    expect(updated.body.data.profile.timezone).toBe('Asia/Kolkata');
    expect(observedTzChanges).toHaveLength(1);
    expect(observedTzChanges[0]).toMatchObject({
      previousTimezone: 'UTC',
      newTimezone: 'Asia/Kolkata',
    });

    const sessions = await request(app)
      .get('/api/v1/users/me/sessions?limit=1')
      .set('Authorization', `Bearer ${token2}`);
    expect(sessions.status).toBe(200);
    expect(sessions.body.data).toHaveLength(1);
    expect(sessions.body.meta.nextCursor).toBeTypeOf('string');
    expect(JSON.stringify(sessions.body)).not.toContain('refreshTokenHash');

    const page2 = await request(app)
      .get(`/api/v1/users/me/sessions?limit=1&cursor=${sessions.body.meta.nextCursor}`)
      .set('Authorization', `Bearer ${token2}`);
    expect(page2.status).toBe(200);
    expect(page2.body.data).toHaveLength(1);

    const del = await request(app)
      .delete(`/api/v1/users/me/sessions/${session1}`)
      .set('Authorization', `Bearer ${token2}`);
    expect(del.status).toBe(200);

    const useRevoked = await request(app)
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${token1}`);
    expect(useRevoked.status).toBe(401);
  });

  it('enforces Doctor verification and Ranger-owned CareGrant lifecycle', async () => {
    const rangerReg = await request(app).post('/api/v1/auth/register').send({
      email: 'ranger-consent@mednex.local',
      password: 'Password123!',
      displayName: 'Jason Lee',
    });
    const rangerToken = rangerReg.body.data.tokens.accessToken;
    const rangerId = rangerReg.body.data.user.id;

    const otherRangerReg = await request(app).post('/api/v1/auth/register').send({
      email: 'other-ranger@mednex.local',
      password: 'Password123!',
      displayName: 'Billy Cranston',
    });
    const otherRangerToken = otherRangerReg.body.data.tokens.accessToken;

    const doctorReg = await request(app).post('/api/v1/auth/register-doctor').send({
      email: 'dr-zordon@mednex.local',
      password: 'Password123!',
      name: 'Dr. Zordon',
      specialization: 'Internal Medicine',
      licenseId: 'LIC-9001',
      clinicName: 'Command Center Clinic',
    });
    expect(doctorReg.status).toBe(201);
    const doctorToken = doctorReg.body.data.tokens.accessToken;
    const doctorId = doctorReg.body.data.user.id;

    const doctorCreateGrant = await request(app)
      .post('/api/v1/care-grants')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ doctorId, scopes: ['SUMMARY'] });
    expect(doctorCreateGrant.status).toBe(403);

    const unverifiedGrant = await request(app)
      .post('/api/v1/care-grants')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({ doctorId, scopes: ['SUMMARY'] });
    expect(unverifiedGrant.status).toBe(422);

    await prisma.doctorProfile.update({
      where: { userId: doctorId },
      data: { verificationStatus: 'VERIFIED', verifiedAt: new Date() },
    });

    const granted = await request(app)
      .post('/api/v1/care-grants')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({ doctorId, scopes: ['SUMMARY', 'MEDICATIONS'] });
    expect(granted.status).toBe(201);
    expect(granted.body.data).toHaveLength(2);
    const summaryGrantId = granted.body.data.find((g) => g.scope === 'SUMMARY').id;

    const dupGrant = await request(app)
      .post('/api/v1/care-grants')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({ doctorId, scopes: ['SUMMARY'] });
    expect(dupGrant.status).toBe(409);

    expect(await hasActiveCareGrant(rangerId, doctorId, 'SUMMARY')).toBe(true);
    expect(await hasActiveCareGrant(rangerId, doctorId, 'SYMPTOMS')).toBe(false);

    const list = await request(app)
      .get('/api/v1/care-grants')
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(2);

    const otherRevoke = await request(app)
      .delete(`/api/v1/care-grants/${summaryGrantId}`)
      .set('Authorization', `Bearer ${otherRangerToken}`);
    expect(otherRevoke.status).toBe(404);

    const revoke = await request(app)
      .delete(`/api/v1/care-grants/${summaryGrantId}`)
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(revoke.status).toBe(200);
    expect(revoke.body.data.revoked).toBe(true);

    expect(await hasActiveCareGrant(rangerId, doctorId, 'SUMMARY')).toBe(false);
    expect(await hasActiveCareGrant(rangerId, doctorId, 'MEDICATIONS')).toBe(true);
  });
});
