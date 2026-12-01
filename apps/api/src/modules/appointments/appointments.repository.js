import { prisma } from '../../config/prisma.js';

export class AppointmentsRepository {
  async findVerifiedDoctor(doctorId) {
    return prisma.user.findUnique({
      where: { id: doctorId },
      select: {
        id: true,
        role: true,
        status: true,
        doctorProfile: true,
        doctorAvailabilities: { where: { isActive: true } },
      },
    });
  }

  async findAvailabilityInputs(doctorId, fromDate, toDate, rangeStartUtc, rangeEndUtc) {
    const [availabilities, exceptions, booked] = await Promise.all([
      prisma.doctorAvailability.findMany({
        where: { doctorId, isActive: true },
      }),
      prisma.doctorAvailabilityException.findMany({
        where: {
          doctorId,
          exceptionDate: { gte: fromDate, lte: toDate },
        },
      }),
      prisma.appointment.findMany({
        where: {
          doctorId,
          status: { in: ['REQUESTED', 'CONFIRMED'] },
          startAt: { lt: rangeEndUtc },
          endAt: { gt: rangeStartUtc },
        },
        select: { id: true, startAt: true, endAt: true },
      }),
    ]);

    return { availabilities, exceptions, booked };
  }

  async findByIdForParticipant(id, userId) {
    return prisma.appointment.findFirst({
      where: {
        id,
        OR: [{ rangerId: userId }, { doctorId: userId }],
      },
      include: {
        doctor: {
          select: { doctorProfile: { select: { name: true, specialization: true, clinicName: true } } },
        },
        ranger: {
          select: { rangerProfile: { select: { displayName: true } } },
        },
        notes: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  async listForUser({ userId, role, status, from, to, limit, cursor }) {
    const where = {
      ...(role === 'DOCTOR' ? { doctorId: userId } : { rangerId: userId }),
      ...(status ? { status } : {}),
      ...(from || to
        ? {
            startAt: {
              ...(from ? { gte: from } : {}),
              ...(to ? { lte: to } : {}),
            },
          }
        : {}),
    };

    if (cursor) {
      const cursorDate = new Date(cursor.startAt);
      where.OR = [
        { startAt: { gt: cursorDate } },
        { startAt: cursorDate, id: { gt: cursor.id } },
      ];
    }

    return prisma.appointment.findMany({
      where,
      include: {
        doctor: {
          select: { doctorProfile: { select: { name: true, specialization: true, clinicName: true } } },
        },
        ranger: {
          select: { rangerProfile: { select: { displayName: true } } },
        },
        notes: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: [{ startAt: 'asc' }, { id: 'asc' }],
      take: limit + 1,
    });
  }
}
