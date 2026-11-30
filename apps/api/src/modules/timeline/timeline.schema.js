import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi.js';
import { paginationQuerySchema } from '../../common/pagination.js';

export const TIMELINE_EVENT_TYPES = [
  'DOSE_EVENT',
  'SYMPTOM',
  'ASSESSMENT',
  'APPOINTMENT',
  'ALERT',
  'INSIGHT',
];

export const timelineQuerySchema = paginationQuerySchema.extend({
  rangerId: z.string().uuid().optional(),
  types: z
    .string()
    .transform((raw) =>
      raw
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean),
    )
    .pipe(z.array(z.enum(TIMELINE_EVENT_TYPES)).min(1))
    .optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

export const TimelineItemSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(TIMELINE_EVENT_TYPES),
  timestamp: z.string(),
  title: z.string(),
  summary: z.record(z.string(), z.unknown()),
});

openApiRegistry.register('TimelineItem', TimelineItemSchema);
