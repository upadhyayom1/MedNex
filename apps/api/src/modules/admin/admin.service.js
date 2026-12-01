import { prisma, checkDatabaseHealth } from '../../config/prisma.js';
import { checkRedisHealth } from '../../config/redis.js';
import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import { IntelligenceClient } from '../../integrations/intelligence/intelligence.client.js';
import { getQueuesHealthSummary } from '../../jobs/queues.js';

export class AdminService {
  async listUsers(query) {
    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const where = {
      ...(query.role ? { role: query.role } : {}),
      ...(query.status ? { status: query.status } : {}),
    };

    if (decodedCursor) {
      const cursorDate = new Date(decodedCursor.createdAt);
      where.OR = [
        { createdAt: { lt: cursorDate } },
        { createdAt: cursorDate, id: { lt: decodedCursor.id } },
      ];
    }

    const rows = await prisma.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        rangerProfile: { select: { displayName: true } },
        doctorProfile: {
          select: {
            name: true,
            verificationStatus: true,
            specialization: true,
            clinicName: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      createdAt: row.createdAt.toISOString(),
      id: row.id,
    }));

    return {
      items: items.map((u) => ({
        id: u.id,
        email: u.email,
        displayName: u.rangerProfile?.displayName ?? u.doctorProfile?.name ?? null,
        role: u.role,
        status: u.status,
        createdAt: u.createdAt.toISOString(),
        updatedAt: u.updatedAt.toISOString(),
        ...(u.doctorProfile ? { doctorVerification: u.doctorProfile } : {}),
      })),
      nextCursor,
    };
  }

  async setStatus(adminUserId, targetUserId, input, requestId) {
    const existing = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, role: true, status: true },
    });
    if (!existing) {
      throw AppError.notFound('User not found');
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: targetUserId },
        data: { status: input.status },
        select: {
          id: true,
          email: true,
          role: true,
          status: true,
          updatedAt: true,
        },
      });

      if (input.status === 'SUSPENDED') {
        await tx.userSession.updateMany({
          where: { userId: targetUserId, revokedAt: null },
          data: { revokedAt: now },
        });
      }

      await recordAuditLog(
        {
          actorUserId: adminUserId,
          actorRole: 'HEALTH_ADMIN',
          objectType: 'User',
          objectId: targetUserId,
          action: `USER_STATUS_${input.status}`,
          metadata: {
            previousStatus: existing.status,
            newStatus: input.status,
            reason: input.reason ?? null,
          },
          requestId,
        },
        tx,
      );

      return user;
    });

    return {
      ...updated,
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async verifyDoctor(adminUserId, doctorUserId, input, requestId) {
    const doctor = await prisma.user.findUnique({
      where: { id: doctorUserId },
      include: { doctorProfile: true },
    });
    if (!doctor || doctor.role !== 'DOCTOR' || !doctor.doctorProfile) {
      throw AppError.notFound('Doctor account not found');
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const profile = await tx.doctorProfile.update({
        where: { userId: doctorUserId },
        data: {
          verificationStatus: input.verificationStatus,
          verifiedAt: input.verificationStatus === 'VERIFIED' ? now : null,
          verifiedByUserId: adminUserId,
          verificationNotes: input.verificationNotes ?? null,
        },
      });

      await recordAuditLog(
        {
          actorUserId: adminUserId,
          actorRole: 'HEALTH_ADMIN',
          objectType: 'DoctorProfile',
          objectId: doctorUserId,
          action: `DOCTOR_${input.verificationStatus}`,
          metadata: {
            previousStatus: doctor.doctorProfile.verificationStatus,
            newStatus: input.verificationStatus,
          },
          requestId,
        },
        tx,
      );

      return profile;
    });

    return {
      doctorId: updated.userId,
      name: updated.name,
      specialization: updated.specialization,
      licenseId: updated.licenseId,
      verificationStatus: updated.verificationStatus,
      verifiedAt: updated.verifiedAt ? updated.verifiedAt.toISOString() : null,
    };
  }

  async jobHealth() {
    const intelligenceClient = new IntelligenceClient();
    const now = new Date();
    const [
      database,
      redis,
      intelligenceReady,
      queues,
      failedRemindersCount,
      failedCalendarLinksCount,
      revokedPushSubscriptionsCount,
      expiredIdempotencyCount,
    ] = await Promise.all([
      checkDatabaseHealth(),
      checkRedisHealth(),
      intelligenceClient.checkReadiness('admin-health-check'),
      getQueuesHealthSummary().catch(() => null),
      prisma.reminder.count({ where: { state: 'FAILED' } }),
      prisma.calendarEventLink.count({ where: { syncState: 'ERROR' } }),
      prisma.pushSubscription.count({ where: { revokedAt: { not: null } } }),
      prisma.idempotencyRecord.count({ where: { expiresAt: { lte: now } } }),
    ]);

    return {
      timestamp: now.toISOString(),
      dependencies: {
        database,
        redis,
        intelligence: { ok: intelligenceReady !== null },
      },
      queues,
      operationalCounts: {
        failedRemindersCount,
        failedCalendarLinksCount,
        revokedPushSubscriptionsCount,
        expiredIdempotencyCount,
      },
    };
  }

  async listAudit(query) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from > to) {
      throw AppError.unprocessable('from must be on or before to');
    }

    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const where = {
      ...(query.actorUserId ? { actorUserId: query.actorUserId } : {}),
      ...(query.objectType ? { objectType: query.objectType } : {}),
      ...(query.action ? { action: query.action } : {}),
      ...(from || to
        ? {
            recordedAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
    };

    if (decodedCursor) {
      const cursorDate = new Date(decodedCursor.recordedAt);
      where.AND = [
        {
          OR: [
            { recordedAt: { lt: cursorDate } },
            { recordedAt: cursorDate, id: { lt: decodedCursor.id } },
          ],
        },
      ];
    }

    const rows = await prisma.auditLog.findMany({
      where,
      orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      recordedAt: row.recordedAt.toISOString(),
      id: row.id,
    }));

    return {
      items: items.map((a) => ({
        id: a.id,
        actorUserId: a.actorUserId,
        actorRole: a.actorRole,
        objectType: a.objectType,
        objectId: a.objectId,
        action: a.action,
        metadata: a.metadata,
        requestId: a.requestId,
        recordedAt: a.recordedAt.toISOString(),
      })),
      nextCursor,
    };
  }
}
