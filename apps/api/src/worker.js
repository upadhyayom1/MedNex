import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';
import { closeRedis, getRedis } from './config/redis.js';

async function startWorker() {
  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  await redis.ping();
  logger.info('MedNex BullMQ worker process started');
}

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down BullMQ worker');
  await Promise.allSettled([prisma.$disconnect(), closeRedis()]);
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

void startWorker().catch((err) => {
  logger.error({ errName: err instanceof Error ? err.name : 'UnknownError' }, 'Worker startup failed');
  process.exit(1);
});
