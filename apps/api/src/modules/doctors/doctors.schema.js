import { z } from 'zod';
import { isValidIanaTimezone } from '../../common/validation.js';
import { paginationQuerySchema } from '../../common/pagination.js';
import { openApiRegistry } from '../../common/openapi.js';

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timezoneSchema = z.string().min(1).max(100).refine(isValidIanaTimezone, 'Invalid IANA timezone');

export const doctorIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const exceptionIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const sharedSummaryParamsSchema = z.object({
  rangerId: z.string().uuid(),
});

export const searchDoctorsQuerySchema = paginationQuerySchema.extend({
  specialization: z.string().trim().max(120).optional(),
  city: z.string().trim().max(120).optional(),
  q: z.string().trim().max(120).optional(),
});

export const doctorOnboardingBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  specialization: z.string().trim().min(2).max(120),
  licenseId: z.string().trim().min(2).max(120),
  clinicName: z.string().trim().min(2).max(160),
  clinicCity: z.string().trim().max(120).optional(),
  clinicAddress: z.string().trim().max(255).optional(),
  appointmentSettings: z
    .object({
      slotDurationMinutes: z.number().int().min(10).max(120).optional(),
      bufferMinutes: z.number().int().min(0).max(60).optional(),
      autoConfirm: z.boolean().optional(),
    })
    .optional(),
});

export const updateDoctorProfileBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    specialization: z.string().trim().min(2).max(120).optional(),
    licenseId: z.string().trim().min(2).max(120).optional(),
    clinicName: z.string().trim().min(2).max(160).optional(),
    clinicCity: z.string().trim().max(120).nullable().optional(),
    clinicAddress: z.string().trim().max(255).nullable().optional(),
    appointmentSettings: z
      .object({
        slotDurationMinutes: z.number().int().min(10).max(120).optional(),
        bufferMinutes: z.number().int().min(0).max(60).optional(),
        autoConfirm: z.boolean().optional(),
      })
      .optional(),
  })
  .strict();

export const setAvailabilityBodySchema = z.object({
  timezone: timezoneSchema,
  slotDurationMinutes: z.number().int().min(10).max(120).default(30),
  slots: z
    .array(
      z
        .object({
          dayOfWeek: z.number().int().min(0).max(6),
          startTime: z.string().regex(hhmmRegex, 'Expected HH:mm'),
          endTime: z.string().regex(hhmmRegex, 'Expected HH:mm'),
        })
        .refine((s) => s.endTime > s.startTime, {
          path: ['endTime'],
          message: 'endTime must be after startTime',
        }),
    )
    .max(50),
});

export const addAvailabilityExceptionBodySchema = z
  .object({
    exceptionDate: z.string().regex(dateRegex, 'Expected YYYY-MM-DD'),
    startTime: z.string().regex(hhmmRegex, 'Expected HH:mm').optional(),
    endTime: z.string().regex(hhmmRegex, 'Expected HH:mm').optional(),
    isAvailable: z.boolean().default(false),
    reason: z.string().trim().max(300).optional(),
  })
  .superRefine((val, ctx) => {
    const hasStart = val.startTime !== undefined;
    const hasEnd = val.endTime !== undefined;
    if (hasStart !== hasEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTime'],
        message: 'startTime and endTime must both be set or both omitted',
      });
    }
    if (hasStart && hasEnd && val.endTime <= val.startTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTime'],
        message: 'endTime must be after startTime',
      });
    }
    if (val.isAvailable && (!hasStart || !hasEnd)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['startTime'],
        message: 'startTime and endTime are required when adding an available exception slot',
      });
    }
  });

export const doctorAvailabilityQuerySchema = z.object({
  from: z.string().regex(dateRegex, 'Expected YYYY-MM-DD').optional(),
  to: z.string().regex(dateRegex, 'Expected YYYY-MM-DD').optional(),
  timezone: timezoneSchema.optional(),
});

export const PublicDoctorSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  specialization: z.string(),
  clinicName: z.string(),
  clinicCity: z.string().nullable(),
  clinicAddress: z.string().nullable(),
  appointmentSettings: z.record(z.string(), z.unknown()),
});

openApiRegistry.register('PublicDoctor', PublicDoctorSchema);
