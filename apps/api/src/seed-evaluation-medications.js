import {
  addDaysToLocalDate,
  getLocalDateString,
  localDateTimeToUtc,
} from './modules/doses/schedule-time.js';

const timezone = 'Asia/Kolkata';
const scopes = ['SUMMARY', 'MEDICATIONS'];
const medications = [
  { name: 'Sample Morning Capsule', strength: '1', unit: 'capsule', time: '08:00', doctor: 'meera', doctorName: 'Dr. Meera Shah (Sample)' },
  { name: 'Sample Afternoon Capsule', strength: '1', unit: 'capsule', time: '14:00', doctor: 'arjun', doctorName: 'Dr. Arjun Rao (Sample)' },
  { name: 'Sample Evening Capsule', strength: '1', unit: 'capsule', time: '21:00', doctor: 'meera', doctorName: 'Dr. Meera Shah (Sample)' },
];

export async function seedEvaluationMedications(prisma, accounts, now = new Date()) {
  const byKey = new Map(accounts.map((account) => [account.email.split('@')[0], account]));
  const today = getLocalDateString(now, timezone);
  const startDate = addDaysToLocalDate(today, -6);
  const effectiveFrom = localDateTimeToUtc(startDate, '00:00', timezone).utcDate;
  const counts = [];

  await prisma.$transaction(async (tx) => {
    for (const key of ['ranger', 'ananya', 'kabir']) {
      const ranger = byKey.get(key);
      for (const medication of medications) {
        const doctor = byKey.get(medication.doctor);
        let capsule = await tx.capsule.findFirst({
          where: { rangerId: ranger.id, name: medication.name, deletedAt: null },
          include: { schedules: { where: { isActive: true }, take: 1 } },
        });
        if (!capsule) {
          capsule = await tx.capsule.create({
            data: {
              rangerId: ranger.id,
              name: medication.name,
              strength: medication.strength,
              unit: medication.unit,
              dosageInstructions: `Take one sample capsule at ${medication.time}. Demo data only.`,
              route: 'ORAL',
              notes: 'Fictional medication for the evaluation demo.',
              startDate,
              prescribingDoctorId: doctor.id,
              prescribingDoctorName: medication.doctorName,
              schedules: { create: {
                version: 1,
                timezone,
                localTimes: [medication.time],
                recurrenceType: 'DAILY',
                effectiveFrom,
              } },
            },
            include: { schedules: true },
          });
        }

        const schedule = capsule.schedules[0];
        if (capsule.status !== 'ACTIVE' || !schedule || schedule.localTimes.length !== 1 || schedule.localTimes[0] !== medication.time) continue;
        for (let offset = -6; offset <= 14; offset += 1) {
          const localDate = addDaysToLocalDate(today, offset);
          if (localDate < capsule.startDate || (capsule.endDate && localDate > capsule.endDate)) continue;
          const dueAt = localDateTimeToUtc(localDate, medication.time, timezone).utcDate;
          const existing = await tx.doseOccurrence.findUnique({
            where: { scheduleId_dueAt: { scheduleId: schedule.id, dueAt } },
            select: { id: true },
          });
          if (existing) continue;

          const isTaken = offset < 0 || (offset === 0 && medication.time === '08:00');
          const takenAt = isTaken ? (offset === 0 ? now : new Date(dueAt.getTime() + 5 * 60_000)) : null;
          await tx.doseOccurrence.create({
            data: {
              capsuleId: capsule.id,
              scheduleId: schedule.id,
              rangerId: ranger.id,
              scheduleVersion: schedule.version,
              dueAt,
              localDate,
              status: isTaken ? 'TAKEN' : 'SCHEDULED',
              takenAt,
              finalizedAt: takenAt,
              ...(isTaken ? { events: { create: {
                actorUserId: ranger.id,
                action: 'TAKEN',
                recordedAt: takenAt,
                reason: 'Sample evaluation data',
              } } } : {}),
            },
          });
        }
      }

      counts.push({ email: ranger.email, capsules: medications.length, takenToday: 1 });
      for (const doctorKey of ['meera', 'arjun']) {
        const doctor = byKey.get(doctorKey);
        for (const scope of scopes) {
          const existing = await tx.careGrant.findFirst({
            where: { rangerId: ranger.id, doctorId: doctor.id, scope },
          });
          if (!existing) {
            await tx.careGrant.create({ data: { rangerId: ranger.id, doctorId: doctor.id, scope } });
          }
        }
      }
    }
  }, { timeout: 30_000 });

  return { localDate: today, rangers: counts };
}
