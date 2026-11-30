import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi.js';

export const calendarProviderParamsSchema = z.object({
  provider: z.enum(['google']),
});

export const oauthCallbackQuerySchema = z.object({
  code: z.string().min(1).max(2048),
  state: z.string().min(8).max(256),
});

export const calendarPreferencesSchema = z.object({
  syncDoses: z.boolean().default(true),
  syncAppointments: z.boolean().default(true),
  hideMedicationNames: z.boolean().default(true),
  calendarId: z.string().trim().min(1).max(256).default('primary'),
  doseWindowDays: z.number().int().min(1).max(14).default(7),
});

export const disconnectQuerySchema = z.object({
  removeExternalEvents: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .default(false),
});

export const exportIcsQuerySchema = z.object({
  hideMedicationNames: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  days: z.coerce.number().int().min(1).max(30).default(14),
});

export const CalendarConnectionSafeSchema = z.object({
  connected: z.boolean(),
  provider: z.string().nullable(),
  status: z.enum(['ACTIVE', 'REVOKED', 'ERROR']).nullable(),
  scopes: z.array(z.string()),
  preferences: calendarPreferencesSchema.nullable(),
  connectedAt: z.string().nullable(),
  updatedAt: z.string().nullable(),
});

openApiRegistry.register('CalendarConnectionSafe', CalendarConnectionSafeSchema);
openApiRegistry.register('CalendarPreferences', calendarPreferencesSchema);
