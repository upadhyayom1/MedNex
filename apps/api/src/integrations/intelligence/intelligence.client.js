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

const predictionBatchResponseSchema = z.object({
  data: z.object({
    results: z.array(
      z.object({
        occurrenceId: z.string().uuid(),
        missProbability: z.number().min(0).max(1),
        riskBand: z.enum(['LOW', 'MODERATE', 'HIGH', 'INSUFFICIENT_DATA']),
        factors: z
          .array(
            z.object({
              code: z.string(),
              description: z.string(),
            }),
          )
          .default([]),
        predictionSource: z.enum(['MODEL', 'BASELINE']).default('MODEL'),
        modelVersion: z.string().optional(),
        featureSchemaVersion: z.string().optional(),
        generatedAt: z.string().optional(),
        expiresAt: z.string().optional(),
      }),
    ),
  }),
  meta: z.object({
    requestId: z.string(),
    modelVersion: z.string().optional(),
  }),
});

const assistantRespondResponseSchema = z.object({
  data: z.object({
    answer: z.string(),
    safetyCategory: z.enum(['GENERAL', 'MEDICATION', 'SYMPTOM', 'URGENT', 'UNSUPPORTED']),
    suggestedActions: z.array(z.string()).default([]),
    disclaimerRequired: z.boolean().default(true),
  }),
  meta: z.object({
    requestId: z.string(),
    modelVersion: z.string().optional(),
    promptVersion: z.string().optional(),
  }),
});

const weeklyInsightResponseSchema = z.object({
  data: z.object({
    summary: z.string(),
    highlights: z.array(z.string()).default([]),
    symptomObservations: z.array(z.string()).default([]),
    tips: z.array(z.string()).default([]),
    urgentFlag: z.boolean().default(false),
  }),
  meta: z.object({
    requestId: z.string(),
    modelVersion: z.string().optional(),
    promptVersion: z.string().optional(),
  }),
});

const symptomRiskResponseSchema = z.object({
  data: z.object({
    observations: z.array(z.string()).default([]),
    urgency: z.enum(['EMERGENCY', 'URGENT', 'ROUTINE', 'SELF_CARE', 'UNCERTAIN']),
    uncertainty: z.string(),
  }),
  meta: z.object({
    requestId: z.string(),
    promptVersion: z.string().optional(),
    modelVersion: z.string().optional(),
  }),
});

const routineTipsResponseSchema = z.object({
  data: z.object({
    tips: z.array(z.string()).default([]),
  }),
  meta: z.object({
    requestId: z.string(),
    promptVersion: z.string().optional(),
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

  async requestInternal(method, path, requestId, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers: {
          'x-service-token': this.serviceToken,
          'x-request-id': requestId,
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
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

  async postInternal(path, requestId, body) {
    return this.requestInternal('POST', path, requestId, body);
  }

  async checkReadiness(requestId) {
    return this.requestInternal('GET', '/internal/v1/health/ready', requestId);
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

  async predictMissedDoseBatch({ requestId, asOf, occurrences }) {
    const json = await this.postInternal('/internal/v1/predictions/missed-dose/batch', requestId, {
      requestId,
      asOf: asOf.toISOString(),
      occurrences,
    });
    if (!json) return null;

    const parsed = predictionBatchResponseSchema.safeParse(json);
    if (!parsed.success) return null;

    return {
      modelVersion: parsed.data.meta.modelVersion ?? 'intelligence-ml-v1',
      results: parsed.data.data.results,
    };
  }

  async respondAssistant({ requestId, conversationId, question, priorTurns, consentedContext }) {
    const json = await this.postInternal('/internal/v1/assistant/respond', requestId, {
      requestId,
      conversationId,
      question,
      priorTurns,
      consentedContext,
    });
    if (!json) return null;

    const parsed = assistantRespondResponseSchema.safeParse(json);
    if (!parsed.success) return null;

    return {
      modelVersion:
        parsed.data.meta.promptVersion ?? parsed.data.meta.modelVersion ?? 'assistant-v1',
      ...parsed.data.data,
    };
  }

  async generateWeeklyInsight({ requestId, payload }) {
    const json = await this.postInternal('/internal/v1/insights/weekly', requestId, {
      requestId,
      ...payload,
    });
    if (!json) return null;

    const parsed = weeklyInsightResponseSchema.safeParse(json);
    if (!parsed.success) return null;

    return {
      modelVersion: parsed.data.meta.modelVersion ?? 'insights-v1',
      generatorVersion: parsed.data.meta.promptVersion ?? 'weekly-v1',
      ...parsed.data.data,
    };
  }

  async getSymptomRisk({ requestId, payload }) {
    const json = await this.postInternal('/internal/v1/insights/symptom-risk', requestId, {
      requestId,
      ...payload,
    });
    if (!json) return null;

    const parsed = symptomRiskResponseSchema.safeParse(json);
    if (!parsed.success) return null;

    return {
      version: parsed.data.meta.promptVersion ?? parsed.data.meta.modelVersion ?? 'symptom-risk-v1',
      ...parsed.data.data,
    };
  }

  async getRoutineTips({ requestId, payload }) {
    const json = await this.postInternal('/internal/v1/insights/routine-tips', requestId, {
      requestId,
      ...payload,
    });
    if (!json) return null;

    const parsed = routineTipsResponseSchema.safeParse(json);
    if (!parsed.success) return null;

    return {
      version: parsed.data.meta.promptVersion ?? parsed.data.meta.modelVersion ?? 'routine-tips-v1',
      ...parsed.data.data,
    };
  }
}
