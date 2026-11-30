import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';
import { closeRedis } from './config/redis.js';
import { closeQueues } from './jobs/queues.js';
import { createApp } from './app.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'MedNex API server listening');
});

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down API server');
  server.close(async () => {
    await Promise.allSettled([closeQueues(), prisma.$disconnect(), closeRedis()]);
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
