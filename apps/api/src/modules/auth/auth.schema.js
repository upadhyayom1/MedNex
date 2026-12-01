import { z } from 'zod';
import { isValidIanaTimezone } from '../../common/validation.js';
import { openApiRegistry } from '../../common/openapi.js';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

const timezoneSchema = z
  .string()
  .min(1)
  .max(100)
  .refine(isValidIanaTimezone, 'Invalid IANA timezone');

export const registerRangerBodySchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: passwordSchema,
  displayName: z.string().trim().min(1).max(120),
  timezone: timezoneSchema.default('UTC'),
  notificationPreferences: z.object({
    email: z.boolean(),
    channels: z.array(z.enum(['IN_APP', 'WEB_PUSH'])).min(1).max(2),
  }).optional(),
  birthYear: z.number().int().min(1900).max(2026).optional(),
  deviceName: z.string().trim().max(120).optional(),
});

export const registerDoctorBodySchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: passwordSchema,
  name: z.string().trim().min(1).max(120),
  specialization: z.string().trim().min(2).max(120),
  licenseId: z.string().trim().min(2).max(120),
  clinicName: z.string().trim().min(2).max(160),
  clinicCity: z.string().trim().max(120).optional(),
  clinicAddress: z.string().trim().max(255).optional(),
  deviceName: z.string().trim().max(120).optional(),
});

export const loginBodySchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(1).max(128),
  deviceName: z.string().trim().max(120).optional(),
});

export const forgotPasswordBodySchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
});

export const resetPasswordBodySchema = z.object({
  token: z.string().regex(/^[a-zA-Z0-9_-]{43}$/),
  password: passwordSchema,
});

export const refreshBodySchema = z.object({
  refreshToken: z.string().min(10).max(2048),
});

export const SafeUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  role: z.enum(['RANGER', 'DOCTOR', 'HEALTH_ADMIN']),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'DELETED']),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const AuthTokensResponseSchema = z.object({
  user: SafeUserSchema,
  tokens: z.object({
    accessToken: z.string(),
    refreshToken: z.string(),
    tokenType: z.literal('Bearer'),
    expiresInSeconds: z.number().int(),
  }),
  sessionId: z.string().uuid(),
});

openApiRegistry.register('SafeUser', SafeUserSchema);
openApiRegistry.register('AuthTokensResponse', AuthTokensResponseSchema);
