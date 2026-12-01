import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi.js';
import { paginationQuerySchema } from '../../common/pagination.js';

export const symptomIdParamsSchema = z.object({
  id: z.string().uuid(),
});

const measuredValuesSchema = z
  .object({
    temperatureC: z.number().min(30).max(45).optional(),
    heartRateBpm: z.number().int().min(20).max(300).optional(),
    systolicBp: z.number().int().min(40).max(300).optional(),
    diastolicBp: z.number().int().min(20).max(200).optional(),
    spo2Pct: z.number().min(50).max(100).optional(),
  })
  .strict()
  .optional();

export const createSymptomBodySchema = z
  .object({
    symptomName: z.string().trim().min(1).max(120),
    symptomCode: z.string().trim().min(1).max(60).optional(),
    severity: z.number().int().min(1).max(10),
    startedAt: z.string().datetime({ offset: true }),
    endedAt: z.string().datetime({ offset: true }).optional(),
    notes: z.string().trim().max(1000).optional(),
    reportedDuration: z.string().trim().min(1).max(160).optional(),
    measuredValues: measuredValuesSchema,
  })
  .refine((val) => !val.endedAt || new Date(val.endedAt) >= new Date(val.startedAt), {
    path: ['endedAt'],
    message: 'endedAt must be on or after startedAt',
  });

export const updateSymptomBodySchema = z
  .object({
    symptomName: z.string().trim().min(1).max(120).optional(),
    symptomCode: z.string().trim().min(1).max(60).nullable().optional(),
    severity: z.number().int().min(1).max(10).optional(),
    startedAt: z.string().datetime({ offset: true }).optional(),
    endedAt: z.string().datetime({ offset: true }).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    measuredValues: measuredValuesSchema.nullable(),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

export const listSymptomsQuerySchema = paginationQuerySchema.extend({
  rangerId: z.string().uuid().optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  q: z.string().trim().max(100).optional(),
  minSeverity: z.coerce.number().int().min(1).max(10).optional(),
  maxSeverity: z.coerce.number().int().min(1).max(10).optional(),
});

export const checkSymptomsBodySchema = z.object({
  entryIds: z.array(z.string().uuid()).min(1).max(20),
});

export const SymptomEntrySchema = z.object({
  id: z.string().uuid(),
  rangerId: z.string().uuid(),
  symptomName: z.string(),
  symptomCode: z.string().nullable(),
  severity: z.number().int(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  notes: z.string().nullable(),
  measuredValues: z.record(z.string(), z.unknown()).nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const SymptomAssessmentSchema = z.object({
  id: z.string().uuid(),
  rangerId: z.string().uuid(),
  entryIds: z.array(z.string().uuid()),
  urgency: z.enum(['EMERGENCY', 'URGENT', 'ROUTINE', 'SELF_CARE', 'UNCERTAIN']),
  possibleExplanations: z.array(z.unknown()),
  guidance: z.string(),
  ruleHits: z.array(z.string()),
  modelVersion: z.string(),
  status: z.enum(['COMPLETED', 'PENDING', 'FALLBACK']),
  disclaimer: z.string(),
  generatedAt: z.string(),
});

openApiRegistry.register('SymptomEntry', SymptomEntrySchema);
openApiRegistry.register('SymptomAssessment', SymptomAssessmentSchema);
