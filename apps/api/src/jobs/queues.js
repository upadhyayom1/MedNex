import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { env } from '../config/env.js';

export const QUEUE_NAMES = {
  REMINDERS: 'reminders',
  DOSE_MATERIALIZATION: 'dose-materialization',
  MISSED_FINALIZER: 'missed-finalizer',
  PREDICTIONS: 'predictions',
  WEEKLY_INSIGHTS: 'weekly-insights',
  CALENDAR_SYNC: 'calendar-sync',
};

let queueConnection = null;
const queues = new Map();

export function getBullConnection() {
  if (!queueConnection) {
    queueConnection = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
    });
    queueConnection.on('error', () => {
      // Errors handled by health checks and job callers without exposing credentials.
    });
  }
  return queueConnection;
}

export function getQueue(name) {
  let queue = queues.get(name);
  if (!queue) {
    queue = new Queue(name, {
      connection: getBullConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
        removeOnComplete: 500,
        removeOnFail: false,
      },
    });
    queues.set(name, queue);
  }
  return queue;
}

export function toBullJobId(dedupeKey) {
  return dedupeKey.replaceAll(':', '__');
}

export async function enqueueReminderJob({
  reminderId,
  occurrenceId,
  rangerId,
  scheduleVersion,
  type,
  plannedAt,
  dedupeKey,
}) {
  const queue = getQueue(QUEUE_NAMES.REMINDERS);
  const jobId = toBullJobId(dedupeKey);
  const delay = Math.max(0, new Date(plannedAt).getTime() - Date.now());

  const existing = await queue.getJob(jobId);
  if (existing) {
    const state = await existing.getState();
    if (state === 'delayed' || state === 'waiting') {
      await existing.remove();
    }
  }

  return queue.add(
    `send_${type.toLowerCase()}`,
    {
      reminderId,
      occurrenceId,
      rangerId,
      scheduleVersion,
      type,
      dedupeKey,
    },
    {
      jobId,
      delay,
    },
  );
}

export async function removeReminderJobs(dedupeKeys) {
  if (!dedupeKeys || dedupeKeys.length === 0) {
    return;
  }
  const queue = getQueue(QUEUE_NAMES.REMINDERS);
  await Promise.all(
    dedupeKeys.map(async (key) => {
      const job = await queue.getJob(toBullJobId(key));
      if (job) {
        const state = await job.getState();
        if (state === 'delayed' || state === 'waiting') {
          await job.remove();
        }
      }
    }),
  );
}

export async function getQueuesHealthSummary() {
  const names = Object.values(QUEUE_NAMES);
  const summary = {};
  for (const name of names) {
    const queue = getQueue(name);
    const counts = await queue.getJobCounts('waiting', 'active', 'delayed', 'failed', 'completed');
    summary[name] = counts;
  }
  return summary;
}

export async function closeQueues() {
  await Promise.allSettled([...queues.values()].map((q) => q.close()));
  queues.clear();
  if (queueConnection) {
    const conn = queueConnection;
    queueConnection = null;
    try {
      await conn.quit();
    } catch {
      conn.disconnect();
    }
  }
}
