import { z } from 'zod';
import { isValidIanaTimezone } from '../../common/validation.js';
import { openApiRegistry } from '../../common/openapi.js';
import { paginationQuerySchema } from '../../common/pagination.js';

const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD date');
const localTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Expected HH:mm 24h time');
const timezoneSchema = z.string().min(1).max(100).refine(isValidIanaTimezone, 'Invalid IANA timezone');

export const scheduleInputSchema = z
  .object({
    timezone: timezoneSchema.optional(),
    localTimes: z.array(localTimeSchema).max(12),
    recurrenceType: z.enum(['DAILY', 'WEEKLY', 'INTERVAL_DAYS', 'AS_NEEDED']),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
    intervalDays: z.number().int().min(1).max(365).optional(),
    quantityPerDose: z.number().positive().max(100).default(1),
    effectiveFrom: z.string().datetime({ offset: true }).optional(),
    effectiveTo: z.string().datetime({ offset: true }).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.recurrenceType !== 'AS_NEEDED' && val.localTimes.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['localTimes'], message: 'At least one local time is required' });
    }
    if (val.recurrenceType === 'WEEKLY' && (!val.daysOfWeek || val.daysOfWeek.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['daysOfWeek'],
        message: 'daysOfWeek is required for WEEKLY recurrence',
      });
    }
    if (val.recurrenceType === 'INTERVAL_DAYS' && (!val.intervalDays || val.intervalDays < 1)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['intervalDays'],
        message: 'intervalDays >= 1 is required for INTERVAL_DAYS recurrence',
      });
    }
  });

export const createCapsuleBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    strength: z.string().trim().min(1).max(60),
    unit: z.string().trim().min(1).max(40),
    dosageInstructions: z.string().trim().min(1).max(500),
    route: z.string().trim().min(1).max(60).default('ORAL'),
    notes: z.string().trim().max(1000).optional(),
    startDate: localDateSchema,
    endDate: localDateSchema.optional(),
    prescribingDoctorName: z.string().trim().min(1).max(120).optional(),
    reminderEnabled: z.boolean().default(true),
    prescribingDoctorId: z.string().uuid().optional(),
    schedule: scheduleInputSchema,
  })
  .refine((val) => !val.endDate || val.endDate >= val.startDate, {
    path: ['endDate'],
    message: 'endDate must be on or after startDate',
  });

export const updateCapsuleBodySchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    strength: z.string().trim().min(1).max(60).optional(),
    unit: z.string().trim().min(1).max(40).optional(),
    dosageInstructions: z.string().trim().min(1).max(500).optional(),
    route: z.string().trim().min(1).max(60).optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    endDate: localDateSchema.nullable().optional(),
    prescribingDoctorId: z.string().uuid().nullable().optional(),
  })
  .strict();

export const pauseCapsuleBodySchema = z.object({
  effectiveFrom: z.string().datetime({ offset: true }).optional(),
});

export const listCapsulesQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['ACTIVE', 'PAUSED', 'ARCHIVED']).optional(),
  q: z.string().trim().max(100).optional(),
});

export const capsuleIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const CapsuleSchema = z.object({
  id: z.string().uuid(),
  rangerId: z.string().uuid(),
  name: z.string(),
  strength: z.string(),
  unit: z.string(),
  dosageInstructions: z.string(),
  route: z.string(),
  notes: z.string().nullable(),
  startDate: z.string(),
  endDate: z.string().nullable(),
  status: z.enum(['ACTIVE', 'PAUSED', 'ARCHIVED']),
  prescribingDoctorId: z.string().uuid().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

openApiRegistry.register('Capsule', CapsuleSchema);
openApiRegistry.register('DoseScheduleInput', scheduleInputSchema);
