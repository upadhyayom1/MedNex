import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
  extendZodWithOpenApi,
} from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

extendZodWithOpenApi(z);

export const openApiRegistry = new OpenAPIRegistry();

openApiRegistry.registerComponent('securitySchemes', 'BearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
});

export const ErrorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
  }),
  requestId: z.string().uuid(),
});

openApiRegistry.register('ErrorEnvelope', ErrorEnvelopeSchema);

export function successEnvelopeSchema(dataSchema) {
  return z.object({
    data: dataSchema,
    meta: z.object({
      requestId: z.string().uuid(),
    }),
  });
}

export function pagedEnvelopeSchema(itemSchema) {
  return z.object({
    data: z.array(itemSchema),
    meta: z.object({
      requestId: z.string().uuid(),
      nextCursor: z.string().nullable(),
    }),
  });
}

export function generateOpenApiDocument() {
  const generator = new OpenApiGeneratorV31(openApiRegistry.definitions);
  return generator.generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'Ranger Med-Core API',
      version: '1.0.0',
      description: 'Public Express backend API for Ranger Med-Core (/api/v1).',
    },
    servers: [{ url: '/api/v1', description: 'API v1' }],
  });
}
