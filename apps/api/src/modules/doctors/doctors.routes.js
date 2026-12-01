import { Router } from 'express';
import { paginationQuerySchema } from '../../common/pagination.js';
import { requireAuth } from '../../common/auth.js';
import {
  openApiRegistry,
  pagedEnvelopeSchema,
  successEnvelopeSchema,
} from '../../common/openapi.js';
import { requireRole, requireVerifiedDoctor } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { DoctorsController } from './doctors.controller.js';
import {
  PublicDoctorSchema,
  addAvailabilityExceptionBodySchema,
  doctorAvailabilityQuerySchema,
  doctorIdParamsSchema,
  doctorOnboardingBodySchema,
  exceptionIdParamsSchema,
  searchDoctorsQuerySchema,
  setAvailabilityBodySchema,
  sharedSummaryParamsSchema,
  updateDoctorProfileBodySchema,
} from './doctors.schema.js';

export const doctorsRouter = Router();
const controller = new DoctorsController();

openApiRegistry.registerPath({
  method: 'get',
  path: '/doctors',
  tags: ['Doctors'],
  summary: 'Search verified doctors by specialization, city, or name',
  request: { query: searchDoctorsQuerySchema },
  responses: {
    200: {
      description: 'Paginated verified doctors',
      content: { 'application/json': { schema: pagedEnvelopeSchema(PublicDoctorSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/doctors/onboarding',
  tags: ['Doctors'],
  summary: 'Submit or update doctor onboarding metadata for Admin verification',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: doctorOnboardingBodySchema } } },
  },
  responses: { 200: { description: 'Onboarding submitted (PENDING)' } },
});

openApiRegistry.registerPath({
  method: 'patch',
  path: '/doctors/me',
  tags: ['Doctors'],
  summary: 'Update doctor profile fields (verification-sensitive edits reset verification)',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: updateDoctorProfileBodySchema } } },
  },
  responses: { 200: { description: 'Doctor profile updated' } },
});

openApiRegistry.registerPath({
  method: 'put',
  path: '/doctors/me/availability',
  tags: ['Doctors'],
  summary: 'Set recurring weekly availability schedule',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: setAvailabilityBodySchema } } },
  },
  responses: { 200: { description: 'Availability updated' } },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/doctors/me/availability/exceptions',
  tags: ['Doctors'],
  summary: 'Add blocked date/window or extra slot (rejects conflicts with booked slots)',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: addAvailabilityExceptionBodySchema } } },
  },
  responses: { 201: { description: 'Availability exception created' } },
});

openApiRegistry.registerPath({
  method: 'delete',
  path: '/doctors/me/availability/exceptions/{id}',
  tags: ['Doctors'],
  summary: 'Remove an availability exception',
  security: [{ BearerAuth: [] }],
  request: { params: exceptionIdParamsSchema },
  responses: { 200: { description: 'Availability exception removed' } },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/doctors/me/rangers/{rangerId}/summary',
  tags: ['Doctors'],
  summary: 'Get CareGrant-scoped Ranger summary for verified Doctor',
  security: [{ BearerAuth: [] }],
  request: { params: sharedSummaryParamsSchema },
  responses: { 200: { description: 'Scoped Ranger summary' } },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/doctors/{id}',
  tags: ['Doctors'],
  summary: 'Get public profile for a verified doctor',
  request: { params: doctorIdParamsSchema },
  responses: {
    200: {
      description: 'Verified doctor public profile',
      content: { 'application/json': { schema: successEnvelopeSchema(PublicDoctorSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/doctors/{id}/availability',
  tags: ['Doctors'],
  summary: 'Get computed available appointment slots in requested timezone',
  request: {
    params: doctorIdParamsSchema,
    query: doctorAvailabilityQuerySchema,
  },
  responses: { 200: { description: 'Available slots' } },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/doctors/me/availability',
  tags: ['Doctors'],
  summary: 'Read the signed-in doctor’s recurring availability',
  security: [{ BearerAuth: [] }],
  responses: { 200: { description: 'Current recurring availability' } },
});
openApiRegistry.registerPath({
  method: 'get',
  path: '/doctors/me/rangers',
  tags: ['Doctors'],
  summary: 'List Rangers with an active Care Grant for the signed-in doctor',
  security: [{ BearerAuth: [] }],
  request: { query: paginationQuerySchema },
  responses: { 200: { description: 'Paginated Ranger identifiers' } },
});

doctorsRouter.get('/', validate({ query: searchDoctorsQuerySchema }), controller.searchDoctors);

doctorsRouter.post(
  '/onboarding',
  requireAuth,
  requireRole('DOCTOR'),
  validate({ body: doctorOnboardingBodySchema }),
  controller.submitDoctorOnboarding,
);
doctorsRouter.patch(
  '/me',
  requireAuth,
  requireRole('DOCTOR'),
  validate({ body: updateDoctorProfileBodySchema }),
  controller.updateDoctorProfile,
);
doctorsRouter.get('/me/availability', requireAuth, requireRole('DOCTOR'), controller.getOwnAvailability);
doctorsRouter.get('/me/rangers', requireAuth, requireVerifiedDoctor, validate({ query: paginationQuerySchema }), controller.listSharedRangers);
doctorsRouter.put(
  '/me/availability',
  requireAuth,
  requireRole('DOCTOR'),
  validate({ body: setAvailabilityBodySchema }),
  controller.setAvailability,
);
doctorsRouter.post(
  '/me/availability/exceptions',
  requireAuth,
  requireRole('DOCTOR'),
  validate({ body: addAvailabilityExceptionBodySchema }),
  controller.addAvailabilityException,
);
doctorsRouter.delete(
  '/me/availability/exceptions/:id',
  requireAuth,
  requireRole('DOCTOR'),
  validate({ params: exceptionIdParamsSchema }),
  controller.removeAvailabilityException,
);
doctorsRouter.get(
  '/me/rangers/:rangerId/summary',
  requireAuth,
  requireVerifiedDoctor,
  validate({ params: sharedSummaryParamsSchema }),
  controller.getSharedRangerSummary,
);

doctorsRouter.get('/:id', validate({ params: doctorIdParamsSchema }), controller.getDoctor);
doctorsRouter.get(
  '/:id/availability',
  validate({ params: doctorIdParamsSchema, query: doctorAvailabilityQuerySchema }),
  controller.getAvailability,
);
