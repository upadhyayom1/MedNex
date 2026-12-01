import { prisma } from '../../config/prisma.js';
import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import { IntelligenceClient } from '../../integrations/intelligence/intelligence.client.js';
import { DoseScheduleService } from '../doses/dose-schedule.service.js';
import { CapsulesRepository } from './capsules.repository.js';

function mapSchedule(schedule) {
  if (!schedule) return null;
  return {
    id: schedule.id,
    version: schedule.version,
    timezone: schedule.timezone,
    localTimes: schedule.localTimes,
    recurrenceType: schedule.recurrenceType,
    daysOfWeek: schedule.daysOfWeek,
    intervalDays: schedule.intervalDays,
    quantityPerDose: schedule.quantityPerDose,
    effectiveFrom: schedule.effectiveFrom.toISOString(),
    effectiveTo: schedule.effectiveTo ? schedule.effectiveTo.toISOString() : null,
    isActive: schedule.isActive,
  };
}

function mapOccurrence(occ) {
  return {
    id: occ.id,
    capsuleId: occ.capsuleId,
    scheduleId: occ.scheduleId,
    scheduleVersion: occ.scheduleVersion,
    dueAt: occ.dueAt.toISOString(),
    localDate: occ.localDate,
    status: occ.status,
    takenAt: occ.takenAt ? occ.takenAt.toISOString() : null,
    finalizedAt: occ.finalizedAt ? occ.finalizedAt.toISOString() : null,
  };
}

function mapCapsule(capsule) {
  return {
    id: capsule.id,
    rangerId: capsule.rangerId,
    name: capsule.name,
    strength: capsule.strength,
    unit: capsule.unit,
    dosageInstructions: capsule.dosageInstructions,
    route: capsule.route,
    notes: capsule.notes,
    startDate: capsule.startDate,
    endDate: capsule.endDate,
    status: capsule.status,
    prescribingDoctorId: capsule.prescribingDoctorId,
    prescribingDoctorName: capsule.prescribingDoctorName,
    reminderEnabled: capsule.reminderEnabled,
    createdAt: capsule.createdAt.toISOString(),
    updatedAt: capsule.updatedAt.toISOString(),
    activeSchedule: mapSchedule(capsule.schedules?.[0] ?? null),
  };
}

export class CapsuleService {
  constructor(
    repo = new CapsulesRepository(),
    scheduleService = new DoseScheduleService(),
    intelligenceClient = new IntelligenceClient(),
  ) {
    this.repo = repo;
    this.scheduleService = scheduleService;
    this.intelligenceClient = intelligenceClient;
  }

  async create(rangerId, input, requestId) {
    this.scheduleService.validateRule(input.schedule);

    if (input.prescribingDoctorId) {
      const doctor = await prisma.user.findUnique({
        where: { id: input.prescribingDoctorId },
        select: { role: true, doctorProfile: { select: { verificationStatus: true } } },
      });
      if (!doctor || doctor.role !== 'DOCTOR' || doctor.doctorProfile?.verificationStatus !== 'VERIFIED') {
        throw AppError.unprocessable('prescribingDoctorId must reference a verified doctor');
      }
    }

    const profile = await this.repo.getRangerPreferences(rangerId);
    const timezone = input.schedule.timezone ?? profile?.timezone ?? 'UTC';
    const leadMinutes = profile?.notificationPreferences?.leadMinutes ?? 15;
    const effectiveFrom = input.schedule.effectiveFrom
      ? new Date(input.schedule.effectiveFrom)
      : new Date();

    const created = await prisma.$transaction(async (tx) => {
      const capsule = await tx.capsule.create({
        data: {
          rangerId,
          name: input.name,
          strength: input.strength,
          unit: input.unit,
          dosageInstructions: input.dosageInstructions,
          route: input.route,
          notes: input.notes ?? null,
          startDate: input.startDate,
          endDate: input.endDate ?? null,
          status: 'ACTIVE',
          prescribingDoctorId: input.prescribingDoctorId ?? null,
          prescribingDoctorName: input.prescribingDoctorName ?? null,
          reminderEnabled: input.reminderEnabled,
        },
      });

      const schedule = await tx.doseSchedule.create({
        data: {
          capsuleId: capsule.id,
          version: 1,
          timezone,
          localTimes: [...new Set(input.schedule.localTimes)].sort(),
          recurrenceType: input.schedule.recurrenceType,
          daysOfWeek:
            input.schedule.recurrenceType === 'WEEKLY'
              ? [...new Set(input.schedule.daysOfWeek)].sort()
              : [],
          intervalDays:
            input.schedule.recurrenceType === 'INTERVAL_DAYS'
              ? input.schedule.intervalDays
              : null,
          quantityPerDose: input.schedule.quantityPerDose ?? 1,
          effectiveFrom,
          effectiveTo: input.schedule.effectiveTo ? new Date(input.schedule.effectiveTo) : null,
          isActive: true,
        },
      });

      const materialized = await this.scheduleService.materializeWindow({
        capsule,
        schedule,
        fromUtc: effectiveFrom,
        leadMinutes,
        tx,
      });

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'Capsule',
          objectId: capsule.id,
          action: 'CAPSULE_CREATED',
          metadata: {
            scheduleVersion: schedule.version,
            materializedCount: materialized.length,
          },
          requestId,
        },
        tx,
      );

      return {
        capsule: { ...capsule, schedules: [schedule] },
        nextDoses: materialized.slice(0, 10),
      };
    });

    return {
      ...mapCapsule(created.capsule),
      nextDoses: created.nextDoses.map(mapOccurrence),
    };
  }

  async list(rangerId, query) {
    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const rows = await this.repo.list({
      rangerId,
      status: query.status,
      q: query.q,
      limit: query.limit,
      cursor: decodedCursor,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      createdAt: row.createdAt.toISOString(),
      id: row.id,
    }));

    return {
      items: items.map(mapCapsule),
      nextCursor,
    };
  }

  async get(rangerId, capsuleId) {
    const capsule = await this.repo.findByIdForOwner(capsuleId, rangerId);
    if (!capsule) {
      throw AppError.notFound('Capsule not found');
    }

    const nextDoses = await this.repo.listUpcomingOccurrences(capsule.id);
    return {
      ...mapCapsule(capsule),
      nextDoses: nextDoses.map(mapOccurrence),
    };
  }

  async update(rangerId, capsuleId, input, requestId) {
    const existing = await this.repo.findByIdForOwner(capsuleId, rangerId);
    if (!existing) {
      throw AppError.notFound('Capsule not found');
    }

    if (input.endDate && input.endDate < existing.startDate) {
      throw AppError.unprocessable('endDate must be on or after startDate');
    }

    if (input.prescribingDoctorId) {
      const doctor = await prisma.user.findUnique({
        where: { id: input.prescribingDoctorId },
        select: { role: true, doctorProfile: { select: { verificationStatus: true } } },
      });
      if (!doctor || doctor.role !== 'DOCTOR' || doctor.doctorProfile?.verificationStatus !== 'VERIFIED') {
        throw AppError.unprocessable('prescribingDoctorId must reference a verified doctor');
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await this.repo.updateMetadata(
        capsuleId,
        {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.strength !== undefined ? { strength: input.strength } : {}),
          ...(input.unit !== undefined ? { unit: input.unit } : {}),
          ...(input.dosageInstructions !== undefined
            ? { dosageInstructions: input.dosageInstructions }
            : {}),
          ...(input.route !== undefined ? { route: input.route } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
          ...(input.prescribingDoctorId !== undefined
            ? { prescribingDoctorId: input.prescribingDoctorId }
            : {}),
          // Invalidate explanation cache when metadata changes.
          explanationCache: null,
          explanationVersion: null,
        },
        tx,
      );

      if (input.endDate) {
        const beyondEnd = await tx.doseOccurrence.findMany({
          where: {
            capsuleId,
            status: 'SCHEDULED',
            localDate: { gt: input.endDate },
          },
          select: { id: true },
        });
        if (beyondEnd.length > 0) {
          const beyondIds = beyondEnd.map((o) => o.id);
          await tx.reminder.updateMany({
            where: { occurrenceId: { in: beyondIds }, state: { in: ['PENDING', 'SNOOZED'] } },
            data: { state: 'CANCELLED' },
          });
          await tx.doseOccurrence.deleteMany({
            where: { id: { in: beyondIds }, status: 'SCHEDULED' },
          });
        }
      }

      if (input.endDate !== undefined && saved.status === 'ACTIVE' && saved.schedules[0]) {
        await this.scheduleService.materializeWindow({
          capsule: saved,
          schedule: saved.schedules[0],
          fromUtc: new Date(),
          tx,
        });
      }

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'Capsule',
          objectId: capsuleId,
          action: 'CAPSULE_UPDATED',
          requestId,
        },
        tx,
      );

      return saved;
    });

    return mapCapsule(updated);
  }

  async pause(rangerId, capsuleId, input, requestId) {
    const existing = await this.repo.findByIdForOwner(capsuleId, rangerId);
    if (!existing) {
      throw AppError.notFound('Capsule not found');
    }
    if (existing.status === 'PAUSED') {
      throw AppError.conflict('Capsule is already paused');
    }

    const effectiveFrom = input?.effectiveFrom ? new Date(input.effectiveFrom) : new Date();

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await this.repo.updateMetadata(capsuleId, { status: 'PAUSED' }, tx);
      const cancelled = await this.scheduleService.cancelFutureJobs({
        capsuleId,
        fromUtc: effectiveFrom,
        tx,
      });

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'Capsule',
          objectId: capsuleId,
          action: 'CAPSULE_PAUSED',
          metadata: {
            effectiveFrom: effectiveFrom.toISOString(),
            cancelledOccurrences: cancelled.cancelledOccurrences,
          },
          requestId,
        },
        tx,
      );

      return saved;
    });

    return mapCapsule(updated);
  }

  async resume(rangerId, capsuleId, requestId) {
    const existing = await this.repo.findByIdForOwner(capsuleId, rangerId);
    if (!existing) {
      throw AppError.notFound('Capsule not found');
    }
    if (existing.status === 'ACTIVE') {
      throw AppError.conflict('Capsule is already active');
    }

    const activeSchedule = existing.schedules[0];
    if (!activeSchedule) {
      throw AppError.unprocessable('No schedule found for capsule');
    }

    const profile = await this.repo.getRangerPreferences(rangerId);
    const leadMinutes = profile?.notificationPreferences?.leadMinutes ?? 15;
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const saved = await this.repo.updateMetadata(capsuleId, { status: 'ACTIVE' }, tx);
      const nextDoses = await this.scheduleService.materializeWindow({
        capsule: saved,
        schedule: activeSchedule,
        fromUtc: now,
        leadMinutes,
        tx,
      });

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'Capsule',
          objectId: capsuleId,
          action: 'CAPSULE_RESUMED',
          metadata: { materializedCount: nextDoses.length },
          requestId,
        },
        tx,
      );

      return { capsule: saved, nextDoses };
    });

    return {
      ...mapCapsule(result.capsule),
      nextDoses: result.nextDoses.slice(0, 10).map(mapOccurrence),
    };
  }

  async archive(rangerId, capsuleId, requestId) {
    const existing = await this.repo.findByIdForOwner(capsuleId, rangerId);
    if (!existing) {
      throw AppError.notFound('Capsule not found');
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await this.repo.updateMetadata(
        capsuleId,
        { status: 'ARCHIVED', deletedAt: now },
        tx,
      );

      const cancelled = await this.scheduleService.cancelFutureJobs({
        capsuleId,
        fromUtc: now,
        tx,
      });

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'Capsule',
          objectId: capsuleId,
          action: 'CAPSULE_ARCHIVED',
          metadata: { cancelledOccurrences: cancelled.cancelledOccurrences },
          requestId,
        },
        tx,
      );
    });

    return {
      id: capsuleId,
      archived: true,
      deletedAt: now.toISOString(),
    };
  }

  async explain(rangerId, capsuleId, requestId) {
    const capsule = await this.repo.findByIdForOwner(capsuleId, rangerId);
    if (!capsule) {
      throw AppError.notFound('Capsule not found');
    }

    const scheduleVersion = capsule.schedules[0]?.version ?? 1;
    const cacheKeyVersion = `${capsule.updatedAt.toISOString()}:v${scheduleVersion}`;

    if (capsule.explanationCache && capsule.explanationVersion === cacheKeyVersion) {
      return {
        capsuleId: capsule.id,
        cached: true,
        ...capsule.explanationCache,
      };
    }

    const aiResult = await this.intelligenceClient.explainCapsule({
      requestId: requestId ?? capsule.id,
      capsule,
    });

    if (aiResult) {
      await prisma.capsule.update({
        where: { id: capsule.id },
        data: {
          explanationCache: aiResult,
          explanationVersion: cacheKeyVersion,
        },
      });
      return {
        capsuleId: capsule.id,
        cached: false,
        ...aiResult,
      };
    }

    return {
      capsuleId: capsule.id,
      cached: false,
      source: 'FALLBACK',
      version: 'fallback-v1',
      plainLanguageExplanation: `${capsule.name} (${capsule.strength} ${capsule.unit}, ${capsule.route}): follow your entered instructions ("${capsule.dosageInstructions}").`,
      routineTips: [
        'Use scheduled reminders to stay consistent with your prescribed timing.',
        'Confirm any missed-dose or dosage questions with your prescribing doctor or pharmacist.',
      ],
      knownFacts: [
        `Entered name: ${capsule.name}`,
        `Entered strength: ${capsule.strength} ${capsule.unit}`,
        `Entered route: ${capsule.route}`,
      ],
      unknownFactsWarning:
        'Verified drug interactions, side effects, and clinical specifics are unavailable right now; consult your doctor or pharmacist rather than assuming missing facts.',
    };
  }
}
