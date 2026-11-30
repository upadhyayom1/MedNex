import { Router } from 'express';
import { requireAuth } from '../../common/auth.js';
import { openApiRegistry } from '../../common/openapi.js';
import { requireRole } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { DashboardController } from './dashboard.controller.js';
import { adherenceQuerySchema, symptomTrendsQuerySchema } from './dashboard.schema.js';

export const dashboardRouter = Router();
const controller = new DashboardController();

openApiRegistry.registerPath({
  method: 'get',
  path: '/dashboard/today',
  tags: ['Dashboard'],
  summary: "Get Ranger today's doses, adherence, streak, symptoms, alerts, and wellness score",
  security: [{ BearerAuth: [] }],
  responses: { 200: { description: 'Today dashboard summary' } },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/dashboard/adherence',
  tags: ['Dashboard'],
  summary: 'Get adherence rate and series over finalized eligible occurrences',
  security: [{ BearerAuth: [] }],
  request: { query: adherenceQuerySchema },
  responses: { 200: { description: 'Adherence metrics and series' } },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/dashboard/symptom-trends',
  tags: ['Dashboard'],
  summary: 'Get self-reported symptom counts and severity trends',
  security: [{ BearerAuth: [] }],
  request: { query: symptomTrendsQuerySchema },
  responses: { 200: { description: 'Self-reported symptom trends' } },
});

dashboardRouter.use(requireAuth, requireRole('RANGER'));
dashboardRouter.get('/today', controller.getTodayDashboard);
dashboardRouter.get('/adherence', validate({ query: adherenceQuerySchema }), controller.getAdherence);
dashboardRouter.get(
  '/symptom-trends',
  validate({ query: symptomTrendsQuerySchema }),
  controller.getSymptomTrends,
);
