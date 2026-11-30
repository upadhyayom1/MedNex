import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi.js';
import { paginationQuerySchema } from '../../common/pagination.js';

export const conversationIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const createConversationBodySchema = z.object({
  title: z.string().trim().max(120).optional(),
  retentionDays: z.number().int().min(1).max(90).default(30),
  consentSettings: z
    .object({
      includeCapsules: z.boolean().default(true),
      includeAdherence: z.boolean().default(true),
      includeSymptoms: z.boolean().default(false),
    })
    .default({ includeCapsules: true, includeAdherence: true, includeSymptoms: false }),
});

export const sendMessageBodySchema = z.object({
  content: z.string().trim().min(1).max(1500),
});

export const listConversationsQuerySchema = paginationQuerySchema;
export const listMessagesQuerySchema = paginationQuerySchema;

export const AssistantConversationSchema = z.object({
  id: z.string().uuid(),
  rangerId: z.string().uuid(),
  title: z.string().nullable(),
  consentSettings: z.record(z.string(), z.unknown()),
  retentionDays: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const AssistantMessageSchema = z.object({
  id: z.string().uuid(),
  conversationId: z.string().uuid(),
  role: z.enum(['USER', 'ASSISTANT']),
  content: z.string(),
  safetyCategory: z.string().nullable(),
  suggestedActions: z.array(z.string()).nullable(),
  modelVersion: z.string().nullable(),
  createdAt: z.string(),
});

openApiRegistry.register('AssistantConversation', AssistantConversationSchema);
openApiRegistry.register('AssistantMessage', AssistantMessageSchema);
