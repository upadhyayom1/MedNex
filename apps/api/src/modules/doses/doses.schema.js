import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi.js';
import { paginationQuerySchema } from '../../common/pagination.js';

export const doseIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const doseStatusSchema = z.enum(['SCHEDULED', 'TAKEN', 'MISSED', 'SKIPPED']);

export const listDosesQuerySchema = paginationQuerySchema.extend({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  status: doseStatusSchema.optional(),
  capsuleId: z.string().uuid().optional(),
});

export const capsuleHistoryQuerySchema = paginationQuerySchema.extend({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

export const takeDoseBodySchema = z.object({
  takenAt: z.string().datetime({ offset: true }).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const skipDoseBodySchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export const correctDoseBodySchema = z.object({
  newStatus: doseStatusSchema,
  reason: z.string().trim().min(3).max(500),
  takenAt: z.string().datetime({ offset: true }).optional(),
});

export const DoseOccurrenceSchema = z.object({
  id: z.string().uuid(),
  capsuleId: z.string().uuid(),
  capsuleName: z.string().optional(),
  strength: z.string().optional(),
  unit: z.string().optional(),
  scheduleId: z.string().uuid(),
  scheduleVersion: z.number().int(),
  dueAt: z.string(),
  localDate: z.string(),
  status: doseStatusSchema,
  takenAt: z.string().nullable(),
  finalizedAt: z.string().nullable(),
});

openApiRegistry.register('DoseOccurrence', DoseOccurrenceSchema);
