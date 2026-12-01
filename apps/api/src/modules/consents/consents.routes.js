import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../common/auth.js';
import {
  openApiRegistry,
  pagedEnvelopeSchema,
  successEnvelopeSchema,
} from '../../common/openapi.js';
import { requireRole } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { ConsentsController } from './consents.controller.js';
import {
  CareGrantItemSchema,
  careGrantIdParamsSchema,
  createCareGrantBodySchema,
  listCareGrantsQuerySchema,
  replaceCareGrantBodySchema,
} from './consents.schema.js';

export const careGrantsRouter = Router();
const controller = new ConsentsController();

openApiRegistry.registerPath({
  method: 'post',
  path: '/care-grants',
  tags: ['Care Grants'],
  summary: 'Grant a verified Doctor scoped access to Ranger data',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: createCareGrantBodySchema } } },
  },
  responses: {
    201: {
      description: 'Care grants created',
      content: {
        'application/json': { schema: successEnvelopeSchema(z.array(CareGrantItemSchema)) },
      },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/care-grants',
  tags: ['Care Grants'],
  summary: 'List Ranger care grants',
  security: [{ BearerAuth: [] }],
  request: { query: listCareGrantsQuerySchema },
  responses: {
    200: {
      description: 'Paginated care grants',
      content: { 'application/json': { schema: pagedEnvelopeSchema(CareGrantItemSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'delete',
  path: '/care-grants/{id}',
  tags: ['Care Grants'],
  summary: 'Immediately revoke a care grant',
  security: [{ BearerAuth: [] }],
  request: { params: careGrantIdParamsSchema },
  responses: {
    200: {
      description: 'Care grant revoked',
      content: {
        'application/json': {
          schema: successEnvelopeSchema(
            z.object({
              id: z.string().uuid(),
              revoked: z.literal(true),
              revokedAt: z.string(),
            }),
          ),
        },
      },
    },
  },
});

openApiRegistry.registerPath({
  method: 'put',
  path: '/care-grants/doctors/{id}',
  tags: ['Care Grants'],
  summary: 'Replace the scopes shared with a doctor',
  security: [{ BearerAuth: [] }],
  request: {
    params: careGrantIdParamsSchema,
    body: { content: { 'application/json': { schema: replaceCareGrantBodySchema } } },
  },
  responses: { 200: { description: 'Care Grant scopes saved' } },
});

careGrantsRouter.use(requireAuth, requireRole('RANGER'));
careGrantsRouter.put(
  '/doctors/:id',
  validate({ params: careGrantIdParamsSchema, body: replaceCareGrantBodySchema }),
  controller.replaceDoctorAccess,
);
careGrantsRouter.post('/', validate({ body: createCareGrantBodySchema }), controller.grantDoctorAccess);
careGrantsRouter.get('/', validate({ query: listCareGrantsQuerySchema }), controller.listGrants);
careGrantsRouter.delete(
  '/:id',
  validate({ params: careGrantIdParamsSchema }),
  controller.revokeGrant,
);
