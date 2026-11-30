import { Router } from 'express';
import { requireAuth } from '../../common/auth.js';
import { idempotencyMiddleware } from '../../common/idempotency.js';
import { openApiRegistry, successEnvelopeSchema } from '../../common/openapi.js';
import { requireRole } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { CalendarController } from './calendar.controller.js';
import {
  CalendarConnectionSafeSchema,
  calendarPreferencesSchema,
  calendarProviderParamsSchema,
  disconnectQuerySchema,
  exportIcsQuerySchema,
  oauthCallbackQuerySchema,
} from './calendar.schema.js';

export const calendarRouter = Router();
const controller = new CalendarController();

openApiRegistry.registerPath({
  method: 'get',
  path: '/calendar/providers',
  tags: ['Calendar'],
  summary: 'List supported calendar sync and export providers',
  security: [{ BearerAuth: [] }],
  responses: { 200: { description: 'Supported calendar providers' } },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/calendar/connect/{provider}',
  tags: ['Calendar'],
  summary: 'Start OAuth2 + PKCE flow for calendar provider',
  security: [{ BearerAuth: [] }],
  request: { params: calendarProviderParamsSchema },
  responses: { 200: { description: 'OAuth authorization URL and state' } },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/calendar/callback/{provider}',
  tags: ['Calendar'],
  summary: 'Complete OAuth callback, encrypt refresh token, and start initial sync',
  request: {
    params: calendarProviderParamsSchema,
    query: oauthCallbackQuerySchema,
  },
  responses: {
    200: {
      description: 'Calendar connected',
      content: { 'application/json': { schema: successEnvelopeSchema(CalendarConnectionSafeSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/calendar/connection',
  tags: ['Calendar'],
  summary: 'Get safe calendar connection status and scopes',
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: 'Calendar connection status',
      content: { 'application/json': { schema: successEnvelopeSchema(CalendarConnectionSafeSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'delete',
  path: '/calendar/connection',
  tags: ['Calendar'],
  summary: 'Disconnect calendar, revoke token, and stop sync jobs',
  security: [{ BearerAuth: [] }],
  request: { query: disconnectQuerySchema },
  responses: { 200: { description: 'Calendar disconnected' } },
});

openApiRegistry.registerPath({
  method: 'put',
  path: '/calendar/preferences',
  tags: ['Calendar'],
  summary: 'Update calendar sync preferences and title privacy',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: calendarPreferencesSchema } } },
  },
  responses: { 200: { description: 'Preferences updated' } },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/calendar/sync',
  tags: ['Calendar'],
  summary: 'Enqueue idempotent two-way calendar sync',
  security: [{ BearerAuth: [] }],
  responses: { 202: { description: 'Calendar sync queued' } },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/calendar/export.ics',
  tags: ['Calendar'],
  summary: 'Export bounded future doses and appointments as RFC 5545 .ics',
  security: [{ BearerAuth: [] }],
  request: { query: exportIcsQuerySchema },
  responses: { 200: { description: 'text/calendar ICS file' } },
});

calendarRouter.get(
  '/callback/:provider',
  validate({ params: calendarProviderParamsSchema, query: oauthCallbackQuerySchema }),
  controller.completeOAuth,
);

calendarRouter.use(requireAuth, requireRole('RANGER', 'DOCTOR'));

calendarRouter.get('/providers', controller.listProviders);
calendarRouter.get(
  '/connect/:provider',
  validate({ params: calendarProviderParamsSchema }),
  controller.startOAuth,
);
calendarRouter.get('/connection', controller.getConnection);
calendarRouter.delete(
  '/connection',
  validate({ query: disconnectQuerySchema }),
  controller.disconnectCalendar,
);
calendarRouter.put(
  '/preferences',
  validate({ body: calendarPreferencesSchema }),
  controller.updateCalendarPreferences,
);
calendarRouter.post('/sync', idempotencyMiddleware(), controller.syncCalendar);
calendarRouter.get(
  '/export.ics',
  validate({ query: exportIcsQuerySchema }),
  controller.exportIcs,
);
