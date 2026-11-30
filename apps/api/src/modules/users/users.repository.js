import { prisma } from '../../config/prisma.js';

export class UsersRepository {
  async findUserWithProfile(userId) {
    return prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        rangerProfile: true,
        doctorProfile: true,
      },
    });
  }

  async updateRangerProfile(userId, data) {
    return prisma.rangerProfile.update({
      where: { userId },
      data,
    });
  }

  async updateDoctorProfile(userId, data) {
    return prisma.doctorProfile.update({
      where: { userId },
      data,
    });
  }
}
