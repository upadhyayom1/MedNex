import { prisma } from '../../config/prisma.js';

export class ConsentsRepository {
  async findDoctorForGrant(doctorId) {
    return prisma.user.findUnique({
      where: { id: doctorId },
      select: {
        id: true,
        role: true,
        status: true,
        doctorProfile: {
          select: {
            name: true,
            verificationStatus: true,
          },
        },
      },
    });
  }

  async createGrants(params) {
    return prisma.$transaction(async (tx) => {
      const created = [];
      for (const scope of params.scopes) {
        const grant = await tx.careGrant.create({
          data: {
            rangerId: params.rangerId,
            doctorId: params.doctorId,
            scope,
            expiresAt: params.expiresAt,
          },
          include: {
            doctor: {
              select: {
                doctorProfile: { select: { name: true } },
              },
            },
          },
        });
        created.push(grant);
      }
      return created;
    });
  }

  async listForRanger(params) {
    const where = {
      rangerId: params.rangerId,
      ...(params.doctorId ? { doctorId: params.doctorId } : {}),
      ...(params.activeOnly !== false ? { revokedAt: null } : {}),
    };

    if (params.cursor) {
      const cursorDate = new Date(params.cursor.grantedAt);
      where.OR = [
        { grantedAt: { lt: cursorDate } },
        { grantedAt: cursorDate, id: { lt: params.cursor.id } },
      ];
    }

    return prisma.careGrant.findMany({
      where,
      include: {
        doctor: {
          select: {
            doctorProfile: { select: { name: true } },
          },
        },
      },
      orderBy: [{ grantedAt: 'desc' }, { id: 'desc' }],
      take: params.limit + 1,
    });
  }

  async findById(id) {
    return prisma.careGrant.findUnique({ where: { id } });
  }

  async revokeGrant(id, revokedAt) {
    return prisma.careGrant.update({
      where: { id },
      data: { revokedAt },
    });
  }
}
