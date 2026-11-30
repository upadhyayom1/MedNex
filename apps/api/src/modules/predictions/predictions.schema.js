import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi.js';
import { paginationQuerySchema } from '../../common/pagination.js';

export const predictionOccurrenceParamsSchema = z.object({
  occurrenceId: z.string().uuid(),
});

export const listUpcomingPredictionsQuerySchema = paginationQuerySchema.extend({
  riskBand: z.enum(['LOW', 'MODERATE', 'HIGH', 'INSUFFICIENT_DATA']).optional(),
});

export const PredictionResultSchema = z.object({
  id: z.string().uuid(),
  occurrenceId: z.string().uuid(),
  capsuleId: z.string().uuid().optional(),
  capsuleName: z.string().optional(),
  dueAt: z.string().optional(),
  probability: z.number().min(0).max(1),
  riskBand: z.enum(['LOW', 'MODERATE', 'HIGH', 'INSUFFICIENT_DATA']),
  factors: z.array(z.unknown()),
  predictionSource: z.string(),
  modelVersion: z.string(),
  predictedAt: z.string(),
  expiresAt: z.string(),
});

openApiRegistry.register('PredictionResult', PredictionResultSchema);
