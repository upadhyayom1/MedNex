import '../helpers/test-env.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { IntelligenceClient } from '../../src/integrations/intelligence/intelligence.client.js';

describe('Contract: Express <-> FastAPI internal intelligence schemas', () => {
  const examplesPath = path.resolve(
    process.cwd(),
    '../../packages/contracts/v1/internal-intelligence.examples.json',
  );
  const contract = JSON.parse(fs.readFileSync(examplesPath, 'utf8'));

  it('validates all 8 internal contract fixtures and forwards service auth + request ID headers', async () => {
    const observedHeaders = [];
    const client = new IntelligenceClient({
      serviceToken: 'contract-secret-token-1234',
      fetchImpl: async (url, init) => {
        observedHeaders.push({ url, headers: init.headers });
        const pathname = new URL(url).pathname;
        const match = Object.values(contract.endpoints).find((e) => e.path === pathname);
        return {
          ok: Boolean(match),
          async json() {
            return match.responseExample;
          },
        };
      },
    });

    const pred = await client.predictMissedDoseBatch({
      requestId: contract.endpoints.predictionsBatch.requestExample.requestId,
      asOf: new Date(contract.endpoints.predictionsBatch.requestExample.asOf),
      occurrences: contract.endpoints.predictionsBatch.requestExample.occurrences,
    });
    expect(pred.results).toHaveLength(1);
    expect(pred.results[0].riskBand).toBe('MODERATE');

    const sym = await client.assessSymptoms({
      requestId: contract.endpoints.symptomsAssess.requestExample.requestId,
      assessmentId: contract.endpoints.symptomsAssess.requestExample.assessmentId,
      ageBand: '18_34',
      entries: [
        {
          ...contract.endpoints.symptomsAssess.requestExample.entries[0],
          startedAt: new Date(contract.endpoints.symptomsAssess.requestExample.entries[0].startedAt),
          endedAt: null,
        },
      ],
    });
    expect(sym.urgency).toBe('ROUTINE');

    const chat = await client.respondAssistant({
      ...contract.endpoints.assistantRespond.requestExample,
      priorTurns: [],
    });
    expect(chat.modelVersion).toBe(contract.endpoints.assistantRespond.responseExample.meta.modelVersion);
    expect(chat.safetyCategory).toBe('MEDICATION');

    const weekly = await client.generateWeeklyInsight({
      requestId: contract.endpoints.insightsWeekly.requestExample.requestId,
      payload: contract.endpoints.insightsWeekly.requestExample,
    });
    expect(weekly.urgentFlag).toBe(false);

    const symRisk = await client.getSymptomRisk({
      requestId: contract.endpoints.insightsSymptomRisk.requestExample.requestId,
      payload: contract.endpoints.insightsSymptomRisk.requestExample,
    });
    expect(symRisk.urgency).toBe('ROUTINE');

    const tips = await client.getRoutineTips({
      requestId: contract.endpoints.insightsRoutineTips.requestExample.requestId,
      payload: contract.endpoints.insightsRoutineTips.requestExample,
    });
    expect(tips.tips).toHaveLength(1);

    const cap = await client.explainCapsule({
      requestId: contract.endpoints.capsulesExplain.requestExample.requestId,
      capsule: contract.endpoints.capsulesExplain.requestExample.capsule,
    });
    expect(cap.source).toBe('INTELLIGENCE');

    const ready = await client.checkReadiness('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
    expect(ready.data.status).toBe('ready');

    for (const call of observedHeaders) {
      expect(call.headers['x-service-token']).toBe('contract-secret-token-1234');
      expect(call.headers['x-request-id']).toBeTypeOf('string');
    }
  });

  it('handles negative FastAPI responses safely (bad schema, HTTP 503, and timeout)', async () => {
    const badSchemaClient = new IntelligenceClient({
      fetchImpl: async () => ({
        ok: true,
        async json() {
          return { invalid: 'shape' };
        },
      }),
    });
    expect(
      await badSchemaClient.predictMissedDoseBatch({
        requestId: 'req-1',
        asOf: new Date(),
        occurrences: [],
      }),
    ).toBeNull();

    const unavailableClient = new IntelligenceClient({
      fetchImpl: async () => ({ ok: false, status: 503 }),
    });
    expect(
      await unavailableClient.respondAssistant({
        requestId: 'req-2',
        conversationId: 'conv-1',
        question: 'Hello',
        priorTurns: [],
        consentedContext: {},
      }),
    ).toBeNull();

    const timeoutClient = new IntelligenceClient({
      timeoutMs: 10,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
    });
    expect(await timeoutClient.checkReadiness('req-3')).toBeNull();
  });
});
