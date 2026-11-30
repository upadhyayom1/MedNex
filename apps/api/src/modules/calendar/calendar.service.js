import crypto from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { getRedis } from '../../config/redis.js';
import { recordAuditLog } from '../../common/audit.js';
import { decryptSecret, encryptSecret } from '../../common/crypto.js';
import { AppError } from '../../common/errors.js';
import {
  GoogleCalendarClient,
  GoogleCalendarError,
} from '../../integrations/google-calendar/google-calendar.client.js';
import { getQueue, QUEUE_NAMES } from '../../jobs/queues.js';
import { buildIcsCalendar } from './ics.js';

const GOOGLE_SCOPES = ['https://www.googleapis.com/auth/calendar.events'];
const OAUTH_STATE_TTL_SECONDS = 600;

const DEFAULT_PREFERENCES = {
  syncDoses: true,
  syncAppointments: true,
  hideMedicationNames: true,
  calendarId: 'primary',
  doseWindowDays: 7,
};

function normalizePreferences(raw) {
  return {
    ...DEFAULT_PREFERENCES,
    ...(raw && typeof raw === 'object' ? raw : {}),
  };
}

function buildPkceChallenge(verifier) {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

function mapSafeConnection(conn) {
  if (!conn) {
    return {
      connected: false,
      provider: null,
      status: null,
      scopes: [],
      preferences: null,
      connectedAt: null,
      updatedAt: null,
    };
  }
  return {
    connected: conn.status === 'ACTIVE',
    provider: conn.provider,
    status: conn.status,
    scopes: conn.scopes,
    preferences: normalizePreferences(conn.preferences),
    connectedAt: conn.connectedAt.toISOString(),
    updatedAt: conn.updatedAt.toISOString(),
  };
}

export class CalendarService {
  constructor(googleClient = new GoogleCalendarClient()) {
    this.googleClient = googleClient;
  }

  providers() {
    return [
      {
        provider: 'google',
        displayName: 'Google Calendar',
        twoWaySync: true,
        configured: this.googleClient.isConfigured(),
        scopes: GOOGLE_SCOPES,
      },
      {
        provider: 'ics',
        displayName: 'iCalendar (.ics) Export',
        twoWaySync: false,
        configured: true,
        scopes: [],
      },
    ];
  }

  async startOAuth(userId, provider) {
    if (provider !== 'google') {
      throw AppError.badRequest(`Unsupported calendar provider: ${provider}`);
    }

    const state = crypto.randomBytes(24).toString('base64url');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = buildPkceChallenge(codeVerifier);

    const redis = getRedis();
    if (redis.status === 'wait') {
      await redis.connect();
    }
    await redis.set(
      `calendar:oauth:${state}`,
      JSON.stringify({ userId, provider, codeVerifier }),
      'EX',
      OAUTH_STATE_TTL_SECONDS,
    );

    const authorizationUrl = this.googleClient.buildAuthorizationUrl({
      state,
      codeChallenge,
      scopes: GOOGLE_SCOPES,
    });

    return {
      provider,
      state,
      scopes: GOOGLE_SCOPES,
      authorizationUrl,
    };
  }

  async completeOAuth(provider, { code, state }, requestId) {
    if (provider !== 'google') {
      throw AppError.badRequest(`Unsupported calendar provider: ${provider}`);
    }

    const redis = getRedis();
    if (redis.status === 'wait') {
      await redis.connect();
    }

    const key = `calendar:oauth:${state}`;
    const rawState = await redis.get(key);
    if (!rawState) {
      throw AppError.badRequest('Invalid or expired OAuth state');
    }
    await redis.del(key);

    const parsedState = JSON.parse(rawState);
    if (parsedState.provider !== provider || !parsedState.userId || !parsedState.codeVerifier) {
      throw AppError.badRequest('Mismatched OAuth state');
    }

    let tokenResponse;
    try {
      tokenResponse = await this.googleClient.exchangeCode({
        code,
        codeVerifier: parsedState.codeVerifier,
      });
    } catch {
      throw AppError.integrationUnavailable('Failed to complete Google Calendar OAuth exchange', 502);
    }

    const secretToStore = tokenResponse.refreshToken ?? tokenResponse.accessToken;
    const encryptedRefreshToken = encryptSecret(secretToStore);
    const scopes = tokenResponse.scope
      ? tokenResponse.scope.split(/\s+/).filter(Boolean)
      : GOOGLE_SCOPES;

    const existing = await prisma.calendarConnection.findUnique({
      where: {
        ownerId_provider: {
          ownerId: parsedState.userId,
          provider,
        },
      },
    });

    const connection = await prisma.calendarConnection.upsert({
      where: {
        ownerId_provider: {
          ownerId: parsedState.userId,
          provider,
        },
      },
      update: {
        encryptedRefreshToken,
        scopes,
        status: 'ACTIVE',
        syncToken: null,
        connectedAt: new Date(),
      },
      create: {
        ownerId: parsedState.userId,
        provider,
        encryptedRefreshToken,
        scopes,
        preferences: existing?.preferences ?? DEFAULT_PREFERENCES,
        status: 'ACTIVE',
      },
    });

    await recordAuditLog({
      actorUserId: parsedState.userId,
      objectType: 'CalendarConnection',
      objectId: connection.id,
      action: 'CALENDAR_CONNECTED',
      metadata: { provider },
      requestId,
    });

    await this.enqueueSyncJob(connection.ownerId, connection.id).catch(() => {});
    return mapSafeConnection(connection);
  }

  async handleProviderCallback(provider, query, requestId) {
    return this.completeOAuth(provider, query, requestId);
  }

  async getConnection(userId) {
    const conn = await prisma.calendarConnection.findFirst({
      where: { ownerId: userId, provider: 'google' },
    });
    return mapSafeConnection(conn);
  }

  async setPreferences(userId, prefs, requestId) {
    const existing = await prisma.calendarConnection.findUnique({
      where: { ownerId_provider: { ownerId: userId, provider: 'google' } },
    });
    if (!existing) {
      throw AppError.notFound('Calendar connection not found');
    }

    const merged = {
      ...normalizePreferences(existing.preferences),
      ...prefs,
    };

    const updated = await prisma.calendarConnection.update({
      where: { id: existing.id },
      data: { preferences: merged },
    });

    await recordAuditLog({
      actorUserId: userId,
      objectType: 'CalendarConnection',
      objectId: existing.id,
      action: 'CALENDAR_PREFERENCES_UPDATED',
      metadata: {
        syncDoses: merged.syncDoses,
        syncAppointments: merged.syncAppointments,
        hideMedicationNames: merged.hideMedicationNames,
      },
      requestId,
    });

    return mapSafeConnection(updated);
  }

  async disconnect(userId, { removeExternalEvents = false } = {}, requestId) {
    const conn = await prisma.calendarConnection.findUnique({
      where: { ownerId_provider: { ownerId: userId, provider: 'google' } },
    });
    if (!conn) {
      throw AppError.notFound('Calendar connection not found');
    }

    let decryptedToken = '';
    if (conn.encryptedRefreshToken) {
      try {
        decryptedToken = decryptSecret(conn.encryptedRefreshToken);
      } catch {
        decryptedToken = '';
      }
    }

    if (removeExternalEvents && conn.status === 'ACTIVE' && decryptedToken) {
      try {
        const { accessToken } = await this.googleClient.refreshAccessToken(decryptedToken);
        const prefs = normalizePreferences(conn.preferences);
        const links = await prisma.calendarEventLink.findMany({
          where: { connectionId: conn.id, syncState: { not: 'DELETED' } },
        });
        for (const link of links) {
          await this.googleClient
            .deleteEvent(accessToken, prefs.calendarId, link.providerEventId)
            .catch(() => {});
        }
      } catch {
        // Best-effort cleanup of external events on disconnect.
      }
    }

    if (decryptedToken) {
      await this.googleClient.revokeToken(decryptedToken);
    }

    await prisma.$transaction(async (tx) => {
      await tx.calendarConnection.update({
        where: { id: conn.id },
        data: {
          status: 'REVOKED',
          encryptedRefreshToken: '',
          syncToken: null,
        },
      });

      await tx.calendarEventLink.updateMany({
        where: { connectionId: conn.id, syncState: { not: 'DELETED' } },
        data: { syncState: 'DELETED' },
      });

      await recordAuditLog(
        {
          actorUserId: userId,
          objectType: 'CalendarConnection',
          objectId: conn.id,
          action: 'CALENDAR_DISCONNECTED',
          metadata: { removeExternalEvents },
          requestId,
        },
        tx,
      );
    });

    try {
      const queue = getQueue(QUEUE_NAMES.CALENDAR_SYNC);
      const job = await queue.getJob(`calendar_sync__${conn.id}`);
      if (job) {
        const state = await job.getState();
        if (state === 'delayed' || state === 'waiting') {
          await job.remove();
        }
      }
    } catch {
      // Ignore queue removal error
    }

    return {
      disconnected: true,
      removeExternalEvents,
    };
  }

  async enqueueSyncJob(userId, connectionId) {
    const queue = getQueue(QUEUE_NAMES.CALENDAR_SYNC);
    const jobId = `calendar_sync__${connectionId}`;
    const existing = await queue.getJob(jobId);
    if (existing) {
      const state = await existing.getState();
      if (state === 'completed' || state === 'failed') {
        await existing.remove();
      }
    }
    return queue.add(
      'sync_calendar_connection',
      { userId, connectionId },
      { jobId },
    );
  }

  async enqueueSync(userId, requestId) {
    const conn = await prisma.calendarConnection.findUnique({
      where: { ownerId_provider: { ownerId: userId, provider: 'google' } },
    });
    if (!conn || conn.status !== 'ACTIVE' || !conn.encryptedRefreshToken) {
      throw AppError.conflict('No active calendar connection found');
    }

    const job = await this.enqueueSyncJob(userId, conn.id);
    await recordAuditLog({
      actorUserId: userId,
      objectType: 'CalendarConnection',
      objectId: conn.id,
      action: 'CALENDAR_SYNC_ENQUEUED',
      requestId,
    });

    return {
      queued: true,
      connectionId: conn.id,
      jobId: job.id,
    };
  }

  async upsertEvent({ connection, accessToken, internalType, internalId, version, eventPayload }) {
    const prefs = normalizePreferences(connection.preferences);
    const existing = await prisma.calendarEventLink.findUnique({
      where: {
        connectionId_internalType_internalId: {
          connectionId: connection.id,
          internalType,
          internalId,
        },
      },
    });

    if (existing && existing.syncState === 'SYNCED' && existing.lastSyncedVersion >= version) {
      return { action: 'UNCHANGED', link: existing };
    }

    if (existing && existing.syncState !== 'DELETED') {
      await this.googleClient.updateEvent(
        accessToken,
        prefs.calendarId,
        existing.providerEventId,
        eventPayload,
      );
      const updated = await prisma.calendarEventLink.update({
        where: { id: existing.id },
        data: { lastSyncedVersion: version, syncState: 'SYNCED' },
      });
      return { action: 'UPDATED', link: updated };
    }

    const created = await this.googleClient.createEvent(
      accessToken,
      prefs.calendarId,
      eventPayload,
    );
    const providerEventId = created?.id ?? `mednex-ext-${internalType}-${internalId}`;

    const link = await prisma.calendarEventLink.upsert({
      where: {
        connectionId_internalType_internalId: {
          connectionId: connection.id,
          internalType,
          internalId,
        },
      },
      update: {
        providerEventId,
        lastSyncedVersion: version,
        syncState: 'SYNCED',
      },
      create: {
        ownerId: connection.ownerId,
        connectionId: connection.id,
        provider: connection.provider,
        providerEventId,
        internalType,
        internalId,
        lastSyncedVersion: version,
        syncState: 'SYNCED',
      },
    });

    return { action: 'CREATED', link };
  }

  async removeEvent({ connection, accessToken, link }) {
    const prefs = normalizePreferences(connection.preferences);
    await this.googleClient.deleteEvent(accessToken, prefs.calendarId, link.providerEventId);
    await prisma.calendarEventLink.update({
      where: { id: link.id },
      data: { syncState: 'DELETED' },
    });
    return { action: 'DELETED', linkId: link.id };
  }

  async syncChangedEvents(userId, now = new Date()) {
    const conn = await prisma.calendarConnection.findUnique({
      where: { ownerId_provider: { ownerId: userId, provider: 'google' } },
    });

    if (!conn || conn.status !== 'ACTIVE' || !conn.encryptedRefreshToken) {
      return { status: 'SKIPPED_DISCONNECTED', created: 0, updated: 0, deleted: 0, inboundUpdates: 0 };
    }

    const prefs = normalizePreferences(conn.preferences);
    let refreshToken;
    try {
      refreshToken = decryptSecret(conn.encryptedRefreshToken);
    } catch {
      return { status: 'SKIPPED_DISCONNECTED', created: 0, updated: 0, deleted: 0, inboundUpdates: 0 };
    }

    let accessToken;
    try {
      const refreshed = await this.googleClient.refreshAccessToken(refreshToken);
      accessToken = refreshed.accessToken;
    } catch (err) {
      if (err instanceof GoogleCalendarError && err.code === 'TOKEN_REVOKED') {
        await prisma.calendarConnection.update({
          where: { id: conn.id },
          data: { status: 'REVOKED', encryptedRefreshToken: '', syncToken: null },
        });
        return { status: 'REVOKED', created: 0, updated: 0, deleted: 0, inboundUpdates: 0 };
      }
      throw err;
    }

    const stats = { status: 'SYNCED', created: 0, updated: 0, deleted: 0, inboundUpdates: 0 };
    const activeInternalKeys = new Set();

    // 1. Outbound sync for bounded future doses
    if (prefs.syncDoses) {
      const windowEnd = new Date(now.getTime() + prefs.doseWindowDays * 86_400_000);
      const doses = await prisma.doseOccurrence.findMany({
        where: {
          rangerId: userId,
          status: 'SCHEDULED',
          dueAt: { gte: now, lte: windowEnd },
          capsule: { status: 'ACTIVE', deletedAt: null },
        },
        include: {
          capsule: { select: { name: true, strength: true, unit: true } },
        },
        orderBy: { dueAt: 'asc' },
        take: 200,
      });

      for (const dose of doses) {
        activeInternalKeys.add(`DOSE:${dose.id}`);
        const endAt = new Date(dose.dueAt.getTime() + 15 * 60_000);
        const summary = prefs.hideMedicationNames
          ? 'Ranger Med-Core Scheduled Dose'
          : `Dose: ${dose.capsule.name} (${dose.capsule.strength} ${dose.capsule.unit})`;
        const version =
          Math.max(1, Math.floor((dose.updatedAt.getTime() - 1_700_000_000_000) / 1000)) +
          dose.scheduleVersion;

        const res = await this.upsertEvent({
          connection: conn,
          accessToken,
          internalType: 'DOSE',
          internalId: dose.id,
          version,
          eventPayload: {
            summary,
            description: 'Scheduled Ranger Med-Core reminder window.',
            start: { dateTime: dose.dueAt.toISOString() },
            end: { dateTime: endAt.toISOString() },
          },
        });
        if (res.action === 'CREATED') stats.created += 1;
        if (res.action === 'UPDATED') stats.updated += 1;
      }
    }

    // 2. Outbound sync for upcoming active appointments
    if (prefs.syncAppointments) {
      const appts = await prisma.appointment.findMany({
        where: {
          OR: [{ rangerId: userId }, { doctorId: userId }],
          status: { in: ['REQUESTED', 'CONFIRMED'] },
          endAt: { gte: now },
        },
        orderBy: { startAt: 'asc' },
        take: 100,
      });

      for (const appt of appts) {
        activeInternalKeys.add(`APPOINTMENT:${appt.id}`);
        const version = Math.max(
          1,
          Math.floor((appt.updatedAt.getTime() - 1_700_000_000_000) / 1000),
        );
        const res = await this.upsertEvent({
          connection: conn,
          accessToken,
          internalType: 'APPOINTMENT',
          internalId: appt.id,
          version,
          eventPayload: {
            summary: `MedNex Care Appointment (${appt.status})`,
            description: 'Ranger Med-Core healthcare appointment.',
            start: { dateTime: appt.startAt.toISOString() },
            end: { dateTime: appt.endAt.toISOString() },
          },
        });
        if (res.action === 'CREATED') stats.created += 1;
        if (res.action === 'UPDATED') stats.updated += 1;
      }
    }

    // 3. Remove external events for links that are no longer active
    const existingLinks = await prisma.calendarEventLink.findMany({
      where: { connectionId: conn.id, syncState: { not: 'DELETED' } },
    });
    for (const link of existingLinks) {
      const key = `${link.internalType}:${link.internalId}`;
      if (!activeInternalKeys.has(key)) {
        await this.removeEvent({ connection: conn, accessToken, link });
        stats.deleted += 1;
      }
    }

    // 4. Inbound incremental sync (Google -> MedNex)
    let changedList;
    try {
      changedList = await this.googleClient.listChangedEvents(accessToken, prefs.calendarId, {
        syncToken: conn.syncToken,
        timeMin: now,
      });
    } catch (err) {
      if (err instanceof GoogleCalendarError && err.code === 'SYNC_TOKEN_EXPIRED') {
        await prisma.calendarConnection.update({
          where: { id: conn.id },
          data: { syncToken: null },
        });
        changedList = await this.googleClient.listChangedEvents(accessToken, prefs.calendarId, {
          syncToken: null,
          timeMin: now,
        });
      } else if (err instanceof GoogleCalendarError && err.code === 'TOKEN_REVOKED') {
        await prisma.calendarConnection.update({
          where: { id: conn.id },
          data: { status: 'REVOKED', encryptedRefreshToken: '', syncToken: null },
        });
        return { ...stats, status: 'REVOKED' };
      } else {
        throw err;
      }
    }

    const inboundItems = Array.isArray(changedList?.items) ? changedList.items : [];
    for (const ext of inboundItems) {
      if (!ext?.id) continue;
      const link = await prisma.calendarEventLink.findUnique({
        where: {
          provider_providerEventId: {
            provider: conn.provider,
            providerEventId: ext.id,
          },
        },
      });
      if (!link || link.internalType !== 'APPOINTMENT' || link.syncState === 'DELETED') {
        continue;
      }

      const appt = await prisma.appointment.findUnique({ where: { id: link.internalId } });
      if (!appt || !['REQUESTED', 'CONFIRMED'].includes(appt.status)) {
        continue;
      }

      if (ext.status === 'cancelled') {
        await prisma.appointment.update({
          where: { id: appt.id },
          data: {
            status: 'CANCELLED',
            cancelledByUserId: conn.ownerId,
            cancellationReason: 'Cancelled from external Google Calendar',
            cancelledAt: now,
          },
        });
        await prisma.calendarEventLink.update({
          where: { id: link.id },
          data: { syncState: 'DELETED' },
        });
        stats.inboundUpdates += 1;
      } else if (ext.start?.dateTime && ext.end?.dateTime) {
        const newStart = new Date(ext.start.dateTime);
        const newEnd = new Date(ext.end.dateTime);
        if (
          !Number.isNaN(newStart.getTime()) &&
          !Number.isNaN(newEnd.getTime()) &&
          newEnd > newStart &&
          (newStart.getTime() !== appt.startAt.getTime() ||
            newEnd.getTime() !== appt.endAt.getTime())
        ) {
          const overlap = await prisma.appointment.findFirst({
            where: {
              id: { not: appt.id },
              doctorId: appt.doctorId,
              status: { in: ['REQUESTED', 'CONFIRMED'] },
              startAt: { lt: newEnd },
              endAt: { gt: newStart },
            },
            select: { id: true },
          });
          if (!overlap) {
            const updatedAppt = await prisma.appointment.update({
              where: { id: appt.id },
              data: { startAt: newStart, endAt: newEnd },
            });
            await prisma.calendarEventLink.update({
              where: { id: link.id },
              data: {
                lastSyncedVersion: Math.floor(updatedAppt.updatedAt.getTime() / 1000),
                syncState: 'SYNCED',
              },
            });
            stats.inboundUpdates += 1;
          } else {
            await prisma.calendarEventLink.update({
              where: { id: link.id },
              data: { syncState: 'ERROR' },
            });
          }
        }
      }
    }

    if (changedList?.nextSyncToken) {
      await prisma.calendarConnection.update({
        where: { id: conn.id },
        data: { syncToken: changedList.nextSyncToken },
      });
    }

    return stats;
  }

  async reconcile() {
    const activeConnections = await prisma.calendarConnection.findMany({
      where: { status: 'ACTIVE' },
      select: { ownerId: true },
    });

    let synced = 0;
    for (const conn of activeConnections) {
      await this.syncChangedEvents(conn.ownerId).catch(() => {});
      synced += 1;
    }
    return { connectionsProcessed: synced };
  }

  async exportIcs(userId, { hideMedicationNames, days = 14 } = {}, now = new Date()) {
    const conn = await prisma.calendarConnection.findFirst({
      where: { ownerId: userId, provider: 'google' },
      select: { preferences: true },
    });
    const prefs = normalizePreferences(conn?.preferences);
    const hideNames =
      hideMedicationNames !== undefined ? hideMedicationNames : prefs.hideMedicationNames;

    const windowEnd = new Date(now.getTime() + days * 86_400_000);
    const [doses, appointments] = await Promise.all([
      prisma.doseOccurrence.findMany({
        where: {
          rangerId: userId,
          status: 'SCHEDULED',
          dueAt: { gte: now, lte: windowEnd },
          capsule: { status: 'ACTIVE', deletedAt: null },
        },
        include: {
          capsule: { select: { name: true, strength: true, unit: true } },
        },
        orderBy: { dueAt: 'asc' },
        take: 250,
      }),
      prisma.appointment.findMany({
        where: {
          OR: [{ rangerId: userId }, { doctorId: userId }],
          status: { in: ['REQUESTED', 'CONFIRMED'] },
          endAt: { gte: now },
          startAt: { lte: windowEnd },
        },
        orderBy: { startAt: 'asc' },
        take: 100,
      }),
    ]);

    const events = [
      ...doses.map((dose) => ({
        uid: `mednex-dose-${dose.id}@mednex.local`,
        startAt: dose.dueAt,
        endAt: new Date(dose.dueAt.getTime() + 15 * 60_000),
        summary: hideNames
          ? 'Ranger Med-Core Scheduled Dose'
          : `Dose: ${dose.capsule.name} (${dose.capsule.strength} ${dose.capsule.unit})`,
        description: 'Scheduled dose occurrence',
        status: 'CONFIRMED',
      })),
      ...appointments.map((appt) => ({
        uid: `mednex-appt-${appt.id}@mednex.local`,
        startAt: appt.startAt,
        endAt: appt.endAt,
        summary: `MedNex Care Appointment (${appt.status})`,
        description: 'Ranger Med-Core appointment',
        status: appt.status === 'CONFIRMED' ? 'CONFIRMED' : 'TENTATIVE',
      })),
    ];

    return buildIcsCalendar({ events, now });
  }
}
