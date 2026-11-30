import '../helpers/test-env.js';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { closeRedis } from '../../src/config/redis.js';
import { closeQueues } from '../../src/jobs/queues.js';
import { AssistantService } from '../../src/modules/assistant/assistant.service.js';
import { InsightService } from '../../src/modules/insights/insights.service.js';
import { PredictionService } from '../../src/modules/predictions/predictions.service.js';
import { resetTestDatabase } from '../helpers/test-env.js';

describe('Module G, H & F: Predictions, Early Alerts, AI Assistant & Weekly Insights', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await closeQueues();
    await prisma.$disconnect();
    await closeRedis();
  });

  async function registerRanger() {
    const res = await request(app).post('/api/v1/auth/register').send({
      email: 'ranger-ai@mednex.local',
      password: 'Password123!',
      displayName: 'AI Ranger',
      timezone: 'UTC',
    });
    return {
      userId: res.body.data.user.id,
      token: res.body.data.tokens.accessToken,
    };
  }

  it('computes baseline missed-dose predictions, queues deduped early alerts, and serves prediction endpoints', async () => {
    const { userId, token } = await registerRanger();
    const now = new Date();
    const dueSoon = new Date(now.getTime() + 90 * 60_000); // 90 mins ahead (inside 30..240m window)
    const hh = String(dueSoon.getUTCHours()).padStart(2, '0');
    const mm = String(dueSoon.getUTCMinutes()).padStart(2, '0');

    const capRes = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'SecretCapsuleName',
        strength: '25',
        unit: 'mg',
        dosageInstructions: 'Daily',
        startDate: now.toISOString().slice(0, 10),
        schedule: { localTimes: [`${hh}:${mm}`], recurrenceType: 'DAILY' },
      });
    const capsuleId = capRes.body.data.id;
    const scheduleId = capRes.body.data.activeSchedule.id;

    // Ensure an occurrence at dueSoon exists
    const upcomingOcc = await prisma.doseOccurrence.findFirst({
      where: { capsuleId, status: 'SCHEDULED', dueAt: { gt: now } },
      orderBy: { dueAt: 'asc' },
    });

    // Seed 4 historical MISSED doses at similar time so baseline flags HIGH risk
    for (let d = 1; d <= 4; d += 1) {
      const pastDue = new Date(upcomingOcc.dueAt.getTime() - d * 86_400_000);
      await prisma.doseOccurrence.create({
        data: {
          capsuleId,
          scheduleId,
          rangerId: userId,
          scheduleVersion: 1,
          dueAt: pastDue,
          localDate: pastDue.toISOString().slice(0, 10),
          status: 'MISSED',
          finalizedAt: pastDue,
        },
      });
    }

    const predService = new PredictionService();
    const run1 = await predService.refreshForRanger(userId, { asOf: now });
    expect(run1.source).toBe('BASELINE');
    expect(run1.processed).toBeGreaterThanOrEqual(1);
    expect(run1.earlyAlertsQueued).toBe(1);

    // Re-running does NOT duplicate HIGH_RISK_EARLY reminder
    const run2 = await predService.refreshForRanger(userId, { asOf: now });
    expect(run2.earlyAlertsQueued).toBe(0);

    // Feature snapshot excludes medication name/prose
    const storedPred = await prisma.predictionResult.findFirst({
      where: { occurrenceId: upcomingOcc.id },
      orderBy: { predictedAt: 'desc' },
    });
    expect(storedPred.riskBand).toBe('HIGH');
    expect(JSON.stringify(storedPred.featureSnapshot)).not.toContain('SecretCapsuleName');

    // Endpoints
    const listRes = await request(app)
      .get('/api/v1/predictions/upcoming?riskBand=HIGH')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(1);

    const oneRes = await request(app)
      .get(`/api/v1/predictions/${upcomingOcc.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(oneRes.status).toBe(200);
    expect(oneRes.body.data.available).toBe(true);
    expect(oneRes.body.data.prediction.riskBand).toBe('HIGH');

    const refreshRes = await request(app)
      .post('/api/v1/predictions/refresh')
      .set('Authorization', `Bearer ${token}`);
    expect(refreshRes.status).toBe(202);
    expect(refreshRes.body.data.accepted).toBe(true);
  });

  it('handles AI assistant consent, urgent precheck offline, unsafe output filtering, and deletion', async () => {
    const { userId, token } = await registerRanger();

    await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'ConsentedMed',
        strength: '10',
        unit: 'mg',
        dosageInstructions: 'Daily',
        startDate: new Date().toISOString().slice(0, 10),
        schedule: { localTimes: ['09:00'], recurrenceType: 'DAILY' },
      });

    const convRes = await request(app)
      .post('/api/v1/assistant/conversations')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Routine Check',
        retentionDays: 14,
        consentSettings: { includeCapsules: true, includeAdherence: true, includeSymptoms: false },
      });
    expect(convRes.status).toBe(201);
    const convId = convRes.body.data.id;

    // 1) Urgent message returns urgent care direction even when FastAPI is offline
    const urgentMsg = await request(app)
      .post(`/api/v1/assistant/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'I have chest pain right now' });
    expect(urgentMsg.status).toBe(201);
    expect(urgentMsg.body.data.assistantMessage.safetyCategory).toBe('URGENT');

    // 2) Normal message with FastAPI offline returns safe fallback
    const fallbackMsg = await request(app)
      .post(`/api/v1/assistant/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'Any tips for remembering my morning dose?' });
    expect(fallbackMsg.status).toBe(201);
    expect(fallbackMsg.body.data.assistantMessage.modelVersion).toBe('assistant-fallback-v1');

    // 3) Mocked FastAPI returning unsafe dose-change advice gets filtered by postcheck
    let capturedContext = null;
    const unsafeMockAssistant = new AssistantService({
      async respondAssistant({ consentedContext }) {
        capturedContext = consentedContext;
        return {
          answer: 'You should double your dose tomorrow.',
          safetyCategory: 'MEDICATION',
          suggestedActions: [],
          modelVersion: 'mock-llm-v1',
        };
      },
    });
    const filtered = await unsafeMockAssistant.respond(userId, convId, 'What if I missed yesterday?', 'req-1');
    expect(filtered.assistantMessage.safetyCategory).toBe('UNSUPPORTED');
    expect(filtered.assistantMessage.content).not.toContain('double your dose');
    expect(capturedContext.capsules).toHaveLength(1);
    expect(capturedContext.recentSymptoms).toBeUndefined();

    // List & delete conversation
    const msgsRes = await request(app)
      .get(`/api/v1/assistant/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${token}`);
    expect(msgsRes.status).toBe(200);
    expect(msgsRes.body.data.length).toBe(6);

    const delRes = await request(app)
      .delete(`/api/v1/assistant/conversations/${convId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(200);

    const listAfterDel = await request(app)
      .get('/api/v1/assistant/conversations')
      .set('Authorization', `Bearer ${token}`);
    expect(listAfterDel.body.data).toHaveLength(0);
  });

  it('generates and regenerates weekly insights without leaking personal notes, and serves symptom-risk & routine-tips', async () => {
    const { userId, token } = await registerRanger();

    await request(app)
      .post('/api/v1/symptoms')
      .set('Authorization', `Bearer ${token}`)
      .send({
        symptomName: 'Headache',
        severity: 4,
        startedAt: new Date(Date.now() - 3600_000).toISOString(),
        notes: 'PRIVATE_PROSE_MUST_NOT_LEAK',
      });

    const weekStart = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);

    const getQueued = await request(app)
      .get(`/api/v1/insights/weekly/${weekStart}`)
      .set('Authorization', `Bearer ${token}`);
    expect(getQueued.status).toBe(202);
    expect(getQueued.body.data.queued).toBe(true);

    // Regenerate via API (uses deterministic fallback when FastAPI offline)
    const regen = await request(app)
      .post(`/api/v1/insights/weekly/${weekStart}/regenerate`)
      .set('Authorization', `Bearer ${token}`);
    expect(regen.status).toBe(200);
    expect(regen.body.data.status).toBe('COMPLETED');
    expect(JSON.stringify(regen.body)).not.toContain('PRIVATE_PROSE_MUST_NOT_LEAK');

    // Verify mocked IntelligenceClient payload contains no symptom notes
    let sentWeeklyPayload = null;
    const insightSvc = new InsightService({
      async generateWeeklyInsight({ payload }) {
        sentWeeklyPayload = payload;
        return {
          summary: 'Weekly adherence summary',
          highlights: [],
          symptomObservations: ['1 symptom logged'],
          tips: ['Set reminders', 'Stop taking your medication immediately'],
          urgentFlag: false,
          modelVersion: 'mock-insights-v1',
          generatorVersion: 'weekly-v1',
        };
      },
    });
    const customReport = await insightSvc.regenerate(userId, weekStart, 'req-ins-1');
    expect(JSON.stringify(sentWeeklyPayload)).not.toContain('PRIVATE_PROSE_MUST_NOT_LEAK');
    // Unsafe tip filtered out
    expect(customReport.tips).toEqual(['Set reminders']);

    const listWeekly = await request(app)
      .get('/api/v1/insights/weekly')
      .set('Authorization', `Bearer ${token}`);
    expect(listWeekly.status).toBe(200);
    expect(listWeekly.body.data).toHaveLength(1);

    const symRisk = await request(app)
      .get('/api/v1/insights/symptom-risk')
      .set('Authorization', `Bearer ${token}`);
    expect(symRisk.status).toBe(200);
    expect(symRisk.body.data.isDiagnosis).toBe(false);

    const routineTips = await request(app)
      .get('/api/v1/insights/routine-tips')
      .set('Authorization', `Bearer ${token}`);
    expect(routineTips.status).toBe(200);
    expect(routineTips.body.data.tips.length).toBeGreaterThan(0);
  });
});
