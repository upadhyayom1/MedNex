import { prisma } from '../../config/prisma.js';

export class DashboardRepository {
  async getRangerTimezone(rangerId) {
    const profile = await prisma.rangerProfile.findUnique({
      where: { userId: rangerId },
      select: { timezone: true },
    });
    return profile?.timezone ?? 'UTC';
  }

  async findOccurrencesInRange(rangerId, from, to) {
    return prisma.doseOccurrence.findMany({
      where: {
        rangerId,
        dueAt: { gte: from, lte: to },
      },
      select: {
        id: true,
        dueAt: true,
        localDate: true,
        status: true,
        takenAt: true,
        finalizedAt: true,
      },
      orderBy: { dueAt: 'asc' },
    });
  }

  async findSymptomsInRange(rangerId, from, to) {
    return prisma.symptomEntry.findMany({
      where: {
        rangerId,
        deletedAt: null,
        startedAt: { gte: from, lte: to },
      },
      orderBy: { startedAt: 'desc' },
    });
  }

  async findNextAppointment(rangerId, now) {
    return prisma.appointment.findFirst({
      where: {
        rangerId,
        status: { in: ['REQUESTED', 'CONFIRMED'] },
        startAt: { gte: now },
      },
      include: {
        doctor: {
          select: {
            doctorProfile: { select: { name: true, specialization: true, clinicName: true } },
          },
        },
      },
      orderBy: { startAt: 'asc' },
    });
  }

  async findHighRiskAlerts(rangerId, now) {
    return prisma.predictionResult.findMany({
      where: {
        rangerId,
        riskBand: 'HIGH',
        expiresAt: { gt: now },
        occurrence: {
          status: 'SCHEDULED',
          dueAt: { gte: now },
        },
      },
      include: {
        occurrence: {
          include: {
            capsule: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { predictedAt: 'desc' },
      take: 10,
    });
  }
}
