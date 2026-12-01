import { Router } from 'express';
import { requireAuth } from '../../common/auth.js';
import { idempotencyMiddleware } from '../../common/idempotency.js';
import {
  openApiRegistry,
  pagedEnvelopeSchema,
  successEnvelopeSchema,
} from '../../common/openapi.js';
import { requireRole, requireVerifiedDoctor } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { AppointmentsController } from './appointments.controller.js';
import {
  AppointmentSchema,
  addAppointmentNoteBodySchema,
  appointmentIdParamsSchema,
  bookAppointmentBodySchema,
  cancelAppointmentBodySchema,
  completeAppointmentBodySchema,
  listAppointmentsQuerySchema,
  rescheduleAppointmentBodySchema,
} from './appointments.schema.js';

export const appointmentsRouter = Router();
const controller = new AppointmentsController();

openApiRegistry.registerPath({
  method: 'post',
  path: '/appointments',
  tags: ['Appointments'],
  summary: 'Book an appointment slot with a verified doctor (idempotent & overlap-safe)',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: bookAppointmentBodySchema } } },
  },
  responses: {
    201: {
      description: 'Appointment booked',
      content: { 'application/json': { schema: successEnvelopeSchema(AppointmentSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/appointments',
  tags: ['Appointments'],
  summary: 'List appointments for authenticated Ranger or Doctor',
  security: [{ BearerAuth: [] }],
  request: { query: listAppointmentsQuerySchema },
  responses: {
    200: {
      description: 'Paginated appointments',
      content: { 'application/json': { schema: pagedEnvelopeSchema(AppointmentSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/appointments/{id}',
  tags: ['Appointments'],
  summary: 'Get appointment detail with scoped clinical notes (participants only)',
  security: [{ BearerAuth: [] }],
  request: { params: appointmentIdParamsSchema },
  responses: { 200: { description: 'Appointment detail' } },
});

openApiRegistry.registerPath({
  method: 'patch',
  path: '/appointments/{id}',
  tags: ['Appointments'],
  summary: 'Reschedule an active appointment',
  security: [{ BearerAuth: [] }],
  request: {
    params: appointmentIdParamsSchema,
    body: { content: { 'application/json': { schema: rescheduleAppointmentBodySchema } } },
  },
  responses: { 200: { description: 'Appointment rescheduled' } },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/appointments/{id}/confirm',
  tags: ['Appointments'],
  summary: 'Confirm a requested appointment (Doctor only)',
  security: [{ BearerAuth: [] }],
  request: { params: appointmentIdParamsSchema },
  responses: { 200: { description: 'Appointment confirmed' } },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/appointments/{id}/cancel',
  tags: ['Appointments'],
  summary: 'Cancel an appointment (participant only)',
  security: [{ BearerAuth: [] }],
  request: {
    params: appointmentIdParamsSchema,
    body: { content: { 'application/json': { schema: cancelAppointmentBodySchema } } },
  },
  responses: { 200: { description: 'Appointment cancelled' } },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/appointments/{id}/complete',
  tags: ['Appointments'],
  summary: 'Mark confirmed appointment completed after start time (Doctor only)',
  security: [{ BearerAuth: [] }],
  request: { params: appointmentIdParamsSchema, body: { content: { 'application/json': { schema: completeAppointmentBodySchema } } } },
  responses: { 200: { description: 'Appointment completed' } },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/appointments/{id}/notes',
  tags: ['Appointments'],
  summary: 'Add scoped clinical note/recommendation to appointment (Doctor only)',
  security: [{ BearerAuth: [] }],
  request: {
    params: appointmentIdParamsSchema,
    body: { content: { 'application/json': { schema: addAppointmentNoteBodySchema } } },
  },
  responses: { 201: { description: 'Clinical note recorded' } },
});

appointmentsRouter.use(requireAuth, requireRole('RANGER', 'DOCTOR'));

appointmentsRouter.post(
  '/',
  requireRole('RANGER'),
  validate({ body: bookAppointmentBodySchema }),
  idempotencyMiddleware(),
  controller.bookAppointment,
);
appointmentsRouter.get(
  '/',
  validate({ query: listAppointmentsQuerySchema }),
  controller.listAppointments,
);
appointmentsRouter.get(
  '/:id',
  validate({ params: appointmentIdParamsSchema }),
  controller.getAppointment,
);
appointmentsRouter.patch(
  '/:id',
  validate({ params: appointmentIdParamsSchema, body: rescheduleAppointmentBodySchema }),
  controller.rescheduleAppointment,
);
appointmentsRouter.post(
  '/:id/confirm',
  requireVerifiedDoctor,
  validate({ params: appointmentIdParamsSchema }),
  controller.confirmAppointment,
);
appointmentsRouter.post(
  '/:id/cancel',
  validate({ params: appointmentIdParamsSchema, body: cancelAppointmentBodySchema }),
  controller.cancelAppointment,
);
appointmentsRouter.post(
  '/:id/complete',
  requireVerifiedDoctor,
  validate({ params: appointmentIdParamsSchema, body: completeAppointmentBodySchema }),
  controller.completeAppointment,
);
appointmentsRouter.post(
  '/:id/notes',
  requireVerifiedDoctor,
  validate({ params: appointmentIdParamsSchema, body: addAppointmentNoteBodySchema }),
  controller.addAppointmentNote,
);
