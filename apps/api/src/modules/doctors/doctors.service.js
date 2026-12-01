import { prisma } from '../../config/prisma.js';
import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import {
  computeAdherenceMetrics,
  computeMissedStreak,
  computeWellnessScore,
} from '../dashboard/metrics.js';
import { localDateTimeToUtc } from '../doses/schedule-time.js';
import { DoctorsRepository } from './doctors.repository.js';

function mapPublicDoctor(doc) {
  return {
    id: doc.userId,
    name: doc.name,
    specialization: doc.specialization,
    clinicName: doc.clinicName,
    clinicCity: doc.clinicCity,
    clinicAddress: doc.clinicAddress,
    appointmentSettings: doc.appointmentSettings ?? {},
  };
}

export class DoctorService {
  constructor(repo = new DoctorsRepository()) {
    this.repo = repo;
  }

  async search(query) {
    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const rows = await this.repo.searchVerified({
      specialization: query.specialization,
      city: query.city,
      q: query.q,
      limit: query.limit,
      cursor: decodedCursor,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      name: row.name,
      id: row.userId,
    }));

    return {
      items: items.map(mapPublicDoctor),
      nextCursor,
    };
  }

  async getPublicProfile(doctorId) {
    const doc = await this.repo.findVerifiedByUserId(doctorId);
    if (!doc) {
      throw AppError.notFound('Doctor not found');
    }
    return mapPublicDoctor(doc);
  }

  async submitOnboarding(doctorId, input, requestId) {
    const existing = await this.repo.findByUserId(doctorId);
    if (!existing) {
      throw AppError.notFound('Doctor profile not found');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const profile = await tx.doctorProfile.update({
        where: { userId: doctorId },
        data: {
          name: input.name,
          specialization: input.specialization,
          licenseId: input.licenseId,
          clinicName: input.clinicName,
          clinicCity: input.clinicCity ?? null,
          clinicAddress: input.clinicAddress ?? null,
          appointmentSettings: {
            ...(existing.appointmentSettings ?? {}),
            ...(input.appointmentSettings ?? {}),
          },
          // Doctors can never self-verify; onboarding transitions to PENDING for Admin review.
          verificationStatus: 'PENDING',
          verifiedAt: null,
          verifiedByUserId: null,
        },
      });

      await recordAuditLog(
        {
          actorUserId: doctorId,
          actorRole: 'DOCTOR',
          objectType: 'DoctorProfile',
          objectId: doctorId,
          action: 'DOCTOR_ONBOARDING_SUBMITTED',
          requestId,
        },
        tx,
      );

      return profile;
    });

    return {
      id: updated.userId,
      name: updated.name,
      specialization: updated.specialization,
      licenseId: updated.licenseId,
      clinicName: updated.clinicName,
      clinicCity: updated.clinicCity,
      clinicAddress: updated.clinicAddress,
      verificationStatus: updated.verificationStatus,
      appointmentSettings: updated.appointmentSettings,
    };
  }

  async updateProfile(doctorId, input, requestId) {
    const existing = await this.repo.findByUserId(doctorId);
    if (!existing) {
      throw AppError.notFound('Doctor profile not found');
    }

    const verificationSensitiveChanged =
      (input.specialization !== undefined && input.specialization !== existing.specialization) ||
      (input.licenseId !== undefined && input.licenseId !== existing.licenseId);

    const updated = await prisma.$transaction(async (tx) => {
      const profile = await tx.doctorProfile.update({
        where: { userId: doctorId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.specialization !== undefined ? { specialization: input.specialization } : {}),
          ...(input.licenseId !== undefined ? { licenseId: input.licenseId } : {}),
          ...(input.clinicName !== undefined ? { clinicName: input.clinicName } : {}),
          ...(input.clinicCity !== undefined ? { clinicCity: input.clinicCity } : {}),
          ...(input.clinicAddress !== undefined ? { clinicAddress: input.clinicAddress } : {}),
          ...(input.appointmentSettings !== undefined
            ? {
                appointmentSettings: {
                  ...(existing.appointmentSettings ?? {}),
                  ...input.appointmentSettings,
                },
              }
            : {}),
          ...(verificationSensitiveChanged
            ? { verificationStatus: 'PENDING', verifiedAt: null, verifiedByUserId: null }
            : {}),
        },
      });

      await recordAuditLog(
        {
          actorUserId: doctorId,
          actorRole: 'DOCTOR',
          objectType: 'DoctorProfile',
          objectId: doctorId,
          action: verificationSensitiveChanged
            ? 'DOCTOR_PROFILE_UPDATED_REVERIFICATION_REQUIRED'
            : 'DOCTOR_PROFILE_UPDATED',
          requestId,
        },
        tx,
      );

      return profile;
    });

    return {
      id: updated.userId,
      name: updated.name,
      specialization: updated.specialization,
      licenseId: updated.licenseId,
      clinicName: updated.clinicName,
      clinicCity: updated.clinicCity,
      clinicAddress: updated.clinicAddress,
      verificationStatus: updated.verificationStatus,
      appointmentSettings: updated.appointmentSettings,
    };
  }

  async setAvailability(doctorId, input, requestId) {
    const saved = await prisma.$transaction(async (tx) => {
      await tx.doctorAvailability.deleteMany({ where: { doctorId } });

      const created = [];
      for (const slot of input.slots) {
        const row = await tx.doctorAvailability.create({
          data: {
            doctorId,
            timezone: input.timezone,
            dayOfWeek: slot.dayOfWeek,
            startTime: slot.startTime,
            endTime: slot.endTime,
            slotDurationMinutes: input.slotDurationMinutes,
            isActive: true,
          },
        });
        created.push(row);
      }

      await recordAuditLog(
        {
          actorUserId: doctorId,
          actorRole: 'DOCTOR',
          objectType: 'DoctorAvailability',
          objectId: doctorId,
          action: 'DOCTOR_AVAILABILITY_SET',
          metadata: { timezone: input.timezone, slotCount: created.length },
          requestId,
        },
        tx,
      );

      return created;
    });

    return {
      timezone: input.timezone,
      slotDurationMinutes: input.slotDurationMinutes,
      slots: saved.map((s) => ({
        id: s.id,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        slotDurationMinutes: s.slotDurationMinutes,
      })),
    };
  }

  async addException(doctorId, input, requestId) {
    const availability = await prisma.doctorAvailability.findFirst({
      where: { doctorId, isActive: true },
      select: { timezone: true },
    });
    const timezone = availability?.timezone ?? 'UTC';

    if (!input.isAvailable) {
      const blockStart = localDateTimeToUtc(
        input.exceptionDate,
        input.startTime ?? '00:00',
        timezone,
      ).utcDate;
      const blockEnd = input.endTime
        ? localDateTimeToUtc(input.exceptionDate, input.endTime, timezone).utcDate
        : new Date(blockStart.getTime() + 86_400_000);

      const conflict = await prisma.appointment.findFirst({
        where: {
          doctorId,
          status: { in: ['REQUESTED', 'CONFIRMED'] },
          startAt: { lt: blockEnd },
          endAt: { gt: blockStart },
        },
        select: { id: true, startAt: true },
      });

      if (conflict) {
        throw AppError.conflict(
          'Cannot block availability when an active appointment overlaps the requested window',
        );
      }
    }

    const created = await prisma.doctorAvailabilityException.create({
      data: {
        doctorId,
        exceptionDate: input.exceptionDate,
        startTime: input.startTime ?? null,
        endTime: input.endTime ?? null,
        isAvailable: input.isAvailable,
        reason: input.reason ?? null,
      },
    });

    await recordAuditLog({
      actorUserId: doctorId,
      actorRole: 'DOCTOR',
      objectType: 'DoctorAvailabilityException',
      objectId: created.id,
      action: 'DOCTOR_AVAILABILITY_EXCEPTION_ADDED',
      metadata: {
        exceptionDate: created.exceptionDate,
        isAvailable: created.isAvailable,
      },
      requestId,
    });

    return {
      id: created.id,
      exceptionDate: created.exceptionDate,
      startTime: created.startTime,
      endTime: created.endTime,
      isAvailable: created.isAvailable,
      reason: created.reason,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async removeException(doctorId, exceptionId, requestId) {
    const existing = await prisma.doctorAvailabilityException.findUnique({
      where: { id: exceptionId },
    });
    if (!existing || existing.doctorId !== doctorId) {
      throw AppError.notFound('Availability exception not found');
    }

    await prisma.doctorAvailabilityException.delete({ where: { id: exceptionId } });

    await recordAuditLog({
      actorUserId: doctorId,
      actorRole: 'DOCTOR',
      objectType: 'DoctorAvailabilityException',
      objectId: exceptionId,
      action: 'DOCTOR_AVAILABILITY_EXCEPTION_REMOVED',
      requestId,
    });

    return { id: exceptionId, removed: true };
  }

  async getOwnAvailability(doctorId) {
    const [profile, slots] = await Promise.all([
      prisma.doctorProfile.findUnique({ where: { userId: doctorId }, select: { appointmentSettings: true } }),
      prisma.doctorAvailability.findMany({
        where: { doctorId, isActive: true },
        select: { dayOfWeek: true, startTime: true, endTime: true, timezone: true, slotDurationMinutes: true },
        orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
      }),
    ]);
    return {
      timezone: slots[0]?.timezone ?? null,
      slotDurationMinutes: slots[0]?.slotDurationMinutes ?? profile?.appointmentSettings?.slotDurationMinutes ?? 30,
      slots,
    };
  }

  async listSharedRangers(doctorId, query) {
    const cursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const rows = await prisma.user.findMany({
      where: {
        role: 'RANGER',
        status: 'ACTIVE',
        ...(cursor ? { id: { gt: cursor.id } } : {}),
        rangerCareGrants: {
          some: { doctorId, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        },
      },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: query.limit + 1,
    });
    return paginateRows(rows, query.limit, ({ id }) => ({ id }));
  }

  async getSharedSummary(doctorId, rangerId) {
    const now = new Date();
    const grants = await prisma.careGrant.findMany({
      where: {
        rangerId,
        doctorId,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
      select: { scope: true },
    });

    if (grants.length === 0) {
      throw AppError.forbidden('Active CareGrant is required to view Ranger summary');
    }

    const scopes = new Set(grants.map((g) => g.scope));
    const rangerProfile = await prisma.rangerProfile.findUnique({
      where: { userId: rangerId },
      select: { displayName: true, timezone: true },
    });
    if (!rangerProfile) {
      throw AppError.notFound('Ranger not found');
    }

    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);

    let summary = null;
    if (scopes.has('SUMMARY')) {
      const occurrences30d = await prisma.doseOccurrence.findMany({
        where: { rangerId, dueAt: { gte: thirtyDaysAgo, lte: now } },
        select: { dueAt: true, localDate: true, status: true },
        orderBy: { dueAt: 'asc' },
      });
      const occurrences7d = occurrences30d.filter((o) => o.dueAt >= sevenDaysAgo);
      const adherence7d = computeAdherenceMetrics(occurrences7d, now);
      const adherence30d = computeAdherenceMetrics(occurrences30d, now);
      const activeDays = new Set(
        occurrences7d.filter((o) => o.status === 'TAKEN').map((o) => o.localDate),
      );
      summary = {
        adherence7d,
        adherence30d,
        missedStreak: computeMissedStreak(occurrences30d, now),
        wellnessScore: computeWellnessScore({
          adherence7d,
          adherence30d,
          recentSymptoms: [],
          activeDaysLast7: activeDays.size,
        }),
      };
    }

    let medications = null;
    if (scopes.has('MEDICATIONS')) {
      const capsules = await prisma.capsule.findMany({
        where: { rangerId, deletedAt: null },
        select: {
          id: true,
          name: true,
          strength: true,
          unit: true,
          dosageInstructions: true,
          route: true,
          status: true,
        },
      });
      medications = { capsules };
    }

    let symptoms = null;
    if (scopes.has('SYMPTOMS')) {
      const entries = await prisma.symptomEntry.findMany({
        where: { rangerId, deletedAt: null },
        orderBy: { startedAt: 'desc' },
        take: 20,
        select: {
          id: true,
          symptomName: true,
          symptomCode: true,
          severity: true,
          startedAt: true,
          endedAt: true,
        },
      });
      symptoms = {
        recentEntries: entries.map((e) => ({
          ...e,
          startedAt: e.startedAt.toISOString(),
          endedAt: e.endedAt ? e.endedAt.toISOString() : null,
        })),
      };
    }

    let appointments = null;
    if (scopes.has('APPOINTMENTS')) {
      const appts = await prisma.appointment.findMany({
        where: { rangerId, doctorId },
        orderBy: { startAt: 'desc' },
        take: 20,
        select: {
          id: true,
          startAt: true,
          endAt: true,
          status: true,
          reason: true,
        },
      });
      appointments = appts.map((a) => ({
        ...a,
        startAt: a.startAt.toISOString(),
        endAt: a.endAt.toISOString(),
      }));
    }

    return {
      ranger: {
        id: rangerId,
        displayName: rangerProfile.displayName,
        timezone: rangerProfile.timezone,
      },
      grantedScopes: [...scopes],
      sections: {
        summary: { granted: scopes.has('SUMMARY'), data: summary },
        medications: { granted: scopes.has('MEDICATIONS'), data: medications },
        symptoms: { granted: scopes.has('SYMPTOMS'), data: symptoms },
        appointments: { granted: scopes.has('APPOINTMENTS'), data: appointments },
      },
    };
  }
}
