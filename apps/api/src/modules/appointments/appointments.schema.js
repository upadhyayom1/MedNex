import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi.js';
import { paginationQuerySchema } from '../../common/pagination.js';

export const appointmentIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const appointmentStatusSchema = z.enum([
  'REQUESTED',
  'CONFIRMED',
  'CANCELLED',
  'COMPLETED',
  'NO_SHOW',
]);

export const bookAppointmentBodySchema = z
  .object({
    doctorId: z.string().uuid(),
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    reason: z.string().trim().min(2).max(500),
    mode: z.enum(['TELEHEALTH', 'IN_PERSON']).default('TELEHEALTH'),
  })
  .refine((val) => new Date(val.endAt) > new Date(val.startAt), {
    path: ['endAt'],
    message: 'endAt must be after startAt',
  });

export const listAppointmentsQuerySchema = paginationQuerySchema.extend({
  status: appointmentStatusSchema.optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

export const rescheduleAppointmentBodySchema = z
  .object({
    startAt: z.string().datetime({ offset: true }),
    endAt: z.string().datetime({ offset: true }),
    reason: z.string().trim().max(300).optional(),
  })
  .refine((val) => new Date(val.endAt) > new Date(val.startAt), {
    path: ['endAt'],
    message: 'endAt must be after startAt',
  });

export const cancelAppointmentBodySchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export const addAppointmentNoteBodySchema = z.object({
  content: z.string().trim().min(1).max(4000),
  recommendation: z.string().trim().max(1000).optional(),
});

export const completeAppointmentBodySchema = z.object({
  note: addAppointmentNoteBodySchema.optional(),
}).optional();

export const AppointmentSchema = z.object({
  id: z.string().uuid(),
  rangerId: z.string().uuid(),
  doctorId: z.string().uuid(),
  startAt: z.string(),
  endAt: z.string(),
  reason: z.string(),
  mode: z.enum(['TELEHEALTH', 'IN_PERSON']),
  status: appointmentStatusSchema,
  cancelledByUserId: z.string().uuid().nullable(),
  cancellationReason: z.string().nullable(),
  cancelledAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

openApiRegistry.register('Appointment', AppointmentSchema);
