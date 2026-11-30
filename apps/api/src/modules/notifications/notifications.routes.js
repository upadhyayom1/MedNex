import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../common/auth.js';
import {
  openApiRegistry,
  pagedEnvelopeSchema,
  successEnvelopeSchema,
} from '../../common/openapi.js';
import { validate } from '../../common/validation.js';
import { NotificationsController } from './notifications.controller.js';
import {
  NotificationSchema,
  listNotificationsQuerySchema,
  notificationIdParamsSchema,
} from './notifications.schema.js';

export const notificationsRouter = Router();
const controller = new NotificationsController();

openApiRegistry.registerPath({
  method: 'get',
  path: '/notifications',
  tags: ['Notifications'],
  summary: 'List notifications for authenticated user',
  security: [{ BearerAuth: [] }],
  request: { query: listNotificationsQuerySchema },
  responses: {
    200: {
      description: 'Paginated notifications',
      content: { 'application/json': { schema: pagedEnvelopeSchema(NotificationSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'patch',
  path: '/notifications/{id}/read',
  tags: ['Notifications'],
  summary: 'Mark a notification as read',
  security: [{ BearerAuth: [] }],
  request: { params: notificationIdParamsSchema },
  responses: {
    200: {
      description: 'Notification marked read',
      content: { 'application/json': { schema: successEnvelopeSchema(NotificationSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/notifications/read-all',
  tags: ['Notifications'],
  summary: 'Mark all unread notifications as read',
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: 'All unread notifications marked read',
      content: {
        'application/json': {
          schema: successEnvelopeSchema(z.object({ updatedCount: z.number().int() })),
        },
      },
    },
  },
});

notificationsRouter.use(requireAuth);
notificationsRouter.get(
  '/',
  validate({ query: listNotificationsQuerySchema }),
  controller.listNotifications,
);
notificationsRouter.patch(
  '/:id/read',
  validate({ params: notificationIdParamsSchema }),
  controller.markRead,
);
notificationsRouter.post('/read-all', controller.markAllRead);
