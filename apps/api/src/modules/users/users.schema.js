import { z } from 'zod';
import { isValidIanaTimezone } from '../../common/validation.js';
import { openApiRegistry } from '../../common/openapi.js';

export const updateMeBodySchema = z
  .object({
    displayName: z.string().trim().min(1).max(120).optional(),
    timezone: z
      .string()
      .min(1)
      .max(100)
      .refine(isValidIanaTimezone, 'Invalid IANA timezone')
      .optional(),
    birthYear: z.number().int().min(1900).max(2026).nullable().optional(),
    notificationPreferences: z
      .object({
        leadMinutes: z.number().int().min(0).max(180).optional(),
        quietHoursStart: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
        quietHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).nullable().optional(),
        channels: z.array(z.enum(['IN_APP', 'WEB_PUSH'])).min(1).optional(),
        revealMedicationNameInPush: z.boolean().optional(),
      })
      .optional(),
    consentFlags: z
      .object({
        assistantContextEnabled: z.boolean().optional(),
        predictionEnabled: z.boolean().optional(),
        analyticsEnabled: z.boolean().optional(),
      })
      .optional(),
    name: z.string().trim().min(1).max(120).optional(),
    clinicName: z.string().trim().min(2).max(160).optional(),
    clinicCity: z.string().trim().max(120).nullable().optional(),
    clinicAddress: z.string().trim().max(255).nullable().optional(),
  })
  .strict();

export const sessionIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const UserMeSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: z.enum(['RANGER', 'DOCTOR', 'HEALTH_ADMIN']),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'DELETED']),
  createdAt: z.string(),
  updatedAt: z.string(),
  profile: z.record(z.string(), z.unknown()).nullable(),
});

export const SessionMetadataSchema = z.object({
  id: z.string().uuid(),
  deviceName: z.string().nullable(),
  userAgent: z.string().nullable(),
  ipAddress: z.string().nullable(),
  isCurrent: z.boolean(),
  lastUsedAt: z.string(),
  createdAt: z.string(),
  expiresAt: z.string(),
});

openApiRegistry.register('UserMe', UserMeSchema);
openApiRegistry.register('SessionMetadata', SessionMetadataSchema);
