import { Router } from 'express';
import { z } from 'zod';
import { checkDatabaseHealth } from '../../config/prisma.js';
import { checkRedisHealth } from '../../config/redis.js';
import { sendSuccess } from '../../common/response.js';
import { openApiRegistry, successEnvelopeSchema } from '../../common/openapi.js';

export const healthRouter = Router();

const LiveResponseSchema = z.object({
  status: z.literal('ok'),
  timestamp: z.string(),
});

const ReadyResponseSchema = z.object({
  status: z.enum(['ready', 'degraded']),
  timestamp: z.string(),
  checks: z.object({
    database: z.object({ ok: z.boolean(), latencyMs: z.number() }),
    redis: z.object({ ok: z.boolean(), latencyMs: z.number() }),
  }),
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/health/live',
  tags: ['Health'],
  summary: 'Liveness probe',
  responses: {
    200: {
      description: 'API process is alive',
      content: { 'application/json': { schema: successEnvelopeSchema(LiveResponseSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/health/ready',
  tags: ['Health'],
  summary: 'Readiness probe checking PostgreSQL and Redis without exposing credentials',
  responses: {
    200: {
      description: 'API dependencies are ready',
      content: { 'application/json': { schema: successEnvelopeSchema(ReadyResponseSchema) } },
    },
    503: {
      description: 'One or more dependencies are unavailable',
    },
  },
});

healthRouter.get('/live', (req, res) => {
  sendSuccess(req, res, {
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/ready', async (req, res) => {
  const [database, redis] = await Promise.all([checkDatabaseHealth(), checkRedisHealth()]);
  const allOk = database.ok && redis.ok;
  sendSuccess(
    req,
    res,
    {
      status: allOk ? 'ready' : 'degraded',
      timestamp: new Date().toISOString(),
      checks: {
        database,
        redis,
      },
    },
    allOk ? 200 : 503,
  );
});
