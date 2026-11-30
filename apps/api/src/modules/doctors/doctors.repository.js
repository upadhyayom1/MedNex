import { prisma } from '../../config/prisma.js';

export class DoctorsRepository {
  async searchVerified({ specialization, city, q, limit, cursor }) {
    const where = {
      verificationStatus: 'VERIFIED',
      user: { status: 'ACTIVE' },
      ...(specialization
        ? { specialization: { contains: specialization, mode: 'insensitive' } }
        : {}),
      ...(city ? { clinicCity: { contains: city, mode: 'insensitive' } } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { specialization: { contains: q, mode: 'insensitive' } },
              { clinicName: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    if (cursor) {
      where.AND = [
        {
          OR: [
            { name: { gt: cursor.name } },
            { name: cursor.name, userId: { gt: cursor.id } },
          ],
        },
      ];
    }

    return prisma.doctorProfile.findMany({
      where,
      orderBy: [{ name: 'asc' }, { userId: 'asc' }],
      take: limit + 1,
    });
  }

  async findVerifiedByUserId(doctorUserId) {
    return prisma.doctorProfile.findFirst({
      where: {
        userId: doctorUserId,
        verificationStatus: 'VERIFIED',
        user: { status: 'ACTIVE' },
      },
    });
  }

  async findByUserId(doctorUserId) {
    return prisma.doctorProfile.findUnique({
      where: { userId: doctorUserId },
    });
  }
}
