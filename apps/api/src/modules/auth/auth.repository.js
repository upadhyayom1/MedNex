import { prisma } from '../../config/prisma.js';

export function toSafeUser(user) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export class AuthRepository {
  async resetPassword(userId, previousHash, passwordHash) {
    return prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: userId, passwordHash: previousHash, status: 'ACTIVE' },
        data: { passwordHash },
      });
      if (!count) return false;
      await tx.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return true;
    });
  }

  async findUserById(id) {
    return prisma.user.findUnique({ where: { id } });
  }

  async findUserByEmail(email) {
    return prisma.user.findUnique({ where: { email } });
  }

  async createRangerWithProfile(params) {
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: params.email,
          passwordHash: params.passwordHash,
          role: 'RANGER',
          status: 'ACTIVE',
        },
      });

      await tx.rangerProfile.create({
        data: {
          userId: user.id,
          displayName: params.displayName,
          timezone: params.timezone,
          birthYear: params.birthYear ?? null,
          notificationPreferences: {
            leadMinutes: 15,
            channels: ['IN_APP', 'WEB_PUSH'],
            revealMedicationNameInPush: false,
            ...params.notificationPreferences,
          },
          consentFlags: {
            assistantContextEnabled: true,
            predictionEnabled: true,
          },
        },
      });

      await tx.consentRecord.create({
        data: {
          userId: user.id,
          consentType: 'ACCOUNT_TERMS',
          version: 'v1',
          granted: true,
        },
      });

      return user;
    });
  }

  async createDoctorWithProfile(params) {
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: params.email,
          passwordHash: params.passwordHash,
          role: 'DOCTOR',
          status: 'ACTIVE',
        },
      });

      await tx.doctorProfile.create({
        data: {
          userId: user.id,
          name: params.name,
          specialization: params.specialization,
          licenseId: params.licenseId,
          clinicName: params.clinicName,
          clinicCity: params.clinicCity ?? null,
          clinicAddress: params.clinicAddress ?? null,
          verificationStatus: 'UNVERIFIED',
          appointmentSettings: {
            slotDurationMinutes: 30,
            bufferMinutes: 0,
            autoConfirm: false,
          },
        },
      });

      return user;
    });
  }

  async createSession(params) {
    const data = {
      id: params.id,
      userId: params.userId,
      refreshTokenHash: params.refreshTokenHash,
      tokenFamilyId: params.tokenFamilyId,
      userAgent: params.userAgent ?? null,
      ipAddress: params.ipAddress ?? null,
      deviceName: params.deviceName ?? null,
      expiresAt: params.expiresAt,
    };
    if (!params.expectedPasswordHash) return prisma.userSession.create({ data });

    return prisma.$transaction(async (tx) => {
      // Hold the account row until the session is created, so password reset can revoke it.
      const [current] = await tx.$queryRaw`
        SELECT password_hash, status::text FROM users WHERE id = ${params.userId}::uuid FOR SHARE
      `;
      if (current?.password_hash !== params.expectedPasswordHash || current.status !== 'ACTIVE') return null;
      return tx.userSession.create({ data });
    });
  }

  async findSessionById(sessionId) {
    return prisma.userSession.findUnique({
      where: { id: sessionId },
      include: { user: true },
    });
  }

  async rotateSessionToken(params) {
    const result = await prisma.userSession.updateMany({
      where: {
        id: params.sessionId,
        refreshTokenHash: params.expectedHash,
        revokedAt: null,
      },
      data: {
        refreshTokenHash: params.newHash,
        expiresAt: params.newExpiresAt,
        lastUsedAt: new Date(),
      },
    });
    return result.count === 1;
  }

  async revokeTokenFamily(tokenFamilyId) {
    await prisma.userSession.updateMany({
      where: { tokenFamilyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeSession(sessionId, userId) {
    const result = await prisma.userSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count === 1;
  }

  async listActiveSessions(params) {
    const where = {
      userId: params.userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    };

    if (params.cursor) {
      const cursorDate = new Date(params.cursor.createdAt);
      where.OR = [
        { createdAt: { lt: cursorDate } },
        { createdAt: cursorDate, id: { lt: params.cursor.id } },
      ];
    }

    return prisma.userSession.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: params.limit + 1,
    });
  }

  async findSessionOwner(sessionId) {
    return prisma.userSession.findUnique({
      where: { id: sessionId },
      select: { id: true, userId: true },
    });
  }

  async recordLoginSuccess(userId, role, sessionId, requestId) {
    await prisma.auditLog.create({
      data: {
        actorUserId: userId,
        actorRole: role,
        objectType: 'UserSession',
        objectId: sessionId,
        action: 'AUTH_LOGIN',
        requestId: requestId ?? null,
      },
    });
  }
}
