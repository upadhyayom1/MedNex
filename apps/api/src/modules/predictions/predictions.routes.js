import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../../config/env.js';
import { requireAuth } from '../../common/auth.js';
import { openApiRegistry, pagedEnvelopeSchema } from '../../common/openapi.js';
import { requireRole } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { PredictionsController } from './predictions.controller.js';
import {
  PredictionResultSchema,
  listUpcomingPredictionsQuerySchema,
  predictionOccurrenceParamsSchema,
} from './predictions.schema.js';

export const predictionsRouter = Router();
const controller = new PredictionsController();

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: { code: 'RATE_LIMITED', message: 'Too many prediction refresh requests.' },
      requestId: req.requestId,
    });
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/predictions/upcoming',
  tags: ['Predictions'],
  summary: 'List upcoming missed-dose risk predictions for Ranger',
  security: [{ BearerAuth: [] }],
  request: { query: listUpcomingPredictionsQuerySchema },
  responses: {
    200: {
      description: 'Upcoming predictions',
      content: { 'application/json': { schema: pagedEnvelopeSchema(PredictionResultSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/predictions/refresh',
  tags: ['Predictions'],
  summary: 'Enqueue background missed-dose prediction refresh',
  security: [{ BearerAuth: [] }],
  responses: { 202: { description: 'Prediction refresh accepted' } },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/predictions/{occurrenceId}',
  tags: ['Predictions'],
  summary: 'Get latest prediction for a Ranger-owned dose occurrence',
  security: [{ BearerAuth: [] }],
  request: { params: predictionOccurrenceParamsSchema },
  responses: { 200: { description: 'Latest prediction or unavailable status' } },
});

predictionsRouter.use(requireAuth, requireRole('RANGER'));
predictionsRouter.get(
  '/upcoming',
  validate({ query: listUpcomingPredictionsQuerySchema }),
  controller.listUpcomingPredictions,
);
predictionsRouter.post('/refresh', refreshLimiter, controller.refreshPredictions);
predictionsRouter.get(
  '/:occurrenceId',
  validate({ params: predictionOccurrenceParamsSchema }),
  controller.getPrediction,
);
