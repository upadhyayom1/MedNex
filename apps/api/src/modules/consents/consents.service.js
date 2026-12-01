import { prisma } from '../../config/prisma.js';
import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import { ConsentsRepository } from './consents.repository.js';

function mapGrant(grant) {
  return {
    id: grant.id,
    rangerId: grant.rangerId,
    doctorId: grant.doctorId,
    doctorName: grant.doctor?.doctorProfile?.name ?? null,
    scope: grant.scope,
    grantedAt: grant.grantedAt.toISOString(),
    revokedAt: grant.revokedAt ? grant.revokedAt.toISOString() : null,
    expiresAt: grant.expiresAt ? grant.expiresAt.toISOString() : null,
  };
}

export class ConsentService {
  constructor(repo = new ConsentsRepository()) {
    this.repo = repo;
  }

  async grant(rangerId, input, requestId) {
    const doctor = await this.repo.findDoctorForGrant(input.doctorId);
    if (!doctor || doctor.role !== 'DOCTOR' || doctor.status !== 'ACTIVE') {
      throw AppError.notFound('Doctor not found');
    }

    if (!doctor.doctorProfile || doctor.doctorProfile.verificationStatus !== 'VERIFIED') {
      throw AppError.unprocessable('Care grants can only be issued to verified doctors');
    }

    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    if (expiresAt && expiresAt <= new Date()) {
      throw AppError.unprocessable('expiresAt must be in the future');
    }

    let created;
    try {
      created = await this.repo.createGrants({
        rangerId,
        doctorId: input.doctorId,
        scopes: input.scopes,
        expiresAt,
      });
    } catch (err) {
      if (err?.isConflict) {
        throw AppError.conflict(err.message);
      }
      throw err;
    }

    await recordAuditLog({
      actorUserId: rangerId,
      actorRole: 'RANGER',
      objectType: 'CareGrant',
      objectId: input.doctorId,
      action: 'CARE_GRANT_ISSUED',
      metadata: {
        doctorId: input.doctorId,
        scopes: input.scopes,
      },
      requestId,
    });

    return created.map(mapGrant);
  }

  async replaceDoctorAccess(rangerId, doctorId, scopes, requestId) {
    return prisma.$transaction(async (tx) => {
      const now = new Date();
      const existing = await tx.careGrant.findMany({ where: { rangerId, doctorId, revokedAt: null } });
      const keep = existing.filter((grant) =>
        scopes.includes(grant.scope) && (!grant.expiresAt || grant.expiresAt > now),
      );
      const removed = existing.filter((grant) => !keep.includes(grant)).map((grant) => grant.id);
      const added = scopes.filter((scope) => !keep.some((grant) => grant.scope === scope));
      if (added.length > 0) {
        const doctor = await tx.user.findUnique({
          where: { id: doctorId },
          select: { role: true, status: true, doctorProfile: { select: { verificationStatus: true } } },
        });
        if (doctor?.role !== 'DOCTOR' || doctor.status !== 'ACTIVE' || doctor.doctorProfile?.verificationStatus !== 'VERIFIED') {
          throw AppError.unprocessable('Care grants can only be issued to verified doctors');
        }
      }
      if (removed.length) await tx.careGrant.updateMany({ where: { id: { in: removed } }, data: { revokedAt: now } });
      if (added.length) await tx.careGrant.createMany({ data: added.map((scope) => ({ rangerId, doctorId, scope })) });
      if (removed.length || added.length) {
        await recordAuditLog({
          actorUserId: rangerId, actorRole: 'RANGER', objectType: 'CareGrant', objectId: doctorId,
          action: 'CARE_GRANT_SCOPES_UPDATED', metadata: { doctorId, scopes }, requestId,
        }, tx);
      }
      return { doctorId, scopes };
    }, { isolationLevel: 'Serializable' }).catch((error) => {
      if (['P2034', 'P2002'].includes(error.code)) throw AppError.conflict('Care grants changed. Refresh and try again.');
      throw error;
    });
  }

  async listForRanger(rangerId, query) {
    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;

    const rows = await this.repo.listForRanger({
      rangerId,
      doctorId: query.doctorId,
      activeOnly: query.activeOnly,
      limit: query.limit,
      cursor: decodedCursor,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      grantedAt: row.grantedAt.toISOString(),
      id: row.id,
    }));

    return {
      items: items.map(mapGrant),
      nextCursor,
    };
  }

  async revoke(rangerId, grantId, requestId) {
    const existing = await this.repo.findById(grantId);
    if (!existing || existing.rangerId !== rangerId) {
      throw AppError.notFound('Care grant not found');
    }

    if (existing.revokedAt !== null) {
      throw AppError.conflict('Care grant is already revoked');
    }

    const revoked = await this.repo.revokeGrant(grantId, new Date());

    await recordAuditLog({
      actorUserId: rangerId,
      actorRole: 'RANGER',
      objectType: 'CareGrant',
      objectId: grantId,
      action: 'CARE_GRANT_REVOKED',
      metadata: {
        doctorId: existing.doctorId,
        scope: existing.scope,
      },
      requestId,
    });

    return {
      id: revoked.id,
      revoked: true,
      revokedAt: revoked.revokedAt.toISOString(),
    };
  }
}
