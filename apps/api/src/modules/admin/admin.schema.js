import { z } from 'zod';
import { paginationQuerySchema } from '../../common/pagination.js';

export const adminUserIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const adminListUsersQuerySchema = paginationQuerySchema.extend({
  role: z.enum(['RANGER', 'DOCTOR', 'HEALTH_ADMIN']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'DELETED']).optional(),
});

export const setUserStatusBodySchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
  reason: z.string().trim().min(3).max(300).optional(),
});

export const verifyDoctorBodySchema = z.object({
  verificationStatus: z.enum(['VERIFIED', 'REJECTED']),
  verificationNotes: z.string().trim().max(500).optional(),
});

export const listAuditQuerySchema = paginationQuerySchema.extend({
  actorUserId: z.string().uuid().optional(),
  objectType: z.string().trim().max(60).optional(),
  action: z.string().trim().max(80).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});
