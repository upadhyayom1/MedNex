import { prisma } from '../../config/prisma.js';

export class DosesRepository {
  async getRangerTimezone(rangerId) {
    const profile = await prisma.rangerProfile.findUnique({
      where: { userId: rangerId },
      select: { timezone: true },
    });
    return profile?.timezone ?? 'UTC';
  }

  async findTodayOccurrences(rangerId, startUtc, endUtc) {
    return prisma.doseOccurrence.findMany({
      where: {
        rangerId,
        dueAt: { gte: startUtc, lt: endUtc },
        capsule: { deletedAt: null },
      },
      include: {
        capsule: {
          select: { id: true, name: true, strength: true, unit: true, route: true },
        },
        schedule: { select: { quantityPerDose: true } },
        reminders: { where: { type: 'SNOOZED', state: 'PENDING' }, orderBy: { plannedAt: 'desc' }, take: 1 },
        predictions: {
          orderBy: { predictedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { dueAt: 'asc' },
    });
  }

  async listOccurrences({ rangerId, from, to, status, capsuleId, limit, cursor }) {
    const where = {
      rangerId,
      dueAt: { gte: from, lte: to },
      ...(status ? { status } : {}),
      ...(capsuleId ? { capsuleId } : {}),
    };

    if (cursor) {
      const cursorDate = new Date(cursor.dueAt);
      where.OR = [
        { dueAt: { gt: cursorDate } },
        { dueAt: cursorDate, id: { gt: cursor.id } },
      ];
    }

    return prisma.doseOccurrence.findMany({
      where,
      include: {
        schedule: { select: { quantityPerDose: true } },
        reminders: { where: { type: 'SNOOZED', state: 'PENDING' }, orderBy: { plannedAt: 'desc' }, take: 1 },
        capsule: {
          select: { id: true, name: true, strength: true, unit: true, route: true },
        },
      },
      orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
    });
  }

  async findOccurrenceDetail(id, rangerId) {
    return prisma.doseOccurrence.findFirst({
      where: { id, rangerId },
      include: {
        capsule: {
          select: { id: true, name: true, strength: true, unit: true, route: true },
        },
        events: {
          orderBy: { recordedAt: 'asc' },
        },
        reminders: {
          orderBy: { plannedAt: 'asc' },
        },
      },
    });
  }

  async findOccurrenceById(id) {
    return prisma.doseOccurrence.findUnique({
      where: { id },
      include: {
        capsule: {
          select: { id: true, rangerId: true, name: true, strength: true, unit: true },
        },
      },
    });
  }

  async findCapsuleHistory({ capsuleId, rangerId, from, to, limit, cursor }) {
    const capsule = await prisma.capsule.findFirst({
      where: { id: capsuleId, rangerId },
      select: { id: true, name: true, strength: true, unit: true, status: true },
    });
    if (!capsule) {
      return null;
    }

    const where = {
      capsuleId,
      rangerId,
      ...(from || to
        ? {
            dueAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
    };

    if (cursor) {
      const cursorDate = new Date(cursor.dueAt);
      where.OR = [
        { dueAt: { gt: cursorDate } },
        { dueAt: cursorDate, id: { gt: cursor.id } },
      ];
    }

    const rows = await prisma.doseOccurrence.findMany({
      where,
      include: {
        events: { orderBy: { recordedAt: 'asc' } },
      },
      orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
    });

    return { capsule, rows };
  }
}
