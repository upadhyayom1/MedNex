import { prisma } from '../config/prisma.js';
import { sha256 } from './crypto.js';
import { AppError } from './errors.js';

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

function canonicalRequestHash(req) {
  const payload = JSON.stringify({
    method: req.method,
    path: req.baseUrl + req.path,
    params: req.params,
    body: req.body ?? null,
  });
  return sha256(payload);
}

/**
 * Enforces optional or required Idempotency-Key replay protection on write endpoints.
 * Persists the response before flushing HTTP output so immediate replays never race.
 */
export function idempotencyMiddleware(options = {}) {
  return async (req, res, next) => {
    const key = req.header('idempotency-key')?.trim();
    if (!key) {
      if (options.required) {
        throw AppError.badRequest('Idempotency-Key header is required');
      }
      next();
      return;
    }

    if (key.length > 128) {
      throw AppError.badRequest('Idempotency-Key must be at most 128 characters');
    }

    if (!req.auth) {
      throw AppError.unauthorized();
    }

    const actorUserId = req.auth.userId;
    const route = `${req.method}:${req.baseUrl}${req.route?.path ?? req.path}`;
    const requestHash = canonicalRequestHash(req);
    const now = new Date();

    const existing = await prisma.idempotencyRecord.findUnique({
      where: {
        idempotencyKey_actorUserId_route: {
          idempotencyKey: key,
          actorUserId,
          route,
        },
      },
    });

    if (existing && existing.expiresAt > now) {
      if (existing.requestHash !== requestHash) {
        throw AppError.conflict('Idempotency-Key already used with a different request payload');
      }
      res.status(existing.statusCode).json(existing.responseBody);
      return;
    }

    if (existing && existing.expiresAt <= now) {
      await prisma.idempotencyRecord.delete({ where: { id: existing.id } });
    }

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        void prisma.idempotencyRecord
          .upsert({
            where: {
              idempotencyKey_actorUserId_route: {
                idempotencyKey: key,
                actorUserId,
                route,
              },
            },
            update: {
              requestHash,
              statusCode: res.statusCode,
              responseBody: body,
              expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
            },
            create: {
              idempotencyKey: key,
              actorUserId,
              route,
              requestHash,
              statusCode: res.statusCode,
              responseBody: body,
              expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
            },
          })
          .then(
            () => originalJson(body),
            () => originalJson(body),
          );
        return res;
      }
      return originalJson(body);
    };

    next();
  };
}
