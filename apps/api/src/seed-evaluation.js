import { text } from 'node:stream/consumers';
import { hashPassword } from './common/crypto.js';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { seedEvaluationMedications } from './seed-evaluation-medications.js';

const clinicians = [
  { key: 'meera', name: 'Dr. Meera Shah (Sample)', specialty: 'Internal Medicine', clinic: 'Riverbend Sample Medical Centre' },
  { key: 'arjun', name: 'Dr. Arjun Rao (Sample)', specialty: 'Family Medicine', clinic: 'Juniper Sample Clinic' },
  { key: 'isha', name: 'Dr. Isha Sen (Sample)', specialty: 'General Medicine', clinic: 'Cedar Sample Hospital', pending: true },
];
const rangers = [
  { key: 'ranger', name: 'Evaluation Ranger' },
  { key: 'ananya', name: 'Ananya Patel (Sample)' },
  { key: 'kabir', name: 'Kabir Nair (Sample)' },
];
const timezone = 'Asia/Kolkata';

try {
  if (!env.ENABLE_EVALUATION_DATA) throw new Error('Enable evaluation data before loading sample accounts.');
  const password = (await text(process.stdin)).trim();
  if (password.length < 12 || password.length > 128) throw new Error('Provide the evaluation password through standard input.');
  const passwordHash = await hashPassword(password);
  const accounts = await prisma.$transaction(async (tx) => {
    async function createAccount(key, role, profile = {}) {
      const email = `${key}@mednex.example`;
      return tx.user.upsert({
        where: { email },
        update: {},
        create: { email, role, passwordHash, ...profile },
      });
    }

    const admin = await createAccount('admin', 'HEALTH_ADMIN');
    const rangerAccounts = [];
    for (const ranger of rangers) {
      rangerAccounts.push(await createAccount(ranger.key, 'RANGER', {
        rangerProfile: { create: { displayName: ranger.name, timezone } },
      }));
    }
    const doctors = [];
    for (const doctor of clinicians) {
      doctors.push(await createAccount(doctor.key, 'DOCTOR', {
        doctorProfile: { create: {
          name: doctor.name,
          specialization: doctor.specialty,
          licenseId: `SAMPLE-${doctor.key.toUpperCase()}`,
          clinicName: doctor.clinic,
          clinicCity: 'Bengaluru',
          verificationStatus: doctor.pending ? 'PENDING' : 'VERIFIED',
          verifiedAt: doctor.pending ? null : new Date(),
          verifiedByUserId: doctor.pending ? null : admin.id,
          appointmentSettings: { slotDurationMinutes: 30, bufferMinutes: 0, autoConfirm: false },
        } },
        doctorAvailabilities: { create: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          dayOfWeek, timezone, startTime: '09:00', endTime: '17:00', slotDurationMinutes: 30,
        })) },
      }));
    }
    return [...rangerAccounts, ...doctors, admin];
  });
  const seeded = await seedEvaluationMedications(prisma, accounts);
  console.log('Evaluation accounts:', accounts.map(({ email }) => email).join(', '));
  console.log(`Sample capsule data for ${seeded.localDate}:`, seeded.rangers);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
