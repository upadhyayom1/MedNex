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

const symptomAssessResponseSchema = z.object({
  data: z.object({
    urgency: z.enum(['EMERGENCY', 'URGENT', 'ROUTINE', 'SELF_CARE', 'UNCERTAIN']),
    possibleExplanations: z
      .array(
        z.object({
          label: z.string(),
          note: z.string().optional(),
        }),
      )
      .default([]),
    guidance: z.string(),
    ruleHits: z.array(z.string()).default([]),
    disclaimer: z.string(),
    seekCareWithin: z.string().nullable().optional(),
  }),
  meta: z.object({
    requestId: z.string(),
    rulesetVersion: z.string().optional(),
    modelVersion: z.string().optional(),
  }),
});

export class IntelligenceClient {
  constructor(options = {}) {
    this.baseUrl = options.baseUrl ?? env.INTELLIGENCE_BASE_URL;
    this.serviceToken = options.serviceToken ?? env.INTELLIGENCE_SERVICE_TOKEN;
    this.timeoutMs = options.timeoutMs ?? env.INTELLIGENCE_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  async postInternal(path, requestId, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-service-token': this.serviceToken,
          'x-request-id': requestId,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        return null;
      }

      return await response.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async explainCapsule({ requestId, capsule }) {
    const json = await this.postInternal('/internal/v1/capsules/explain', requestId, {
      requestId,
      capsule: {
        id: capsule.id,
        name: capsule.name,
        strength: capsule.strength,
        unit: capsule.unit,
        dosageInstructions: capsule.dosageInstructions,
        route: capsule.route,
      },
    });
    if (!json) return null;

    const parsed = capsuleExplainResponseSchema.safeParse(json);
    if (!parsed.success) return null;

    return {
      source: 'INTELLIGENCE',
      version: parsed.data.meta.promptVersion ?? parsed.data.meta.modelVersion ?? 'v1',
      ...parsed.data.data,
    };
  }

  async assessSymptoms({ requestId, assessmentId, ageBand = null, entries }) {
    const json = await this.postInternal('/internal/v1/symptoms/assess', requestId, {
      requestId,
      assessmentId,
      ageBand,
      entries: entries.map((e) => ({
        id: e.id,
        symptomName: e.symptomName,
        symptomCode: e.symptomCode,
        severity: e.severity,
        startedAt: e.startedAt.toISOString(),
        endedAt: e.endedAt ? e.endedAt.toISOString() : null,
        measuredValues: e.measuredValues ?? null,
      })),
    });
    if (!json) return null;

    const parsed = symptomAssessResponseSchema.safeParse(json);
    if (!parsed.success) return null;

    return {
      modelVersion:
        parsed.data.meta.rulesetVersion ?? parsed.data.meta.modelVersion ?? 'intelligence-v1',
      ...parsed.data.data,
    };
  }
}
