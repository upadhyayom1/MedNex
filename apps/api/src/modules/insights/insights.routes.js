import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../../config/env.js';
import { requireAuth } from '../../common/auth.js';
import {
  openApiRegistry,
  pagedEnvelopeSchema,
  successEnvelopeSchema,
} from '../../common/openapi.js';
import { requireRole } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { InsightsController } from './insights.controller.js';
import {
  InsightReportSchema,
  listWeeklyInsightsQuerySchema,
  weekStartParamsSchema,
} from './insights.schema.js';

export const insightsRouter = Router();
const controller = new InsightsController();

const regenLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: { code: 'RATE_LIMITED', message: 'Too many insight regeneration requests.' },
      requestId: req.requestId,
    });
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/insights/weekly',
  tags: ['Insights'],
  summary: 'List saved weekly insight reports',
  security: [{ BearerAuth: [] }],
  request: { query: listWeeklyInsightsQuerySchema },
  responses: {
    200: {
      description: 'Paginated weekly insights',
      content: { 'application/json': { schema: pagedEnvelopeSchema(InsightReportSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/insights/weekly/{weekStart}',
  tags: ['Insights'],
  summary: 'Get weekly insight report or queue generation',
  security: [{ BearerAuth: [] }],
  request: { params: weekStartParamsSchema },
  responses: { 200: { description: 'Weekly insight report' } },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/insights/weekly/{weekStart}/regenerate',
  tags: ['Insights'],
  summary: 'Regenerate weekly insight report using aggregate metrics',
  security: [{ BearerAuth: [] }],
  request: { params: weekStartParamsSchema },
  responses: {
    200: {
      description: 'Regenerated weekly insight',
      content: { 'application/json': { schema: successEnvelopeSchema(InsightReportSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/insights/symptom-risk',
  tags: ['Insights'],
  summary: 'Get bounded symptom trend risk observation (non-diagnostic)',
  security: [{ BearerAuth: [] }],
  responses: { 200: { description: 'Symptom risk observation' } },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/insights/routine-tips',
  tags: ['Insights'],
  summary: 'Get personalized adherence routine tips (no dosage changes)',
  security: [{ BearerAuth: [] }],
  responses: { 200: { description: 'Routine adherence tips' } },
});

insightsRouter.use(requireAuth, requireRole('RANGER'));

insightsRouter.get(
  '/weekly',
  validate({ query: listWeeklyInsightsQuerySchema }),
  controller.listWeeklyInsights,
);
insightsRouter.get(
  '/weekly/:weekStart',
  validate({ params: weekStartParamsSchema }),
  controller.getWeeklyInsight,
);
insightsRouter.post(
  '/weekly/:weekStart/regenerate',
  regenLimiter,
  validate({ params: weekStartParamsSchema }),
  controller.regenerateWeeklyInsight,
);
insightsRouter.get('/symptom-risk', controller.getSymptomRiskInsight);
insightsRouter.get('/routine-tips', controller.getRoutineTips);
