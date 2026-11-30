import { z } from 'zod';
import { env } from '../../config/env.js';

const capsuleExplainResponseSchema = z.object({
  data: z.object({
    plainLanguageExplanation: z.string(),
    routineTips: z.array(z.string()).default([]),
    knownFacts: z.array(z.string()).default([]),
    unknownFactsWarning: z.string(),
  }),
  meta: z.object({
    requestId: z.string(),
    serviceVersion: z.string().optional(),
    modelVersion: z.string().optional(),
    promptVersion: z.string().optional(),
  }),
});

export class IntelligenceClient {
  constructor(options = {}) {
    this.baseUrl = options.baseUrl ?? env.INTELLIGENCE_BASE_URL;
    this.serviceToken = options.serviceToken ?? env.INTELLIGENCE_SERVICE_TOKEN;
    this.timeoutMs = options.timeoutMs ?? env.INTELLIGENCE_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  async explainCapsule({ requestId, capsule }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(`${this.baseUrl}/internal/v1/capsules/explain`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-service-token': this.serviceToken,
          'x-request-id': requestId,
        },
        body: JSON.stringify({
          requestId,
          capsule: {
            id: capsule.id,
            name: capsule.name,
            strength: capsule.strength,
            unit: capsule.unit,
            dosageInstructions: capsule.dosageInstructions,
            route: capsule.route,
          },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        return null;
      }

      const json = await response.json();
      const parsed = capsuleExplainResponseSchema.safeParse(json);
      if (!parsed.success) {
        return null;
      }

      return {
        source: 'INTELLIGENCE',
        version: parsed.data.meta.promptVersion ?? parsed.data.meta.modelVersion ?? 'v1',
        ...parsed.data.data,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
