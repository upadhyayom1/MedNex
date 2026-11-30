import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../common/auth.js';
import { openApiRegistry, successEnvelopeSchema } from '../../common/openapi.js';
import { validate } from '../../common/validation.js';
import { PushController } from './push.controller.js';
import {
  PushSubscriptionSafeSchema,
  pushSubscriptionIdParamsSchema,
  subscribePushBodySchema,
} from './push.schema.js';

export const pushSubscriptionsRouter = Router();
const controller = new PushController();

openApiRegistry.registerPath({
  method: 'post',
  path: '/push-subscriptions',
  tags: ['Notifications'],
  summary: 'Register or refresh an encrypted browser Web Push subscription',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: subscribePushBodySchema } } },
  },
  responses: {
    201: {
      description: 'Push subscription stored securely',
      content: { 'application/json': { schema: successEnvelopeSchema(PushSubscriptionSafeSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'delete',
  path: '/push-subscriptions/{id}',
  tags: ['Notifications'],
  summary: 'Revoke a Web Push subscription owned by the authenticated user',
  security: [{ BearerAuth: [] }],
  request: { params: pushSubscriptionIdParamsSchema },
  responses: {
    200: {
      description: 'Push subscription revoked',
      content: {
        'application/json': {
          schema: successEnvelopeSchema(z.object({ id: z.string().uuid(), removed: z.literal(true) })),
        },
      },
    },
  },
});

pushSubscriptionsRouter.use(requireAuth);
pushSubscriptionsRouter.post(
  '/',
  validate({ body: subscribePushBodySchema }),
  controller.subscribePush,
);
pushSubscriptionsRouter.delete(
  '/:id',
  validate({ params: pushSubscriptionIdParamsSchema }),
  controller.unsubscribePush,
);
