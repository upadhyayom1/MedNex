import { prisma } from '../../config/prisma.js';

export class CapsulesRepository {
  async getRangerPreferences(rangerId) {
    return prisma.rangerProfile.findUnique({
      where: { userId: rangerId },
      select: { timezone: true, notificationPreferences: true },
    });
  }

  async findByIdForOwner(id, rangerId, { includeDeleted = false } = {}) {
    return prisma.capsule.findFirst({
      where: {
        id,
        rangerId,
        ...(includeDeleted ? {} : { deletedAt: null }),
      },
      include: {
        schedules: {
          where: { isActive: true },
          take: 1,
        },
      },
    });
  }

  async list({ rangerId, status, q, limit, cursor }) {
    const where = {
      rangerId,
      ...(status === 'ARCHIVED' ? {} : { deletedAt: null }),
      ...(status ? { status } : {}),
      ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
    };

    if (cursor) {
      const cursorDate = new Date(cursor.createdAt);
      where.OR = [
        { createdAt: { lt: cursorDate } },
        { createdAt: cursorDate, id: { lt: cursor.id } },
      ];
    }

    return prisma.capsule.findMany({
      where,
      include: {
        schedules: {
          where: { isActive: true },
          take: 1,
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
  }

  async listUpcomingOccurrences(capsuleId, fromUtc = new Date(), limit = 10) {
    return prisma.doseOccurrence.findMany({
      where: {
        capsuleId,
        dueAt: { gte: fromUtc },
        status: 'SCHEDULED',
      },
      orderBy: { dueAt: 'asc' },
      take: limit,
    });
  }

  async updateMetadata(id, data, tx = prisma) {
    return tx.capsule.update({
      where: { id },
      data,
      include: {
        schedules: {
          where: { isActive: true },
          take: 1,
        },
      },
    });
  }
}
