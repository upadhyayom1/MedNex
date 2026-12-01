import { prisma } from '../../config/prisma.js';

export class SymptomsRepository {
  async createEntry(data, tx = prisma) {
    return tx.symptomEntry.create({ data });
  }

  async findById(id, { includeDeleted = false } = {}) {
    return prisma.symptomEntry.findFirst({
      where: {
        id,
        ...(includeDeleted ? {} : { deletedAt: null }),
      },
      include: {
        revisions: { orderBy: { createdAt: 'asc' } },
      },
    });
  }

  async findManyByIdsForRanger(ids, rangerId) {
    return prisma.symptomEntry.findMany({
      where: {
        id: { in: ids },
        rangerId,
        deletedAt: null,
      },
    });
  }

  async list({ rangerId, from, to, q, minSeverity, maxSeverity, limit, cursor }) {
    const where = {
      rangerId,
      deletedAt: null,
      ...(from || to
        ? {
            startedAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
      ...(q
        ? {
            OR: [
              { symptomName: { contains: q, mode: 'insensitive' } },
              { symptomCode: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(minSeverity !== undefined || maxSeverity !== undefined
        ? {
            severity: {
              ...(minSeverity !== undefined ? { gte: minSeverity } : {}),
              ...(maxSeverity !== undefined ? { lte: maxSeverity } : {}),
            },
          }
        : {}),
    };

    if (cursor) {
      const cursorDate = new Date(cursor.createdAt);
      where.AND = [
        {
          OR: [
            { createdAt: { lt: cursorDate } },
            { createdAt: cursorDate, id: { lt: cursor.id } },
          ],
        },
      ];
    }

    return prisma.symptomEntry.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
  }

  async createAssessment(data) {
    return prisma.symptomAssessment.create({ data });
  }

  async findAssessmentById(id) {
    return prisma.symptomAssessment.findUnique({ where: { id } });
  }

  async findAssessmentsForEntry(rangerId, entryId) {
    return prisma.symptomAssessment.findMany({
      where: {
        rangerId,
        entryIds: { has: entryId },
      },
      orderBy: { generatedAt: 'desc' },
    });
  }

  async findAssessmentsForEntries(rangerId, entryIds) {
    return prisma.symptomAssessment.findMany({
      where: { rangerId, entryIds: { hasSome: entryIds } },
      orderBy: [{ generatedAt: 'desc' }, { id: 'desc' }],
    });
  }

  async getRangerAgeBand(rangerId) {
    const profile = await prisma.rangerProfile.findUnique({
      where: { userId: rangerId },
      select: { birthYear: true },
    });
    if (!profile?.birthYear) return null;
    const age = new Date().getUTCFullYear() - profile.birthYear;
    if (age < 18) return 'UNDER_18';
    if (age < 35) return '18_34';
    if (age < 55) return '35_54';
    if (age < 75) return '55_74';
    return '75_PLUS';
  }
}
