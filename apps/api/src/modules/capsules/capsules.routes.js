import { Router } from 'express';
import { requireAuth } from '../../common/auth.js';
import {
  openApiRegistry,
  pagedEnvelopeSchema,
  successEnvelopeSchema,
} from '../../common/openapi.js';
import { requireRole } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { DosesController } from '../doses/doses.controller.js';
import { capsuleHistoryQuerySchema } from '../doses/doses.schema.js';
import { CapsulesController } from './capsules.controller.js';
import {
  CapsuleSchema,
  capsuleIdParamsSchema,
  createCapsuleBodySchema,
  listCapsulesQuerySchema,
  pauseCapsuleBodySchema,
  scheduleInputSchema,
  updateCapsuleBodySchema,
} from './capsules.schema.js';

export const capsulesRouter = Router();
const controller = new CapsulesController();
const dosesController = new DosesController();

openApiRegistry.registerPath({
  method: 'post',
  path: '/capsules',
  tags: ['Capsules'],
  summary: 'Create a capsule and initial versioned dose schedule',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: createCapsuleBodySchema } } },
  },
  responses: {
    201: {
      description: 'Capsule created with materialized upcoming doses',
      content: { 'application/json': { schema: successEnvelopeSchema(CapsuleSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/capsules',
  tags: ['Capsules'],
  summary: 'List Ranger capsules with filters and cursor pagination',
  security: [{ BearerAuth: [] }],
  request: { query: listCapsulesQuerySchema },
  responses: {
    200: {
      description: 'Paginated capsules',
      content: { 'application/json': { schema: pagedEnvelopeSchema(CapsuleSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/capsules/{id}',
  tags: ['Capsules'],
  summary: 'Get capsule with active schedule and upcoming doses',
  security: [{ BearerAuth: [] }],
  request: { params: capsuleIdParamsSchema },
  responses: {
    200: {
      description: 'Capsule details',
      content: { 'application/json': { schema: successEnvelopeSchema(CapsuleSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'patch',
  path: '/capsules/{id}',
  tags: ['Capsules'],
  summary: 'Update capsule metadata',
  security: [{ BearerAuth: [] }],
  request: {
    params: capsuleIdParamsSchema,
    body: { content: { 'application/json': { schema: updateCapsuleBodySchema } } },
  },
  responses: {
    200: { description: 'Updated capsule' },
  },
});

openApiRegistry.registerPath({
  method: 'put',
  path: '/capsules/{id}/schedule',
  tags: ['Capsules'],
  summary: 'Version and replace capsule schedule without rewriting past history',
  security: [{ BearerAuth: [] }],
  request: {
    params: capsuleIdParamsSchema,
    body: { content: { 'application/json': { schema: scheduleInputSchema } } },
  },
  responses: {
    200: { description: 'Replaced schedule version' },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/capsules/{id}/pause',
  tags: ['Capsules'],
  summary: 'Pause future doses and reminders for a capsule',
  security: [{ BearerAuth: [] }],
  request: {
    params: capsuleIdParamsSchema,
    body: { content: { 'application/json': { schema: pauseCapsuleBodySchema } } },
  },
  responses: {
    200: { description: 'Capsule paused' },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/capsules/{id}/resume',
  tags: ['Capsules'],
  summary: 'Resume capsule and rematerialize future doses',
  security: [{ BearerAuth: [] }],
  request: { params: capsuleIdParamsSchema },
  responses: {
    200: { description: 'Capsule resumed' },
  },
});

openApiRegistry.registerPath({
  method: 'delete',
  path: '/capsules/{id}',
  tags: ['Capsules'],
  summary: 'Soft delete capsule while preserving historical dose events',
  security: [{ BearerAuth: [] }],
  request: { params: capsuleIdParamsSchema },
  responses: {
    200: { description: 'Capsule archived' },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/capsules/{id}/explanation',
  tags: ['Capsules'],
  summary: 'Get plain-language capsule explanation with unknown-facts warning',
  security: [{ BearerAuth: [] }],
  request: { params: capsuleIdParamsSchema },
  responses: {
    200: { description: 'Capsule explanation' },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/capsules/{id}/history',
  tags: ['Capsules'],
  summary: 'Get chronological dose occurrences and events for a capsule',
  security: [{ BearerAuth: [] }],
  request: {
    params: capsuleIdParamsSchema,
    query: capsuleHistoryQuerySchema,
  },
  responses: {
    200: { description: 'Chronological capsule dose history' },
  },
});

capsulesRouter.use(requireAuth, requireRole('RANGER'));

capsulesRouter.post('/', validate({ body: createCapsuleBodySchema }), controller.createCapsule);
capsulesRouter.get('/', validate({ query: listCapsulesQuerySchema }), controller.listCapsules);
capsulesRouter.get('/:id', validate({ params: capsuleIdParamsSchema }), controller.getCapsule);
capsulesRouter.patch(
  '/:id',
  validate({ params: capsuleIdParamsSchema, body: updateCapsuleBodySchema }),
  controller.updateCapsule,
);
capsulesRouter.put(
  '/:id/schedule',
  validate({ params: capsuleIdParamsSchema, body: scheduleInputSchema }),
  controller.replaceSchedule,
);
capsulesRouter.post(
  '/:id/pause',
  validate({ params: capsuleIdParamsSchema, body: pauseCapsuleBodySchema }),
  controller.pauseCapsule,
);
capsulesRouter.post(
  '/:id/resume',
  validate({ params: capsuleIdParamsSchema }),
  controller.resumeCapsule,
);
capsulesRouter.delete(
  '/:id',
  validate({ params: capsuleIdParamsSchema }),
  controller.archiveCapsule,
);
capsulesRouter.get(
  '/:id/explanation',
  validate({ params: capsuleIdParamsSchema }),
  controller.getCapsuleExplanation,
);
capsulesRouter.get(
  '/:id/history',
  validate({ params: capsuleIdParamsSchema, query: capsuleHistoryQuerySchema }),
  dosesController.getCapsuleHistory,
);
