import { Router } from 'express';
import { requireAuth } from '../../common/auth.js';
import { idempotencyMiddleware } from '../../common/idempotency.js';
import {
  openApiRegistry,
  pagedEnvelopeSchema,
  successEnvelopeSchema,
} from '../../common/openapi.js';
import { requireRole } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { DosesController } from './doses.controller.js';
import { RemindersController } from '../reminders/reminders.controller.js';
import { snoozeDoseBodySchema, snoozeDoseParamsSchema } from '../reminders/reminders.schema.js';
import {
  DoseOccurrenceSchema,
  correctDoseBodySchema,
  doseIdParamsSchema,
  listDosesQuerySchema,
  skipDoseBodySchema,
  takeDoseBodySchema,
} from './doses.schema.js';

export const dosesRouter = Router();
const controller = new DosesController();
const remindersController = new RemindersController();

openApiRegistry.registerPath({
  method: 'get',
  path: '/doses/today',
  tags: ['Doses'],
  summary: "Get today's doses grouped in Ranger local timezone",
  security: [{ BearerAuth: [] }],
  responses: {
    200: { description: 'Grouped daily doses' },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/doses',
  tags: ['Doses'],
  summary: 'List dose occurrences with filters and cursor pagination',
  security: [{ BearerAuth: [] }],
  request: { query: listDosesQuerySchema },
  responses: {
    200: {
      description: 'Paginated dose occurrences',
      content: { 'application/json': { schema: pagedEnvelopeSchema(DoseOccurrenceSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/doses/{id}',
  tags: ['Doses'],
  summary: 'Get dose occurrence detail with events and reminder state',
  security: [{ BearerAuth: [] }],
  request: { params: doseIdParamsSchema },
  responses: {
    200: {
      description: 'Dose occurrence detail',
      content: { 'application/json': { schema: successEnvelopeSchema(DoseOccurrenceSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/doses/{id}/take',
  tags: ['Doses'],
  summary: 'Mark a scheduled dose as taken (idempotent)',
  security: [{ BearerAuth: [] }],
  request: {
    params: doseIdParamsSchema,
    body: { content: { 'application/json': { schema: takeDoseBodySchema } } },
  },
  responses: {
    200: { description: 'Dose marked as taken' },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/doses/{id}/skip',
  tags: ['Doses'],
  summary: 'Record a deliberate dose skip',
  security: [{ BearerAuth: [] }],
  request: {
    params: doseIdParamsSchema,
    body: { content: { 'application/json': { schema: skipDoseBodySchema } } },
  },
  responses: {
    200: { description: 'Dose marked as skipped' },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/doses/{id}/correct',
  tags: ['Doses'],
  summary: 'Audited correction of a finalized dose status',
  security: [{ BearerAuth: [] }],
  request: {
    params: doseIdParamsSchema,
    body: { content: { 'application/json': { schema: correctDoseBodySchema } } },
  },
  responses: {
    200: { description: 'Dose status corrected' },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/doses/{id}/snooze',
  tags: ['Reminders'],
  summary: 'Snooze an upcoming dose reminder within safety and next-dose bounds',
  security: [{ BearerAuth: [] }],
  request: {
    params: snoozeDoseParamsSchema,
    body: { content: { 'application/json': { schema: snoozeDoseBodySchema } } },
  },
  responses: {
    200: { description: 'Reminder snoozed' },
  },
});

dosesRouter.use(requireAuth);

dosesRouter.get('/today', requireRole('RANGER'), controller.getTodayDoses);
dosesRouter.get(
  '/',
  requireRole('RANGER'),
  validate({ query: listDosesQuerySchema }),
  controller.listDoses,
);
dosesRouter.get(
  '/:id',
  requireRole('RANGER'),
  validate({ params: doseIdParamsSchema }),
  controller.getDose,
);
dosesRouter.post(
  '/:id/take',
  requireRole('RANGER'),
  validate({ params: doseIdParamsSchema, body: takeDoseBodySchema }),
  idempotencyMiddleware(),
  controller.markTaken,
);
dosesRouter.post(
  '/:id/skip',
  requireRole('RANGER'),
  validate({ params: doseIdParamsSchema, body: skipDoseBodySchema }),
  idempotencyMiddleware(),
  controller.skipDose,
);
dosesRouter.post(
  '/:id/correct',
  requireRole('RANGER', 'DOCTOR'),
  validate({ params: doseIdParamsSchema, body: correctDoseBodySchema }),
  controller.correctDose,
);
dosesRouter.post(
  '/:id/snooze',
  requireRole('RANGER'),
  validate({ params: snoozeDoseParamsSchema, body: snoozeDoseBodySchema }),
  idempotencyMiddleware(),
  remindersController.snoozeReminder,
);
