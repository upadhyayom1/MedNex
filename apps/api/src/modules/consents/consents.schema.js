import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi.js';
import { paginationQuerySchema } from '../../common/pagination.js';

export const careGrantScopeSchema = z.enum([
  'SUMMARY',
  'SYMPTOMS',
  'MEDICATIONS',
  'APPOINTMENTS',
]);

export const createCareGrantBodySchema = z.object({
  doctorId: z.string().uuid(),
  scopes: z
    .array(careGrantScopeSchema)
    .min(1)
    .max(4)
    .refine((arr) => new Set(arr).size === arr.length, 'Scopes must be unique'),
  expiresAt: z.string().datetime({ offset: true }).optional(),
});

export const replaceCareGrantBodySchema = z.object({
  scopes: z.array(careGrantScopeSchema).max(4).refine(
    (scopes) => new Set(scopes).size === scopes.length,
    'Scopes must be unique',
  ),
});

export const listCareGrantsQuerySchema = paginationQuerySchema.extend({
  doctorId: z.string().uuid().optional(),
  activeOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const careGrantIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const CareGrantItemSchema = z.object({
  id: z.string().uuid(),
  rangerId: z.string().uuid(),
  doctorId: z.string().uuid(),
  doctorName: z.string().nullable(),
  scope: careGrantScopeSchema,
  grantedAt: z.string(),
  revokedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
});

openApiRegistry.register('CareGrant', CareGrantItemSchema);
