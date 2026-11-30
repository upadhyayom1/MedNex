import { Router } from 'express';
import { requireAuth } from '../../common/auth.js';
import { openApiRegistry } from '../../common/openapi.js';
import { requireAdminScope } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { AdminController } from './admin.controller.js';
import {
  adminListUsersQuerySchema,
  adminUserIdParamsSchema,
  listAuditQuerySchema,
  setUserStatusBodySchema,
  verifyDoctorBodySchema,
} from './admin.schema.js';

export const adminRouter = Router();
const controller = new AdminController();

openApiRegistry.registerPath({
  method: 'get',
  path: '/admin/users',
  tags: ['Admin'],
  summary: 'List operational user accounts (no clinical content)',
  security: [{ BearerAuth: [] }],
  request: { query: adminListUsersQuerySchema },
  responses: { 200: { description: 'Paginated user operational records' } },
});

openApiRegistry.registerPath({
  method: 'patch',
  path: '/admin/users/{id}/status',
  tags: ['Admin'],
  summary: 'Suspend or reactivate user account and revoke sessions on suspend',
  security: [{ BearerAuth: [] }],
  request: {
    params: adminUserIdParamsSchema,
    body: { content: { 'application/json': { schema: setUserStatusBodySchema } } },
  },
  responses: { 200: { description: 'User status updated' } },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/admin/doctors/{id}/verify',
  tags: ['Admin'],
  summary: 'Verify or reject a doctor onboarding application',
  security: [{ BearerAuth: [] }],
  request: {
    params: adminUserIdParamsSchema,
    body: { content: { 'application/json': { schema: verifyDoctorBodySchema } } },
  },
  responses: { 200: { description: 'Doctor verification status updated' } },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/admin/jobs/health',
  tags: ['Admin'],
  summary: 'Get BullMQ queue lag, failure counts, and dependency health',
  security: [{ BearerAuth: [] }],
  responses: { 200: { description: 'Operational job and dependency health' } },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/admin/audit',
  tags: ['Admin'],
  summary: 'List operational audit logs',
  security: [{ BearerAuth: [] }],
  request: { query: listAuditQuerySchema },
  responses: { 200: { description: 'Paginated operational audit logs' } },
});

adminRouter.use(requireAuth, requireAdminScope);
adminRouter.get('/users', validate({ query: adminListUsersQuerySchema }), controller.listUsers);
adminRouter.patch(
  '/users/:id/status',
  validate({ params: adminUserIdParamsSchema, body: setUserStatusBodySchema }),
  controller.setUserStatus,
);
adminRouter.post(
  '/doctors/:id/verify',
  validate({ params: adminUserIdParamsSchema, body: verifyDoctorBodySchema }),
  controller.verifyDoctor,
);
adminRouter.get('/jobs/health', controller.getJobHealth);
adminRouter.get('/audit', validate({ query: listAuditQuerySchema }), controller.listAudit);
