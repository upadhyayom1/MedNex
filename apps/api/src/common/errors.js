import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';

export class AppError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static badRequest(message, details) {
    return new AppError(400, 'BAD_REQUEST', message, details);
  }

  static validation(message, details) {
    return new AppError(400, 'VALIDATION_ERROR', message, details);
  }

  static unauthorized(message = 'Authentication required') {
    return new AppError(401, 'UNAUTHORIZED', message);
  }

  static forbidden(message = 'Forbidden') {
    return new AppError(403, 'FORBIDDEN', message);
  }

  static notFound(message = 'Resource not found') {
    return new AppError(404, 'NOT_FOUND', message);
  }

  static conflict(message, details) {
    return new AppError(409, 'CONFLICT', message, details);
  }

  static unprocessable(message, details) {
    return new AppError(422, 'UNPROCESSABLE_ENTITY', message, details);
  }

  static rateLimited(message = 'Too many requests') {
    return new AppError(429, 'RATE_LIMITED', message);
  }

  static integrationUnavailable(message = 'Upstream integration unavailable', statusCode = 503) {
    return new AppError(statusCode, 'INTEGRATION_UNAVAILABLE', message);
  }
}

const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/;

export function requestIdMiddleware(req, res, next) {
  const incoming = req.header('x-request-id');
  const requestId = incoming && SAFE_REQUEST_ID_RE.test(incoming) ? incoming : crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

export function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} not found`,
    },
    requestId: req.requestId,
  });
}

export function errorHandlerMiddleware(err, req, res, _next) {
  const requestId = req.requestId ?? crypto.randomUUID();

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      if (
    err instanceof Prisma.PrismaClientUnknownRequestError &&
    typeof err.message === 'string' &&
    (err.message.includes('23P01') || err.message.includes('appointments_no_doctor_overlap'))
  ) {
    res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'Schedule conflict with an existing active booking',
      },
      requestId,
    });
    return;
  }

  logger.error({ requestId, code: err.code, statusCode: err.statusCode }, err.message);
    }
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
      requestId,
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request input',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
      requestId,
    });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && err.status === 400) {
    res.status(400).json({
      error: {
        code: 'BAD_REQUEST',
        message: 'Malformed JSON body',
      },
      requestId,
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'Resource conflict',
        },
        requestId,
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'Resource not found',
        },
        requestId,
      });
      return;
    }
    if (err.code === 'P2004' || (typeof err.message === 'string' && err.message.includes('23P01'))) {
      res.status(409).json({
        error: {
          code: 'CONFLICT',
          message: 'Schedule conflict with an existing active booking',
        },
        requestId,
      });
      return;
    }
  }

  if (
    err instanceof Prisma.PrismaClientUnknownRequestError &&
    typeof err.message === 'string' &&
    (err.message.includes('23P01') || err.message.includes('appointments_no_doctor_overlap'))
  ) {
    res.status(409).json({
      error: {
        code: 'CONFLICT',
        message: 'Schedule conflict with an existing active booking',
      },
      requestId,
    });
    return;
  }

  logger.error(
    {
      requestId,
      errName: err instanceof Error ? err.name : 'UnknownError',
    },
    'Unhandled server error',
  );

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    },
    requestId,
  });
}
