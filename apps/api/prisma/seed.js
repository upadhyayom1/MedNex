import dotenv from 'dotenv';
import { prisma } from '../src/config/prisma.js';
import { closeRedis } from '../src/config/redis.js';
import { hashPassword } from '../src/common/crypto.js';
import { closeQueues } from '../src/jobs/queues.js';
import { CapsuleService } from '../src/modules/capsules/capsules.service.js';

dotenv.config();

async function seed() {
  const adminEmail = 'admin@mednex.demo';
  const doctorEmail = 'dr.zordon@mednex.demo';
  const rangerEmail = 'tommy@mednex.demo';

  const [adminPass, doctorPass, rangerPass] = await Promise.all([
    hashPassword('AdminDemoPass!123'),
    hashPassword('DoctorDemoPass!123'),
    hashPassword('RangerDemoPass!123'),
  ]);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      passwordHash: adminPass,
      role: 'HEALTH_ADMIN',
      status: 'ACTIVE',
    },
  });

  const doctor = await prisma.user.upsert({
    where: { email: doctorEmail },
    update: {},
    create: {
      email: doctorEmail,
      passwordHash: doctorPass,
      role: 'DOCTOR',
      status: 'ACTIVE',
      doctorProfile: {
        create: {
          name: 'Dr. Zordon',
          specialization: 'Internal Medicine',
          licenseId: 'DEMO-LIC-001',
          clinicName: 'Command Center Health Clinic',
          clinicCity: 'Angel Grove',
          verificationStatus: 'VERIFIED',
          verifiedAt: new Date(),
          verifiedByUserId: admin.id,
          appointmentSettings: {
            slotDurationMinutes: 30,
            bufferMinutes: 0,
            autoConfirm: false,
          },
        },
      },
    },
  });

  const existingAvailCount = await prisma.doctorAvailability.count({
    where: { doctorId: doctor.id },
  });
  if (existingAvailCount === 0) {
    await prisma.doctorAvailability.createMany({
      data: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
        doctorId: doctor.id,
        timezone: 'Asia/Kolkata',
        dayOfWeek,
        startTime: '09:00',
        endTime: '17:00',
        slotDurationMinutes: 30,
        isActive: true,
      })),
    });
  }

  const ranger = await prisma.user.upsert({
    where: { email: rangerEmail },
    update: {},
    create: {
      email: rangerEmail,
      passwordHash: rangerPass,
      role: 'RANGER',
      status: 'ACTIVE',
      rangerProfile: {
        create: {
          displayName: 'Tommy Oliver (Demo)',
          timezone: 'Asia/Kolkata',
          birthYear: 1995,
          notificationPreferences: {
            leadMinutes: 15,
            channels: ['IN_APP', 'WEB_PUSH'],
            revealMedicationNameInPush: false,
          },
          consentFlags: {
            assistantContextEnabled: true,
            predictionEnabled: true,
          },
        },
      },
    },
  });

  const existingCapsules = await prisma.capsule.count({ where: { rangerId: ranger.id } });
  if (existingCapsules === 0) {
    const capsuleService = new CapsuleService();
    const todayStr = new Date().toISOString().slice(0, 10);
    await capsuleService.create(
      ranger.id,
      {
        name: 'Power Vitamin D3 (Demo)',
        strength: '1000',
        unit: 'IU',
        dosageInstructions: 'Take 1 capsule every morning after breakfast',
        route: 'ORAL',
        startDate: todayStr,
        prescribingDoctorId: doctor.id,
        schedule: {
          timezone: 'Asia/Kolkata',
          localTimes: ['08:30'],
          recurrenceType: 'DAILY',
          quantityPerDose: 1,
        },
      },
      'seed-capsule-1',
    );
  }

  for (const scope of ['SUMMARY', 'MEDICATIONS']) {
    const existingGrant = await prisma.careGrant.findFirst({
      where: { rangerId: ranger.id, doctorId: doctor.id, scope, revokedAt: null },
    });
    if (!existingGrant) {
      await prisma.careGrant.create({
        data: { rangerId: ranger.id, doctorId: doctor.id, scope },
      });
    }
  }

  console.log(
    JSON.stringify({
      seeded: true,
      accounts: {
        admin: adminEmail,
        doctor: doctorEmail,
        ranger: rangerEmail,
      },
    }),
  );
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.allSettled([closeQueues(), prisma.$disconnect(), closeRedis()]);
  });
