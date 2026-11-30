import { Router } from 'express';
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
hospitalsRouter.get(
  '/nearby',
  validate({ query: nearbyHospitalsQuerySchema }),
  async (req, res) => {
    const query = req.validated.query;
    const data = await service.findNearby(query);
    sendSuccess(req, res, data, 200);
  },
);
