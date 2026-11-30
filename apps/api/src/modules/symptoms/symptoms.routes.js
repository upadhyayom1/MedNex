import { Router } from 'express';
import { requireAuth } from '../../common/auth.js';
import {
  openApiRegistry,
  pagedEnvelopeSchema,
  successEnvelopeSchema,
} from '../../common/openapi.js';
import { requireRole } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { SymptomsController } from './symptoms.controller.js';
import {
  SymptomAssessmentSchema,
  SymptomEntrySchema,
  checkSymptomsBodySchema,
  createSymptomBodySchema,
  listSymptomsQuerySchema,
  symptomIdParamsSchema,
  updateSymptomBodySchema,
} from './symptoms.schema.js';

export const symptomsRouter = Router();
const controller = new SymptomsController();

openApiRegistry.registerPath({
  method: 'post',
  path: '/symptoms',
  tags: ['Symptoms'],
  summary: 'Log a symptom entry and trigger triage assessment with fallback',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: createSymptomBodySchema } } },
  },
  responses: {
    201: { description: 'Symptom entry logged with assessment or PENDING status' },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/symptoms',
  tags: ['Symptoms'],
  summary: 'List symptom entries for Ranger or CareGrant-authorized Doctor',
  security: [{ BearerAuth: [] }],
  request: { query: listSymptomsQuerySchema },
  responses: {
    200: {
      description: 'Paginated symptom entries',
      content: { 'application/json': { schema: pagedEnvelopeSchema(SymptomEntrySchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/symptoms/check',
  tags: ['Symptoms'],
  summary: 'Run non-diagnostic symptom triage check on logged entries',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: checkSymptomsBodySchema } } },
  },
  responses: {
    200: {
      description: 'Symptom assessment',
      content: { 'application/json': { schema: successEnvelopeSchema(SymptomAssessmentSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/symptoms/assessments/{id}',
  tags: ['Symptoms'],
  summary: 'Get symptom assessment by ID',
  security: [{ BearerAuth: [] }],
  request: { params: symptomIdParamsSchema },
  responses: {
    200: {
      description: 'Symptom assessment',
      content: { 'application/json': { schema: successEnvelopeSchema(SymptomAssessmentSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/symptoms/{id}',
  tags: ['Symptoms'],
  summary: 'Get symptom entry with revisions and assessments',
  security: [{ BearerAuth: [] }],
  request: { params: symptomIdParamsSchema },
  responses: {
    200: { description: 'Symptom entry detail' },
  },
});

openApiRegistry.registerPath({
  method: 'patch',
  path: '/symptoms/{id}',
  tags: ['Symptoms'],
  summary: 'Audited update of a symptom entry; reruns assessment when clinically relevant',
  security: [{ BearerAuth: [] }],
  request: {
    params: symptomIdParamsSchema,
    body: { content: { 'application/json': { schema: updateSymptomBodySchema } } },
  },
  responses: {
    200: { description: 'Symptom entry updated' },
  },
});

openApiRegistry.registerPath({
  method: 'delete',
  path: '/symptoms/{id}',
  tags: ['Symptoms'],
  summary: 'Soft delete a symptom entry',
  security: [{ BearerAuth: [] }],
  request: { params: symptomIdParamsSchema },
  responses: {
    200: { description: 'Symptom entry deleted' },
  },
});

symptomsRouter.use(requireAuth);

symptomsRouter.post(
  '/',
  requireRole('RANGER'),
  validate({ body: createSymptomBodySchema }),
  controller.createSymptom,
);
symptomsRouter.get(
  '/',
  requireRole('RANGER', 'DOCTOR'),
  validate({ query: listSymptomsQuerySchema }),
  controller.listSymptoms,
);
symptomsRouter.post(
  '/check',
  requireRole('RANGER'),
  validate({ body: checkSymptomsBodySchema }),
  controller.checkSymptoms,
);
symptomsRouter.get(
  '/assessments/:id',
  requireRole('RANGER', 'DOCTOR'),
  validate({ params: symptomIdParamsSchema }),
  controller.getAssessment,
);
symptomsRouter.get(
  '/:id',
  requireRole('RANGER', 'DOCTOR'),
  validate({ params: symptomIdParamsSchema }),
  controller.getSymptom,
);
symptomsRouter.patch(
  '/:id',
  requireRole('RANGER'),
  validate({ params: symptomIdParamsSchema, body: updateSymptomBodySchema }),
  controller.updateSymptom,
);
symptomsRouter.delete(
  '/:id',
  requireRole('RANGER'),
  validate({ params: symptomIdParamsSchema }),
  controller.deleteSymptom,
);
