import { Router } from 'express';
import { requireAuth } from '../../common/auth.js';
import { openApiRegistry, pagedEnvelopeSchema } from '../../common/openapi.js';
import { requireRole } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { TimelineController } from './timeline.controller.js';
import { TimelineItemSchema, timelineQuerySchema } from './timeline.schema.js';

export const timelineRouter = Router();
const controller = new TimelineController();

openApiRegistry.registerPath({
  method: 'get',
  path: '/timeline',
  tags: ['Timeline'],
  summary: 'Get permission-filtered merged health timeline with cursor pagination',
  security: [{ BearerAuth: [] }],
  request: { query: timelineQuerySchema },
  responses: {
    200: {
      description: 'Merged timeline items',
      content: { 'application/json': { schema: pagedEnvelopeSchema(TimelineItemSchema) } },
    },
  },
});

timelineRouter.use(requireAuth, requireRole('RANGER', 'DOCTOR'));
timelineRouter.get('/', validate({ query: timelineQuerySchema }), controller.getTimeline);
