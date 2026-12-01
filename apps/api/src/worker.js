import { writeFile } from 'node:fs/promises';
import { Worker } from 'bullmq';
import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';
import { closeRedis, getRedis } from './config/redis.js';
import { runCalendarSyncJob } from './jobs/calendar-sync/calendar-sync.job.js';
import { replenishDoseWindowsJob } from './jobs/dose-materialization/dose-materialization.job.js';
import { runRetentionCleanupJob } from './jobs/maintenance/retention.job.js';
import { finalizeMissedDoseJob } from './jobs/missed-finalizer/missed-finalizer.job.js';
import { runPredictionsJob } from './jobs/predictions/predictions.job.js';
import { closeQueues, getBullConnection, getQueue, QUEUE_NAMES } from './jobs/queues.js';
import {
  processReminderDelivery,
  reconcileReminders,
} from './jobs/reminders/reminder.jobs.js';
import { runWeeklyInsightsJob } from './jobs/weekly-insights/weekly-insights.job.js';

const workers = [];

export function startWorkers() {
  const connection = getBullConnection();

  const reminderWorker = new Worker(
    QUEUE_NAMES.REMINDERS,
    async (job) => {
      if (job.name === 'reconcile_reminders') {
        return reconcileReminders();
      }
      return processReminderDelivery(job.data);
    },
    { connection, concurrency: 10 },
  );

  const missedWorker = new Worker(
    QUEUE_NAMES.MISSED_FINALIZER,
    async (job) => finalizeMissedDoseJob(job.data ?? {}),
    { connection, concurrency: 2 },
  );

  const materializationWorker = new Worker(
    QUEUE_NAMES.DOSE_MATERIALIZATION,
    async (job) => {
      if (job.name === 'retention_cleanup') {
        return runRetentionCleanupJob(job.data ?? {});
      }
      return replenishDoseWindowsJob(job.data ?? {});
    },
    { connection, concurrency: 2 },
  );

  const calendarWorker = new Worker(
    QUEUE_NAMES.CALENDAR_SYNC,
    async (job) => runCalendarSyncJob(job.data ?? {}),
    { connection, concurrency: 3 },
  );

  const predictionsWorker = new Worker(
    QUEUE_NAMES.PREDICTIONS,
    async (job) => runPredictionsJob(job.data ?? {}),
    { connection, concurrency: 3 },
  );

  const insightsWorker = new Worker(
    QUEUE_NAMES.WEEKLY_INSIGHTS,
    async (job) => runWeeklyInsightsJob(job.data ?? {}),
    { connection, concurrency: 2 },
  );

  for (const worker of [
    reminderWorker,
    missedWorker,
    materializationWorker,
    calendarWorker,
    predictionsWorker,
    insightsWorker,
  ]) {
    worker.on('failed', (job, err) => {
      logger.error(
        {
          queue: worker.name,
          jobId: job?.id,
          attemptsMade: job?.attemptsMade,
          errName: err?.name,
        },
        'BullMQ job failed',
      );
    });
    workers.push(worker);
  }

  return workers;
}

async function registerRecurringSchedules() {
  const missedQueue = getQueue(QUEUE_NAMES.MISSED_FINALIZER);
  await missedQueue.upsertJobScheduler(
    'finalize-missed-every-15m',
    { every: 15 * 60_000 },
    { name: 'finalize_missed_doses', data: { graceMinutes: 60 } },
  );

  const matQueue = getQueue(QUEUE_NAMES.DOSE_MATERIALIZATION);
  await matQueue.upsertJobScheduler(
    'replenish-rolling-window-daily',
    { every: 24 * 3_600_000 },
    { name: 'replenish_rolling_windows', data: { windowDays: 30 } },
  );
  await matQueue.upsertJobScheduler(
    'retention-cleanup-daily',
    { every: 24 * 3_600_000 },
    { name: 'retention_cleanup', data: {} },
  );

  const remQueue = getQueue(QUEUE_NAMES.REMINDERS);
  await remQueue.upsertJobScheduler(
    'reconcile-reminders-daily',
    { every: 24 * 3_600_000 },
    { name: 'reconcile_reminders', data: {} },
  );

  const calQueue = getQueue(QUEUE_NAMES.CALENDAR_SYNC);
  await calQueue.upsertJobScheduler(
    'reconcile-calendar-hourly',
    { every: 3_600_000 },
    { name: 'reconcile_calendars', data: {} },
  );

  const predQueue = getQueue(QUEUE_NAMES.PREDICTIONS);
  await predQueue.upsertJobScheduler(
    'refresh-predictions-6h',
    { every: 6 * 3_600_000 },
    { name: 'refresh_all_predictions', data: {} },
  );
}

async function boot() {
  const redis = getRedis();
  if (redis.status === 'wait') {
    await redis.connect();
  }
  await redis.ping();

  startWorkers();
  await registerRecurringSchedules();
  if (process.env.WORKER_READY_FILE) {
    await writeFile(process.env.WORKER_READY_FILE, 'ready');
  }
  logger.info('MedNex BullMQ worker process started with reminder, finalizer, and materialization workers');
}

async function shutdown(signal) {
  logger.info({ signal }, 'Shutting down BullMQ worker');
  await Promise.allSettled(workers.map((w) => w.close()));
  await Promise.allSettled([closeQueues(), prisma.$disconnect(), closeRedis()]);
  process.exit(0);
}

if (process.env.NODE_ENV !== 'test') {
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  void boot().catch((err) => {
    logger.error({ errName: err instanceof Error ? err.name : 'UnknownError' }, 'Worker startup failed');
    process.exit(1);
  });
}
