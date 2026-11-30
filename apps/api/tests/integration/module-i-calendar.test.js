import '../helpers/test-env.js';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { closeRedis } from '../../src/config/redis.js';
import { closeQueues } from '../../src/jobs/queues.js';
import { GoogleCalendarError } from '../../src/integrations/google-calendar/google-calendar.client.js';
import { CalendarService } from '../../src/modules/calendar/calendar.service.js';
import { resetTestDatabase } from '../helpers/test-env.js';

function isoDateDaysFromNow(days) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

describe('Module I: Calendar OAuth, Two-Way Sync, Replay Safety, Disconnect & ICS Export', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await closeQueues();
    await prisma.$disconnect();
    await closeRedis();
  });

  it('completes OAuth PKCE with encrypted tokens, prevents replay duplicates, handles two-way cancel, and stops after disconnect', async () => {
    const rangerReg = await request(app).post('/api/v1/auth/register').send({
      email: 'cal-ranger@mednex.local',
      password: 'Password123!',
      displayName: 'Cal Ranger',
      timezone: 'UTC',
    });
    const rangerId = rangerReg.body.data.user.id;
    const token = rangerReg.body.data.tokens.accessToken;

    // 1) Providers & startOAuth
    const providers = await request(app)
      .get('/api/v1/calendar/providers')
      .set('Authorization', `Bearer ${token}`);
    expect(providers.status).toBe(200);
    expect(providers.body.data.map((p) => p.provider)).toEqual(['google', 'ics']);

    const startRes = await request(app)
      .get('/api/v1/calendar/connect/google')
      .set('Authorization', `Bearer ${token}`);
    expect(startRes.status).toBe(200);
    const { state, authorizationUrl } = startRes.body.data;
    expect(authorizationUrl).toContain('code_challenge_method=S256');
    expect(authorizationUrl).toContain('calendar.events');

    // Forged callback state is rejected
    const badCallback = await request(app).get(
      '/api/v1/calendar/callback/google?code=abc&state=forged-invalid-state-1234',
    );
    expect(badCallback.status).toBe(400);

    // Mock Google Calendar provider tracking created/updated/deleted events
    const externalEvents = new Map();
    let seq = 0;
    let inboundQueue = [];
    let forceTokenRevoked = false;

    const mockGoogleClient = {
      isConfigured: () => true,
      async exchangeCode() {
        return {
          accessToken: 'google-access-1',
          refreshToken: 'super-secret-google-refresh-token',
          scope: 'https://www.googleapis.com/auth/calendar.events',
        };
      },
      async refreshAccessToken() {
        if (forceTokenRevoked) {
          throw new GoogleCalendarError('Revoked', { statusCode: 401, code: 'TOKEN_REVOKED' });
        }
        return { accessToken: 'google-access-fresh' };
      },
      async revokeToken() {},
      async createEvent(_token, _calId, payload) {
        seq += 1;
        const id = `gcal-evt-${seq}`;
        externalEvents.set(id, { id, ...payload, status: 'confirmed' });
        return { id };
      },
      async updateEvent(_token, _calId, eventId, payload) {
        externalEvents.set(eventId, { id: eventId, ...payload, status: 'confirmed' });
        return { id: eventId };
      },
      async deleteEvent(_token, _calId, eventId) {
        externalEvents.delete(eventId);
        return null;
      },
      async listChangedEvents() {
        const items = inboundQueue;
        inboundQueue = [];
        return { items, nextSyncToken: `sync-tok-${seq}` };
      },
    };

    const calService = new CalendarService(mockGoogleClient);
    const connected = await calService.completeOAuth('google', { code: 'auth-code-1', state }, 'req-1');
    expect(connected.connected).toBe(true);

    // State cannot be reused (CSRF protection)
    await expect(
      calService.completeOAuth('google', { code: 'auth-code-1', state }, 'req-2'),
    ).rejects.toThrow();

    // Verify refresh token is encrypted in DB and hidden from GET /calendar/connection
    const dbConn = await prisma.calendarConnection.findFirst({ where: { ownerId: rangerId } });
    expect(dbConn.encryptedRefreshToken).not.toContain('super-secret-google-refresh-token');

    const getConn = await request(app)
      .get('/api/v1/calendar/connection')
      .set('Authorization', `Bearer ${token}`);
    expect(getConn.status).toBe(200);
    expect(getConn.body.data.connected).toBe(true);
    expect(JSON.stringify(getConn.body)).not.toContain('super-secret-google-refresh-token');

    // 2) Create a capsule + verified doctor appointment
    const capRes = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'PrivateMedAlpha',
        strength: '50',
        unit: 'mg',
        dosageInstructions: 'Daily',
        startDate: isoDateDaysFromNow(1),
        endDate: isoDateDaysFromNow(3),
        schedule: { localTimes: ['10:00'], recurrenceType: 'DAILY' },
      });
    const occ1 = capRes.body.data.nextDoses[0];

    const docUser = await prisma.user.create({
      data: { email: 'doc-cal@mednex.local', role: 'DOCTOR', status: 'ACTIVE' },
    });
    await prisma.doctorProfile.create({
      data: {
        userId: docUser.id,
        name: 'Dr. Cal',
        specialization: 'Care',
        licenseId: 'LIC-CAL',
        clinicName: 'Clinic',
        verificationStatus: 'VERIFIED',
      },
    });
    const apptStart = new Date(Date.now() + 2 * 86_400_000);
    const apptEnd = new Date(apptStart.getTime() + 30 * 60_000);
    const appt = await prisma.appointment.create({
      data: {
        rangerId,
        doctorId: docUser.id,
        startAt: apptStart,
        endAt: apptEnd,
        reason: 'Follow up',
        status: 'CONFIRMED',
      },
    });

    // 3) First sync creates events (3 doses + 1 appointment = 4) and hides medication name by default
    const sync1 = await calService.syncChangedEvents(rangerId);
    expect(sync1.status).toBe('SYNCED');
    expect(sync1.created).toBe(4);
    expect(externalEvents.size).toBe(4);
    const doseEventsText = [...externalEvents.values()].map((e) => e.summary).join(' ');
    expect(doseEventsText).not.toContain('PrivateMedAlpha');

    // 4) Replayed sync creates ZERO duplicates
    const sync2 = await calService.syncChangedEvents(rangerId);
    expect(sync2.created).toBe(0);
    expect(sync2.updated).toBe(0);
    expect(externalEvents.size).toBe(4);

    // 5) Mark occ1 TAKEN -> next sync removes external dose event
    await request(app)
      .post(`/api/v1/doses/${occ1.id}/take`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    const sync3 = await calService.syncChangedEvents(rangerId);
    expect(sync3.deleted).toBe(1);
    expect(externalEvents.size).toBe(3);

    // 6) Inbound Google cancellation of appointment propagates to MedNex DB
    const apptLink = await prisma.calendarEventLink.findFirst({
      where: { ownerId: rangerId, internalType: 'APPOINTMENT', internalId: appt.id },
    });
    inboundQueue.push({ id: apptLink.providerEventId, status: 'cancelled' });
    const sync4 = await calService.syncChangedEvents(rangerId);
    expect(sync4.inboundUpdates).toBe(1);
    const cancelledAppt = await prisma.appointment.findUnique({ where: { id: appt.id } });
    expect(cancelledAppt.status).toBe('CANCELLED');

    // 7) .ics export returns stable UIDs & respects hideMedicationNames
    const icsPrivacy = await request(app)
      .get('/api/v1/calendar/export.ics')
      .set('Authorization', `Bearer ${token}`);
    expect(icsPrivacy.status).toBe(200);
    expect(icsPrivacy.headers['content-type']).toContain('text/calendar');
    expect(icsPrivacy.text).toContain('UID:mednex-dose-');
    expect(icsPrivacy.text).not.toContain('PrivateMedAlpha');

    const icsRevealed = await request(app)
      .get('/api/v1/calendar/export.ics?hideMedicationNames=false')
      .set('Authorization', `Bearer ${token}`);
    expect(icsRevealed.text).toContain('PrivateMedAlpha');

    // 8) Disconnect stops syncing immediately
    const disconnectRes = await request(app)
      .delete('/api/v1/calendar/connection')
      .set('Authorization', `Bearer ${token}`);
    expect(disconnectRes.status).toBe(200);

    const syncEndpointAfterDisconnect = await request(app)
      .post('/api/v1/calendar/sync')
      .set('Authorization', `Bearer ${token}`);
    expect(syncEndpointAfterDisconnect.status).toBe(409);

    const workerSyncAfterDisconnect = await calService.syncChangedEvents(rangerId);
    expect(workerSyncAfterDisconnect.status).toBe('SKIPPED_DISCONNECTED');
  });
});
