import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { env } from '../../config/env.js';
import { requireAuth } from '../../common/auth.js';
import {
  openApiRegistry,
  pagedEnvelopeSchema,
  successEnvelopeSchema,
} from '../../common/openapi.js';
import { requireRole } from '../../common/rbac.js';
import { validate } from '../../common/validation.js';
import { AssistantController } from './assistant.controller.js';
import {
  AssistantConversationSchema,
  AssistantMessageSchema,
  conversationIdParamsSchema,
  createConversationBodySchema,
  listConversationsQuerySchema,
  listMessagesQuerySchema,
  sendMessageBodySchema,
} from './assistant.schema.js';

export const assistantRouter = Router();
const controller = new AssistantController();

const assistantLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: { code: 'RATE_LIMITED', message: 'Too many assistant requests.' },
      requestId: req.requestId,
    });
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/assistant/conversations',
  tags: ['Assistant'],
  summary: 'Create a Ranger-owned AI health assistant conversation with consent & retention settings',
  security: [{ BearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: createConversationBodySchema } } },
  },
  responses: {
    201: {
      description: 'Conversation created',
      content: { 'application/json': { schema: successEnvelopeSchema(AssistantConversationSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/assistant/conversations',
  tags: ['Assistant'],
  summary: 'List Ranger conversations',
  security: [{ BearerAuth: [] }],
  request: { query: listConversationsQuerySchema },
  responses: {
    200: {
      description: 'Paginated conversations',
      content: { 'application/json': { schema: pagedEnvelopeSchema(AssistantConversationSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'get',
  path: '/assistant/conversations/{id}/messages',
  tags: ['Assistant'],
  summary: 'List messages in a Ranger-owned conversation',
  security: [{ BearerAuth: [] }],
  request: {
    params: conversationIdParamsSchema,
    query: listMessagesQuerySchema,
  },
  responses: {
    200: {
      description: 'Paginated messages',
      content: { 'application/json': { schema: pagedEnvelopeSchema(AssistantMessageSchema) } },
    },
  },
});

openApiRegistry.registerPath({
  method: 'post',
  path: '/assistant/conversations/{id}/messages',
  tags: ['Assistant'],
  summary: 'Send a message and get safety-checked assistant response',
  security: [{ BearerAuth: [] }],
  request: {
    params: conversationIdParamsSchema,
    body: { content: { 'application/json': { schema: sendMessageBodySchema } } },
  },
  responses: { 201: { description: 'User and assistant messages recorded' } },
});

openApiRegistry.registerPath({
  method: 'delete',
  path: '/assistant/conversations/{id}',
  tags: ['Assistant'],
  summary: 'Delete conversation and enforce retention removal',
  security: [{ BearerAuth: [] }],
  request: { params: conversationIdParamsSchema },
  responses: { 200: { description: 'Conversation deleted' } },
});

assistantRouter.use(requireAuth, requireRole('RANGER'));

assistantRouter.post(
  '/conversations',
  validate({ body: createConversationBodySchema }),
  controller.createConversation,
);
assistantRouter.get(
  '/conversations',
  validate({ query: listConversationsQuerySchema }),
  controller.listConversations,
);
assistantRouter.get(
  '/conversations/:id/messages',
  validate({ params: conversationIdParamsSchema, query: listMessagesQuerySchema }),
  controller.listMessages,
);
assistantRouter.post(
  '/conversations/:id/messages',
  assistantLimiter,
  validate({ params: conversationIdParamsSchema, body: sendMessageBodySchema }),
  controller.sendMessage,
);
assistantRouter.delete(
  '/conversations/:id',
  validate({ params: conversationIdParamsSchema }),
  controller.deleteConversation,
);
