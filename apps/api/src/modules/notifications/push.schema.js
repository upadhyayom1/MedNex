import { z } from 'zod';
import { openApiRegistry } from '../../common/openapi.js';

export const pushSubscriptionIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const subscribePushBodySchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(10).max(512),
    auth: z.string().min(6).max(256),
  }),
  browserMeta: z
    .object({
      userAgent: z.string().max(300).optional(),
      platform: z.string().max(100).optional(),
      deviceLabel: z.string().max(100).optional(),
    })
    .optional(),
});

export const PushSubscriptionSafeSchema = z.object({
  id: z.string().uuid(),
  browserMeta: z.record(z.string(), z.unknown()).nullable(),
  active: z.boolean(),
  createdAt: z.string(),
  lastUsedAt: z.string().nullable(),
});

openApiRegistry.register('PushSubscription', PushSubscriptionSafeSchema);
