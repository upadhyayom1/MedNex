import {
  addDaysToLocalDate,
  getLocalDateString,
  localDateTimeToUtc,
} from './modules/doses/schedule-time.js';

const timezone = 'Asia/Kolkata';
const scopes = ['SUMMARY', 'MEDICATIONS'];
const legacyNames = ['Sample Morning Capsule', 'Sample Afternoon Capsule', 'Sample Evening Capsule'];
const legacyNote = 'Fictional medication for the evaluation demo.';
const plans = {
  ranger: [
    { name: 'Morning Wellness (Sample)', time: '08:00', doctor: 'meera' },
    { name: 'Midday Routine (Sample)', time: '14:00', doctor: 'arjun' },
    { name: 'Night Routine (Sample)', time: '21:00', doctor: 'meera' },
  ],
  ananya: [
    { name: 'Vitamin D Routine (Sample)', time: '07:30', doctor: 'arjun' },
    { name: 'Iron Routine (Sample)', time: '12:45', doctor: 'meera' },
    { name: 'Evening Supplement (Sample)', time: '19:30', doctor: 'arjun' },
  ],
  kabir: [
    { name: 'Early Capsule (Sample)', time: '06:45', doctor: 'meera' },
    { name: 'Breakfast Capsule (Sample)', time: '07:45', doctor: 'arjun' },
    { name: 'Morning Supplement (Sample)', time: '08:30', doctor: 'meera' },
  ],
};

function plannedStatus(key, slot, offset) {
  if (offset > 0) return 'SCHEDULED';
  if (offset === 0) return slot < { ranger: 1, ananya: 1, kabir: 3 }[key] ? 'TAKEN' : 'SCHEDULED';
  if (key === 'ananya' && slot === 1 && offset === -1) return 'SKIPPED';
  if (key === 'kabir' && slot === 1 && offset === -3) return 'MISSED';
  if (key === 'kabir' && slot === 2 && offset === -1) return 'SKIPPED';
  return 'TAKEN';
}

function doctorKeyName(key) {
  return key === 'meera' ? 'Dr. Meera Shah (Sample)' : 'Dr. Arjun Rao (Sample)';
}

export async function seedEvaluationMedications(prisma, accounts, now = new Date()) {
  const byKey = new Map(accounts.map((account) => [account.email.split('@')[0], account]));
  const today = getLocalDateString(now, timezone);
  const startDate = addDaysToLocalDate(today, -6);
  const effectiveFrom = localDateTimeToUtc(startDate, '00:00', timezone).utcDate;
  const counts = [];

  await prisma.$transaction(async (tx) => {
    for (const [key, medications] of Object.entries(plans)) {
      const ranger = byKey.get(key);
      for (const [slot, medication] of medications.entries()) {
        const doctor = byKey.get(medication.doctor);
        const fixtureNote = `Evaluation fixture: ${key}:${slot}`;
        let capsule = await tx.capsule.findFirst({
          where: { rangerId: ranger.id, notes: fixtureNote, deletedAt: null },
          include: { schedules: { where: { isActive: true }, take: 1 } },
        });
        if (!capsule) {
          capsule = await tx.capsule.findFirst({
            where: { rangerId: ranger.id, name: legacyNames[slot], notes: legacyNote, deletedAt: null },
            include: { schedules: { where: { isActive: true }, take: 1 } },
          });
        }
        if (!capsule) {
          capsule = await tx.capsule.create({
            data: {
              rangerId: ranger.id,
              name: medication.name,
              strength: '1',
              unit: 'capsule',
              dosageInstructions: `Sample dose at ${medication.time}. Demo data only.`,
              route: 'ORAL',
              notes: fixtureNote,
              startDate,
              prescribingDoctorId: doctor.id,
              prescribingDoctorName: doctorKeyName(medication.doctor),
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
        } else if (capsule.notes === legacyNote) {
          const schedule = capsule.schedules[0];
          if (schedule && schedule.localTimes[0] !== medication.time) {
            const nonFixtureEvent = await tx.doseEvent.findFirst({
              where: { occurrence: { capsuleId: capsule.id }, OR: [{ reason: null }, { reason: { not: 'Sample evaluation data' } }] },
            });
            if (nonFixtureEvent) throw new Error(`Cannot change ${capsule.name}: it has a manually recorded dose.`);
            await tx.doseOccurrence.deleteMany({ where: { capsuleId: capsule.id } });
            await tx.doseSchedule.update({ where: { id: schedule.id }, data: { localTimes: [medication.time] } });
            schedule.localTimes = [medication.time];
          }
          await tx.capsule.update({
            where: { id: capsule.id },
            data: {
              name: medication.name,
              notes: fixtureNote,
              dosageInstructions: `Sample dose at ${medication.time}. Demo data only.`,
              prescribingDoctorId: doctor.id,
              prescribingDoctorName: doctorKeyName(medication.doctor),
            },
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

          const status = plannedStatus(key, slot, offset);
          const finalizedAt = status === 'SCHEDULED' ? null : offset === 0 ? now : new Date(dueAt.getTime() + 5 * 60_000);
          await tx.doseOccurrence.create({
            data: {
              capsuleId: capsule.id,
              scheduleId: schedule.id,
              rangerId: ranger.id,
              scheduleVersion: schedule.version,
              dueAt,
              localDate,
              status,
              takenAt: status === 'TAKEN' ? finalizedAt : null,
              finalizedAt,
              ...(status !== 'SCHEDULED' ? { events: { create: {
                actorUserId: ranger.id,
                action: { TAKEN: 'TAKEN', MISSED: 'AUTO_MISSED', SKIPPED: 'SKIPPED' }[status],
                recordedAt: finalizedAt,
                reason: 'Sample evaluation data',
              } } } : {}),
            },
          });
        }
      }

      counts.push({ email: ranger.email, capsules: medications.length });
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
