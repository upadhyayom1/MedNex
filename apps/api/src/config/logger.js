import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-service-token"]',
      '*.password',
      '*.passwordHash',
      '*.accessToken',
      '*.refreshToken',
      '*.token',
      '*.secret',
      '*.encryptedRefreshToken',
      '*.encryptedPayload',
      '*.notes',
      '*.symptomProse',
      '*.prompt',
      '*.content',
      'DATABASE_URL',
      'DIRECT_URL',
      'REDIS_URL',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: 'mednex-api',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});
