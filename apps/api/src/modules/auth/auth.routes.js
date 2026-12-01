import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { requireAuth } from '../../common/auth.js';
import { openApiRegistry, successEnvelopeSchema } from '../../common/openapi.js';
import { validate } from '../../common/validation.js';
import { AuthController } from './auth.controller.js';
import {
  AuthTokensResponseSchema,
  forgotPasswordBodySchema,
  loginBodySchema,
  resetPasswordBodySchema,
  refreshBodySchema,
  registerDoctorBodySchema,
  registerRangerBodySchema,
} from './auth.schema.js';

export const authRouter = Router();
const controller = new AuthController();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts. Please try again later.',
      },
      requestId: req.requestId,
    });
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/auth/register',
  tags: ['Auth'],
  summary: 'Register a new Ranger account',
  request: {
    body: { content: { 'application/json': { schema: registerRangerBodySchema } } },
  },
  responses: {
    201: {
      description: 'Ranger account created',
      content: { 'application/json': { schema: successEnvelopeSchema(AuthTokensResponseSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/auth/register-doctor',
  tags: ['Auth'],
  summary: 'Register an unverified Doctor account pending admin verification',
  request: {
    body: { content: { 'application/json': { schema: registerDoctorBodySchema } } },
  },
  responses: {
    201: {
      description: 'Doctor account created in UNVERIFIED status',
      content: { 'application/json': { schema: successEnvelopeSchema(AuthTokensResponseSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/auth/login',
  tags: ['Auth'],
  summary: 'Authenticate with email and password',
  request: {
    body: { content: { 'application/json': { schema: loginBodySchema } } },
  },
  responses: {
    200: {
      description: 'Authenticated session and tokens',
      content: { 'application/json': { schema: successEnvelopeSchema(AuthTokensResponseSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/auth/refresh',
  tags: ['Auth'],
  summary: 'Rotate refresh token and issue a new token pair',
  request: {
    body: { content: { 'application/json': { schema: refreshBodySchema } } },
  },
  responses: {
    200: {
      description: 'Rotated token pair',
      content: { 'application/json': { schema: successEnvelopeSchema(AuthTokensResponseSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/auth/logout',
  tags: ['Auth'],
  summary: 'Revoke current session',
  security: [{ BearerAuth: [] }],
  responses: {
    200: {
      description: 'Session logged out',
      content: {
        'application/json': {
          schema: successEnvelopeSchema(z.object({ loggedOut: z.literal(true) })),
        },
      },
    },
  },
});

authRouter.post('/register', authLimiter, validate({ body: registerRangerBodySchema }), controller.register);
authRouter.post(
  '/register-doctor',
  authLimiter,
  validate({ body: registerDoctorBodySchema }),
  controller.registerDoctor,
);
authRouter.post('/login', authLimiter, validate({ body: loginBodySchema }), controller.login);
authRouter.post('/refresh', validate({ body: refreshBodySchema }), controller.refresh);
openApiRegistry.registerPath({
  method: 'post',
  path: '/auth/forgot-password',
  tags: ['Auth'],
  summary: 'Request account recovery instructions',
  request: { body: { content: { 'application/json': { schema: forgotPasswordBodySchema } } } },
  responses: { 202: { description: 'Recovery request accepted' } },
});
openApiRegistry.registerPath({
  method: 'post',
  path: '/auth/reset-password',
  tags: ['Auth'],
  summary: 'Replace a password using a one-time recovery token',
  request: { body: { content: { 'application/json': { schema: resetPasswordBodySchema } } } },
  responses: { 200: { description: 'Password reset and prior sessions revoked' } },
});

authRouter.post('/forgot-password', authLimiter, validate({ body: forgotPasswordBodySchema }), controller.forgotPassword);
authRouter.post('/reset-password', authLimiter, validate({ body: resetPasswordBodySchema }), controller.resetPassword);
authRouter.post('/logout', requireAuth, controller.logout);
