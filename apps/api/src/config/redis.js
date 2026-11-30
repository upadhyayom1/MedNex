import { Redis } from 'ioredis';
import { env } from './env.js';

let sharedRedis = null;

export function getRedis() {
  if (!sharedRedis) {
    sharedRedis = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: true,
    });
    sharedRedis.on('error', () => {
      // Errors are surfaced via health checks and caller operations without leaking URLs.
    });
  }
  return sharedRedis;
}

export async function checkRedisHealth() {
  const start = Date.now();
  try {
    const client = getRedis();
    if (client.status === 'wait') {
      await client.connect();
    }
    const pong = await client.ping();
    return { ok: pong === 'PONG', latencyMs: Date.now() - start };
  } catch {
    return { ok: false, latencyMs: Date.now() - start };
  }
}

export async function closeRedis() {
  if (sharedRedis) {
    const client = sharedRedis;
    sharedRedis = null;
    try {
      await client.quit();
    } catch {
      client.disconnect();
    }
  }
}
