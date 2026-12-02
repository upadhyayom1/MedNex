import { Router } from 'express';
import { env } from '../../config/env.js';
import { requireAuth } from '../../common/auth.js';
import { openApiRegistry } from '../../common/openapi.js';
import { sendSuccess } from '../../common/response.js';
import { validate } from '../../common/validation.js';
import { nearbyHospitalsQuerySchema } from './hospitals.schema.js';
import { HospitalService } from './hospitals.service.js';

export const hospitalsRouter = Router();
const service = new HospitalService();

openApiRegistry.registerPath({
  method: 'get',
  path: '/hospitals/nearby',
  tags: ['Hospitals'],
  summary: 'Find nearby hospitals/clinics via OpenStreetMap without storing user coordinates',
  security: [{ BearerAuth: [] }],
  request: { query: nearbyHospitalsQuerySchema },
  responses: { 200: { description: 'Normalized nearby facilities' } },
});

hospitalsRouter.use(requireAuth);
hospitalsRouter.get('/samples', (req, res) => {
  const items = env.ENABLE_EVALUATION_DATA ? [
    { id: 'cedar', name: 'Cedar Sample Hospital', category: 'General hospital' },
    { id: 'riverbend', name: 'Riverbend Sample Medical Centre', category: 'Outpatient centre' },
    { id: 'juniper', name: 'Juniper Sample Clinic', category: 'Community clinic' },
  ] : [];
  sendSuccess(req, res, { items }, 200);
});
hospitalsRouter.get(
  '/nearby',
  validate({ query: nearbyHospitalsQuerySchema }),
  async (req, res) => {
    const query = req.validated.query;
    const data = await service.findNearby(query);
    sendSuccess(req, res, data, 200);
  },
);
