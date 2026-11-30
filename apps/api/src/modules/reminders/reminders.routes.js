import { Router } from 'express';
import { requireAuth } from '../../common/auth.js';
import { openApiRegistry, successEnvelopeSchema } from '../../common/openapi.js';
import { requireRole } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { RemindersController } from './reminders.controller.js';
import { reminderSettingsSchema } from './reminders.schema.js';

export const reminderSettingsRouter = Router();
const controller = new RemindersController();

openApiRegistry.registerPath({
  method: 'get',
  path: '/reminder-settings',
  tags: ['Reminders'],
  summary: 'Get Ranger reminder settings and lock-screen privacy preference',
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: 'Reminder settings',
      content: { 'application/json': { schema: successEnvelopeSchema(reminderSettingsSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'put',
  path: '/reminder-settings',
  tags: ['Reminders'],
  summary: 'Update reminder settings and reschedule pending reminders',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: reminderSettingsSchema } } },
  },
  responses: {
    200: {
      description: 'Updated reminder settings',
      content: { 'application/json': { schema: successEnvelopeSchema(reminderSettingsSchema) } },
    },
  },
});

reminderSettingsRouter.use(requireAuth, requireRole('RANGER'));
reminderSettingsRouter.get('/', controller.getReminderSettings);
reminderSettingsRouter.put(
  '/',
  validate({ body: reminderSettingsSchema }),
  controller.updateReminderSettings,
);
