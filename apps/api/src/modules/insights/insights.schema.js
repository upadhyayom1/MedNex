import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi.js';
import { paginationQuerySchema } from '../../common/pagination.js';

export const weekStartParamsSchema = z.object({
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD weekStart'),
});

export const listWeeklyInsightsQuerySchema = paginationQuerySchema.extend({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const InsightReportSchema = z.object({
  id: z.string().uuid(),
  rangerId: z.string().uuid(),
  weekStart: z.string(),
  weekEnd: z.string(),
  summary: z.string(),
  adherenceMetrics: z.record(z.string(), z.unknown()),
  symptomInsights: z.record(z.string(), z.unknown()),
  tips: z.array(z.string()),
  generatorVersion: z.string(),
  modelVersion: z.string(),
  status: z.string(),
  generatedAt: z.string(),
});

openApiRegistry.register('InsightReport', InsightReportSchema);
