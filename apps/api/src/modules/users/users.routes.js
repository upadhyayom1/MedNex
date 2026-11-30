import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../common/auth.js';
import {
  openApiRegistry,
  pagedEnvelopeSchema,
  successEnvelopeSchema,
} from '../../common/openapi.js';
import { paginationQuerySchema } from '../../common/pagination.js';
import { validate } from '../../common/validation.js';
import { UsersController } from './users.controller.js';
import {
  SessionMetadataSchema,
  UserMeSchema,
  sessionIdParamsSchema,
  updateMeBodySchema,
} from './users.schema.js';

export const usersRouter = Router();
const controller = new UsersController();

openApiRegistry.registerPath({
  method: 'get',
  path: '/users/me',
  tags: ['Users'],
  summary: 'Get authenticated user profile and preferences',
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: 'Authenticated user profile',
      content: { 'application/json': { schema: successEnvelopeSchema(UserMeSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'patch',
  path: '/users/me',
  tags: ['Users'],
  summary: 'Update allowlisted profile fields and preferences',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: updateMeBodySchema } } },
  },
  responses: {
    200: {
      description: 'Updated user profile',
      content: { 'application/json': { schema: successEnvelopeSchema(UserMeSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/users/me/sessions',
  tags: ['Users'],
  summary: 'List active session metadata for the authenticated user',
  security: [{ BearerAuth: [] }],
  request: { query: paginationQuerySchema },
  responses: {
    200: {
      description: 'Active sessions',
      content: { 'application/json': { schema: pagedEnvelopeSchema(SessionMetadataSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'delete',
  path: '/users/me/sessions/{id}',
  tags: ['Users'],
  summary: 'Revoke a specific session owned by the authenticated user',
  security: [{ BearerAuth: [] }],
  request: { params: sessionIdParamsSchema },
  responses: {
    200: {
      description: 'Session revoked',
      content: {
        'application/json': { schema: successEnvelopeSchema(z.object({ revoked: z.literal(true) })) },
      },
    },
  },
});

usersRouter.use(requireAuth);
usersRouter.get('/me', controller.getMe);
usersRouter.patch('/me', validate({ body: updateMeBodySchema }), controller.updateMe);
usersRouter.get('/me/sessions', validate({ query: paginationQuerySchema }), controller.listSessions);
usersRouter.delete(
  '/me/sessions/:id',
  validate({ params: sessionIdParamsSchema }),
  controller.revokeSession,
);
