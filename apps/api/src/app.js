import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import {
  errorHandlerMiddleware,
  notFoundHandler,
  requestIdMiddleware,
} from './common/errors.js';
import { generateOpenApiDocument } from './common/openapi.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { appointmentsRouter } from './modules/appointments/appointments.routes.js';
import { assistantRouter } from './modules/assistant/assistant.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { calendarRouter } from './modules/calendar/calendar.routes.js';
import { capsulesRouter } from './modules/capsules/capsules.routes.js';
import { careGrantsRouter } from './modules/consents/consents.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { doctorsRouter } from './modules/doctors/doctors.routes.js';
import { DoseScheduleService } from './modules/doses/dose-schedule.service.js';
import { dosesRouter } from './modules/doses/doses.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { hospitalsRouter } from './modules/hospitals/hospitals.routes.js';
import { insightsRouter } from './modules/insights/insights.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { predictionsRouter } from './modules/predictions/predictions.routes.js';
import { pushSubscriptionsRouter } from './modules/notifications/push.routes.js';
import { reminderSettingsRouter } from './modules/reminders/reminders.routes.js';
import { symptomsRouter } from './modules/symptoms/symptoms.routes.js';
import { timelineRouter } from './modules/timeline/timeline.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { registerTimezoneChangeListener } from './modules/users/users.service.js';

const scheduleService = new DoseScheduleService();
registerTimezoneChangeListener((event) => scheduleService.recalculateForTimezoneChange(event));

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);
  app.use(helmet());

  const allowedOrigins = env.CORS_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      logger.info({
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl.split('?')[0],
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  });

  const apiV1 = express.Router();

  apiV1.get('/openapi.json', (_req, res) => {
    res.json(generateOpenApiDocument());
  });
  apiV1.use('/docs', swaggerUi.serve, swaggerUi.setup(undefined, { swaggerUrl: '/api/v1/openapi.json' }));

  apiV1.use('/health', healthRouter);
  apiV1.use('/auth', authRouter);
  apiV1.use('/users', usersRouter);
  apiV1.use('/care-grants', careGrantsRouter);
  apiV1.use('/capsules', capsulesRouter);
  apiV1.use('/doses', dosesRouter);
  apiV1.use('/notifications', notificationsRouter);
  apiV1.use('/push-subscriptions', pushSubscriptionsRouter);
  apiV1.use('/reminder-settings', reminderSettingsRouter);
  apiV1.use('/symptoms', symptomsRouter);
  apiV1.use('/dashboard', dashboardRouter);
  apiV1.use('/timeline', timelineRouter);
  apiV1.use('/doctors', doctorsRouter);
  apiV1.use('/appointments', appointmentsRouter);
  apiV1.use('/hospitals', hospitalsRouter);
  apiV1.use('/admin', adminRouter);
  apiV1.use('/calendar', calendarRouter);
  apiV1.use('/predictions', predictionsRouter);
  apiV1.use('/assistant', assistantRouter);
  apiV1.use('/insights', insightsRouter);

  app.use('/api/v1', apiV1);

  app.use(notFoundHandler);
  app.use(errorHandlerMiddleware);

  return app;
}
