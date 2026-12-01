import { prisma } from '../../config/prisma.js';
import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import { addDaysToLocalDate, diffLocalDays, getLocalDateString, localDateTimeToUtc } from '../doses/schedule-time.js';
import { computeAvailableSlots } from './availability-slots.js';
import { AppointmentsRepository } from './appointments.repository.js';

function mapAppointment(appt) {
  return {
    id: appt.id,
    rangerId: appt.rangerId,
    doctorId: appt.doctorId,
    doctorName: appt.doctor?.doctorProfile?.name ?? null,
    specialization: appt.doctor?.doctorProfile?.specialization ?? null,
    clinicName: appt.doctor?.doctorProfile?.clinicName ?? null,
    rangerDisplayName: appt.ranger?.rangerProfile?.displayName ?? null,
    startAt: appt.startAt.toISOString(),
    endAt: appt.endAt.toISOString(),
    reason: appt.reason,
    mode: appt.mode,
    status: appt.status,
    cancelledByUserId: appt.cancelledByUserId,
    cancellationReason: appt.cancellationReason,
    cancelledAt: appt.cancelledAt ? appt.cancelledAt.toISOString() : null,
    createdAt: appt.createdAt.toISOString(),
    updatedAt: appt.updatedAt.toISOString(),
    ...(appt.notes
      ? {
          notes: appt.notes.map((n) => ({
            id: n.id,
            doctorId: n.doctorId,
            content: n.content,
            recommendation: n.recommendation,
            createdAt: n.createdAt.toISOString(),
          })),
        }
      : {}),
  };
}

export class AppointmentService {
  constructor(repo = new AppointmentsRepository()) {
    this.repo = repo;
  }

  async availableSlots(doctorId, query, now = new Date()) {
    const doctor = await this.repo.findVerifiedDoctor(doctorId);
    if (
      !doctor ||
      doctor.role !== 'DOCTOR' ||
      doctor.status !== 'ACTIVE' ||
      doctor.doctorProfile?.verificationStatus !== 'VERIFIED'
    ) {
      throw AppError.notFound('Doctor not found');
    }

    const doctorTimezone = doctor.doctorAvailabilities[0]?.timezone ?? 'UTC';
    const requestedTimezone = query.timezone ?? doctorTimezone;
    const fromDate = query.from ?? getLocalDateString(now, doctorTimezone);
    const toDate = query.to ?? addDaysToLocalDate(fromDate, 6);

    const span = diffLocalDays(fromDate, toDate);
    if (span < 0 || span > 14) {
      throw AppError.unprocessable('Availability window must be between 0 and 14 days');
    }

    const rangeStartUtc = localDateTimeToUtc(fromDate, '00:00', doctorTimezone).utcDate;
    const rangeEndUtc = localDateTimeToUtc(
      addDaysToLocalDate(toDate, 1),
      '00:00',
      doctorTimezone,
    ).utcDate;

    const { availabilities, exceptions, booked } = await this.repo.findAvailabilityInputs(
      doctorId,
      fromDate,
      toDate,
      rangeStartUtc,
      rangeEndUtc,
    );

    const slotDurationMinutes =
      Number(doctor.doctorProfile.appointmentSettings?.slotDurationMinutes) ||
      availabilities[0]?.slotDurationMinutes ||
      30;

    const slots = computeAvailableSlots({
      fromDate,
      toDate,
      doctorTimezone,
      requestedTimezone,
      recurringSlots: availabilities,
      exceptions,
      bookedAppointments: booked,
      slotDurationMinutes,
      now,
    });

    return {
      doctorId,
      doctorTimezone,
      requestedTimezone,
      fromDate,
      toDate,
      slots,
    };
  }

  async assertSlotMatchesAvailability(doctorId, startAt, endAt, excludeAppointmentId = null) {
    const doctor = await this.repo.findVerifiedDoctor(doctorId);
    if (
      !doctor ||
      doctor.role !== 'DOCTOR' ||
      doctor.status !== 'ACTIVE' ||
      doctor.doctorProfile?.verificationStatus !== 'VERIFIED'
    ) {
      throw AppError.notFound('Verified doctor not found');
    }

    const doctorTimezone = doctor.doctorAvailabilities[0]?.timezone ?? 'UTC';
    const localDate = getLocalDateString(startAt, doctorTimezone);
    const fromDate = addDaysToLocalDate(localDate, -1);
    const toDate = addDaysToLocalDate(localDate, 1);

    const rangeStartUtc = localDateTimeToUtc(fromDate, '00:00', doctorTimezone).utcDate;
    const rangeEndUtc = localDateTimeToUtc(
      addDaysToLocalDate(toDate, 1),
      '00:00',
      doctorTimezone,
    ).utcDate;

    const { availabilities, exceptions, booked } = await this.repo.findAvailabilityInputs(
      doctorId,
      fromDate,
      toDate,
      rangeStartUtc,
      rangeEndUtc,
    );

    const filteredBooked = excludeAppointmentId
      ? booked.filter((b) => b.id !== excludeAppointmentId)
      : booked;

    const slotDurationMinutes =
      Number(doctor.doctorProfile.appointmentSettings?.slotDurationMinutes) ||
      availabilities[0]?.slotDurationMinutes ||
      30;

    const available = computeAvailableSlots({
      fromDate,
      toDate,
      doctorTimezone,
      requestedTimezone: doctorTimezone,
      recurringSlots: availabilities,
      exceptions,
      bookedAppointments: filteredBooked,
      slotDurationMinutes,
      now: new Date(0),
    });

    const startIso = startAt.toISOString();
    const endIso = endAt.toISOString();
    const matchesSchedule = available.some((s) => s.startAt === startIso && s.endAt === endIso);

    if (!matchesSchedule) {
      const overlapsBooking = filteredBooked.some(
        (b) => startAt < b.endAt && endAt > b.startAt,
      );
      if (overlapsBooking) {
        throw AppError.conflict('Selected appointment slot is already booked');
      }
      throw AppError.unprocessable('Requested time does not match an available doctor slot');
    }

    return doctor;
  }

  async book(rangerId, input, requestId) {
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    const now = new Date();

    if (startAt <= now) {
      throw AppError.unprocessable('Appointment startAt must be in the future');
    }

    const doctor = await this.assertSlotMatchesAvailability(input.doctorId, startAt, endAt);
    const autoConfirm = Boolean(doctor.doctorProfile?.appointmentSettings?.autoConfirm);
    const initialStatus = autoConfirm ? 'CONFIRMED' : 'REQUESTED';

    const created = await prisma.$transaction(async (tx) => {
      // Explicit overlap check for both doctor and ranger inside transaction
      const overlapping = await tx.appointment.findFirst({
        where: {
          status: { in: ['REQUESTED', 'CONFIRMED'] },
          startAt: { lt: endAt },
          endAt: { gt: startAt },
          OR: [{ doctorId: input.doctorId }, { rangerId }],
        },
        select: { id: true },
      });

      if (overlapping) {
        throw AppError.conflict('Selected time overlaps an existing active appointment');
      }

      const appt = await tx.appointment.create({
        data: {
          rangerId,
          doctorId: input.doctorId,
          startAt,
          endAt,
          reason: input.reason,
          mode: input.mode,
          status: initialStatus,
        },
        include: {
          doctor: {
            select: { doctorProfile: { select: { name: true, specialization: true, clinicName: true } } },
          },
          ranger: {
            select: { rangerProfile: { select: { displayName: true } } },
          },
        },
      });

      await tx.notification.createMany({
        data: [
          {
            recipientId: input.doctorId,
            category: 'APPOINTMENT_BOOKED',
            title: 'New appointment booking',
            body: `Appointment scheduled for ${startAt.toISOString()}.`,
            payload: { appointmentId: appt.id, startAt: startAt.toISOString() },
            deliveryState: 'DELIVERED',
          },
          {
            recipientId: rangerId,
            category: 'APPOINTMENT_BOOKED',
            title: initialStatus === 'CONFIRMED' ? 'Appointment confirmed' : 'Appointment requested',
            body: `Your appointment request for ${startAt.toISOString()} has been recorded.`,
            payload: { appointmentId: appt.id, startAt: startAt.toISOString() },
            deliveryState: 'DELIVERED',
          },
        ],
      });

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'Appointment',
          objectId: appt.id,
          action: 'APPOINTMENT_BOOKED',
          metadata: { doctorId: input.doctorId, status: initialStatus },
          requestId,
        },
        tx,
      );

      return appt;
    });

    return mapAppointment(created);
  }

  async list(actor, query) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from > to) {
      throw AppError.unprocessable('from must be on or before to');
    }

    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const rows = await this.repo.listForUser({
      userId: actor.userId,
      role: actor.role,
      status: query.status,
      from,
      to,
      limit: query.limit,
      cursor: decodedCursor,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      startAt: row.startAt.toISOString(),
      id: row.id,
    }));

    return {
      items: items.map(mapAppointment),
      nextCursor,
    };
  }

  async get(actor, appointmentId) {
    const appt = await this.repo.findByIdForParticipant(appointmentId, actor.userId);
    if (!appt) {
      throw AppError.notFound('Appointment not found');
    }
    return mapAppointment(appt);
  }

  async reschedule(actor, appointmentId, input, requestId) {
    const existing = await this.repo.findByIdForParticipant(appointmentId, actor.userId);
    if (!existing) {
      throw AppError.notFound('Appointment not found');
    }

    if (!['REQUESTED', 'CONFIRMED'].includes(existing.status)) {
      throw AppError.conflict(`Cannot reschedule an appointment in status ${existing.status}`);
    }

    const newStartAt = new Date(input.startAt);
    const newEndAt = new Date(input.endAt);
    if (newStartAt <= new Date()) {
      throw AppError.unprocessable('Rescheduled startAt must be in the future');
    }

    await this.assertSlotMatchesAvailability(
      existing.doctorId,
      newStartAt,
      newEndAt,
      appointmentId,
    );

    const updated = await prisma.$transaction(async (tx) => {
      const overlapping = await tx.appointment.findFirst({
        where: {
          id: { not: appointmentId },
          status: { in: ['REQUESTED', 'CONFIRMED'] },
          startAt: { lt: newEndAt },
          endAt: { gt: newStartAt },
          OR: [{ doctorId: existing.doctorId }, { rangerId: existing.rangerId }],
        },
        select: { id: true },
      });
      if (overlapping) {
        throw AppError.conflict('New time overlaps an existing active appointment');
      }

      const saved = await tx.appointment.update({
        where: { id: appointmentId },
        data: { startAt: newStartAt, endAt: newEndAt },
        include: {
          doctor: {
            select: { doctorProfile: { select: { name: true, specialization: true, clinicName: true } } },
          },
          ranger: {
            select: { rangerProfile: { select: { displayName: true } } },
          },
        },
      });

      await tx.calendarEventLink.updateMany({
        where: {
          internalType: 'APPOINTMENT',
          internalId: appointmentId,
          syncState: { not: 'DELETED' },
        },
        data: { syncState: 'PENDING' },
      });

      const recipientId =
        actor.userId === existing.rangerId ? existing.doctorId : existing.rangerId;
      await tx.notification.create({
        data: {
          recipientId,
          category: 'APPOINTMENT_RESCHEDULED',
          title: 'Appointment rescheduled',
          body: `Appointment moved to ${newStartAt.toISOString()}.`,
          payload: { appointmentId, startAt: newStartAt.toISOString() },
          deliveryState: 'DELIVERED',
        },
      });

      await recordAuditLog(
        {
          actorUserId: actor.userId,
          actorRole: actor.role,
          objectType: 'Appointment',
          objectId: appointmentId,
          action: 'APPOINTMENT_RESCHEDULED',
          metadata: {
            previousStartAt: existing.startAt.toISOString(),
            newStartAt: newStartAt.toISOString(),
          },
          requestId,
        },
        tx,
      );

      return saved;
    });

    return mapAppointment(updated);
  }

  async confirm(doctorId, appointmentId, requestId) {
    const existing = await this.repo.findByIdForParticipant(appointmentId, doctorId);
    if (!existing || existing.doctorId !== doctorId) {
      throw AppError.notFound('Appointment not found');
    }
    if (existing.status !== 'REQUESTED') {
      throw AppError.conflict(`Cannot confirm appointment in status ${existing.status}`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.appointment.update({
        where: { id: appointmentId },
        data: { status: 'CONFIRMED' },
        include: {
          doctor: {
            select: { doctorProfile: { select: { name: true, specialization: true, clinicName: true } } },
          },
          ranger: {
            select: { rangerProfile: { select: { displayName: true } } },
          },
        },
      });

      await tx.notification.create({
        data: {
          recipientId: existing.rangerId,
          category: 'APPOINTMENT_CONFIRMED',
          title: 'Appointment confirmed',
          body: `Your appointment at ${existing.startAt.toISOString()} was confirmed.`,
          payload: { appointmentId },
          deliveryState: 'DELIVERED',
        },
      });

      await recordAuditLog(
        {
          actorUserId: doctorId,
          actorRole: 'DOCTOR',
          objectType: 'Appointment',
          objectId: appointmentId,
          action: 'APPOINTMENT_CONFIRMED',
          requestId,
        },
        tx,
      );

      return saved;
    });

    return mapAppointment(updated);
  }

  async cancel(actor, appointmentId, input, requestId) {
    const existing = await this.repo.findByIdForParticipant(appointmentId, actor.userId);
    if (!existing) {
      throw AppError.notFound('Appointment not found');
    }
    if (!['REQUESTED', 'CONFIRMED'].includes(existing.status)) {
      throw AppError.conflict(`Cannot cancel appointment in status ${existing.status}`);
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.appointment.update({
        where: { id: appointmentId },
        data: {
          status: 'CANCELLED',
          cancelledByUserId: actor.userId,
          cancellationReason: input?.reason ?? null,
          cancelledAt: now,
        },
        include: {
          doctor: {
            select: { doctorProfile: { select: { name: true, specialization: true, clinicName: true } } },
          },
          ranger: {
            select: { rangerProfile: { select: { displayName: true } } },
          },
        },
      });

      await tx.calendarEventLink.updateMany({
        where: {
          internalType: 'APPOINTMENT',
          internalId: appointmentId,
          syncState: { not: 'DELETED' },
        },
        data: { syncState: 'DELETED' },
      });

      const recipientId =
        actor.userId === existing.rangerId ? existing.doctorId : existing.rangerId;
      await tx.notification.create({
        data: {
          recipientId,
          category: 'APPOINTMENT_CANCELLED',
          title: 'Appointment cancelled',
          body: `The appointment scheduled for ${existing.startAt.toISOString()} was cancelled.`,
          payload: { appointmentId },
          deliveryState: 'DELIVERED',
        },
      });

      await recordAuditLog(
        {
          actorUserId: actor.userId,
          actorRole: actor.role,
          objectType: 'Appointment',
          objectId: appointmentId,
          action: 'APPOINTMENT_CANCELLED',
          requestId,
        },
        tx,
      );

      return saved;
    });

    return mapAppointment(updated);
  }

  async complete(doctorId, appointmentId, requestId, note) {
    const existing = await this.repo.findByIdForParticipant(appointmentId, doctorId);
    if (!existing || existing.doctorId !== doctorId) {
      throw AppError.notFound('Appointment not found');
    }
    if (existing.status !== 'CONFIRMED') {
      throw AppError.conflict('Only CONFIRMED appointments can be completed');
    }
    if (new Date() < existing.startAt) {
      throw AppError.unprocessable('Cannot complete an appointment before its scheduled start time');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.appointment.update({
        where: { id: appointmentId, status: 'CONFIRMED' },
        data: {
          status: 'COMPLETED',
          ...(note ? { notes: { create: { doctorId, content: note.content, recommendation: note.recommendation } } } : {}),
        },
        include: {
          notes: { orderBy: { createdAt: 'asc' } },
          doctor: {
            select: { doctorProfile: { select: { name: true, specialization: true, clinicName: true } } },
          },
          ranger: {
            select: { rangerProfile: { select: { displayName: true } } },
          },
        },
      });

      await recordAuditLog(
        {
          actorUserId: doctorId,
          actorRole: 'DOCTOR',
          objectType: 'Appointment',
          objectId: appointmentId,
          action: 'APPOINTMENT_COMPLETED',
          metadata: { noteAdded: Boolean(note) },
          requestId,
        },
        tx,
      );

      return saved;
    });

    return mapAppointment(updated);
  }

  async addNote(doctorId, appointmentId, input, requestId) {
    const existing = await this.repo.findByIdForParticipant(appointmentId, doctorId);
    if (!existing || existing.doctorId !== doctorId) {
      throw AppError.notFound('Appointment not found');
    }

    const note = await prisma.$transaction(async (tx) => {
      const created = await tx.appointmentNote.create({
        data: {
          appointmentId,
          doctorId,
          content: input.content,
          recommendation: input.recommendation ?? null,
        },
      });

      await recordAuditLog(
        {
          actorUserId: doctorId,
          actorRole: 'DOCTOR',
          objectType: 'AppointmentNote',
          objectId: created.id,
          action: 'APPOINTMENT_NOTE_ADDED',
          metadata: { appointmentId },
          requestId,
        },
        tx,
      );

      return created;
    });

    return {
      id: note.id,
      appointmentId: note.appointmentId,
      doctorId: note.doctorId,
      content: note.content,
      recommendation: note.recommendation,
      createdAt: note.createdAt.toISOString(),
    };
  }
}
