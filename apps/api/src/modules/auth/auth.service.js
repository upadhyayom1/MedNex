import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { recordAuditLog } from '../../common/audit.js';
import {
  hashPassword,
  sha256,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../../common/crypto.js';
import { AppError } from '../../common/errors.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import { AuthRepository, toSafeUser } from './auth.repository.js';

export class AuthService {
  constructor(repo = new AuthRepository()) {
    this.repo = repo;
  }

  async issueSessionAndTokens(user, meta) {
    const sessionId = crypto.randomUUID();
    const tokenFamilyId = crypto.randomUUID();
    const jti = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_SECONDS * 1000);

    const [accessToken, refreshToken] = await Promise.all([
      signAccessToken({ userId: user.id, sessionId, role: user.role }),
      signRefreshToken({ userId: user.id, sessionId, tokenFamilyId, jti }),
    ]);

    const session = await this.repo.createSession({
      id: sessionId,
      userId: user.id,
      refreshTokenHash: sha256(refreshToken),
      tokenFamilyId,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
      deviceName: meta.deviceName,
      expiresAt,
      expectedPasswordHash: meta.expectedPasswordHash,
    });
    if (!session) throw AppError.unauthorized('Sign-in credentials changed. Try again.');

    return {
      user: toSafeUser(user),
      tokens: {
        accessToken,
        refreshToken,
        tokenType: 'Bearer',
        expiresInSeconds: env.JWT_ACCESS_TTL_SECONDS,
      },
      sessionId,
    };
  }

  async registerRanger(input, meta) {
    const existing = await this.repo.findUserByEmail(input.email);
    if (existing) {
      throw AppError.conflict('An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password);
    const user = await this.repo.createRangerWithProfile({
      email: input.email,
      passwordHash,
      displayName: input.displayName,
      timezone: input.timezone,
      birthYear: input.birthYear,
      notificationPreferences: input.notificationPreferences,
    });

    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      objectType: 'User',
      objectId: user.id,
      action: 'REGISTER_RANGER',
      requestId: meta.requestId,
    });

    return this.issueSessionAndTokens(user, { ...meta, deviceName: input.deviceName });
  }

  async registerDoctor(input, meta) {
    const existing = await this.repo.findUserByEmail(input.email);
    if (existing) {
      throw AppError.conflict('An account with this email already exists');
    }

    const passwordHash = await hashPassword(input.password);
    const user = await this.repo.createDoctorWithProfile({
      email: input.email,
      passwordHash,
      name: input.name,
      specialization: input.specialization,
      licenseId: input.licenseId,
      clinicName: input.clinicName,
      clinicCity: input.clinicCity,
      clinicAddress: input.clinicAddress,
    });

    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      objectType: 'DoctorProfile',
      objectId: user.id,
      action: 'REGISTER_DOCTOR_UNVERIFIED',
      requestId: meta.requestId,
    });

    return this.issueSessionAndTokens(user, { ...meta, deviceName: input.deviceName });
  }

  async login(input, meta) {
    const user = await this.repo.findUserByEmail(input.email);
    if (!user || !user.passwordHash) {
      throw AppError.unauthorized('Invalid email or password');
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw AppError.unauthorized('Invalid email or password');
    }

    if (user.status !== 'ACTIVE') {
      throw AppError.forbidden('Account is not active');
    }

    const result = await this.issueSessionAndTokens(user, { ...meta, deviceName: input.deviceName, expectedPasswordHash: user.passwordHash });
    await this.repo.recordLoginSuccess(user.id, user.role, result.sessionId, meta.requestId);
    return result;
  }

  async rotateRefreshToken(rawRefreshToken, meta) {
    let claims;
    try {
      claims = await verifyRefreshToken(rawRefreshToken);
    } catch {
      throw AppError.unauthorized('Invalid or expired refresh token');
    }

    const session = await this.repo.findSessionById(claims.sid);
    if (!session || session.userId !== claims.sub) {
      throw AppError.unauthorized('Refresh session not found');
    }

    const presentedHash = sha256(rawRefreshToken);

    // Reuse detection: revoke the entire token family if a rotated/revoked token is presented.
    if (session.revokedAt !== null || session.refreshTokenHash !== presentedHash) {
      await this.repo.revokeTokenFamily(session.tokenFamilyId);
      await recordAuditLog({
        actorUserId: session.userId,
        actorRole: session.user.role,
        objectType: 'UserSession',
        objectId: session.id,
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        metadata: { tokenFamilyId: session.tokenFamilyId },
        requestId: meta.requestId,
      });
      throw AppError.unauthorized('Refresh token reuse detected; session family revoked');
    }

    if (session.expiresAt <= new Date() || session.user.status !== 'ACTIVE') {
      throw AppError.unauthorized('Refresh session expired or account inactive');
    }

    const newJti = crypto.randomUUID();
    const newExpiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_SECONDS * 1000);
    const [accessToken, refreshToken] = await Promise.all([
      signAccessToken({ userId: session.user.id, sessionId: session.id, role: session.user.role }),
      signRefreshToken({
        userId: session.user.id,
        sessionId: session.id,
        tokenFamilyId: session.tokenFamilyId,
        jti: newJti,
      }),
    ]);

    const rotated = await this.repo.rotateSessionToken({
      sessionId: session.id,
      expectedHash: presentedHash,
      newHash: sha256(refreshToken),
      newExpiresAt,
    });

    if (!rotated) {
      await this.repo.revokeTokenFamily(session.tokenFamilyId);
      throw AppError.unauthorized('Concurrent refresh conflict; session family revoked');
    }

    return {
      user: toSafeUser(session.user),
      tokens: {
        accessToken,
        refreshToken,
        tokenType: 'Bearer',
        expiresInSeconds: env.JWT_ACCESS_TTL_SECONDS,
      },
      sessionId: session.id,
    };
  }

  async logout(userId, sessionId, requestId) {
    await this.repo.revokeSession(sessionId, userId);
    await recordAuditLog({
      actorUserId: userId,
      objectType: 'UserSession',
      objectId: sessionId,
      action: 'AUTH_LOGOUT',
      requestId,
    });
    return { loggedOut: true };
  }

  async listSessions({ userId, currentSessionId, limit, cursor }) {
    const decodedCursor = cursor ? decodeCursor(cursor) : undefined;

    const rows = await this.repo.listActiveSessions({
      userId,
      limit,
      cursor: decodedCursor,
    });

    const { items, nextCursor } = paginateRows(rows, limit, (row) => ({
      createdAt: row.createdAt.toISOString(),
      id: row.id,
    }));

    return {
      items: items.map((s) => ({
        id: s.id,
        deviceName: s.deviceName,
        userAgent: s.userAgent,
        ipAddress: s.ipAddress,
        isCurrent: s.id === currentSessionId,
        lastUsedAt: s.lastUsedAt.toISOString(),
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
      })),
      nextCursor,
    };
  }

  async revokeSession(userId, sessionId, requestId) {
    const owner = await this.repo.findSessionOwner(sessionId);
    if (!owner || owner.userId !== userId) {
      throw AppError.notFound('Session not found');
    }
    await this.repo.revokeSession(sessionId, userId);
    await recordAuditLog({
      actorUserId: userId,
      objectType: 'UserSession',
      objectId: sessionId,
      action: 'SESSION_REVOKED',
      requestId,
    });
    return { revoked: true };
  }
}
