import '../helpers/test-env.js';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { closeRedis } from '../../src/config/redis.js';
import { SymptomService } from '../../src/modules/symptoms/symptoms.service.js';
import { resetTestDatabase } from '../helpers/test-env.js';

describe('Module D & F: Symptoms, Triage Fallback, Dashboard & Permission-Filtered Timeline', () => {
  const app = createApp();

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await closeRedis();
  });

  async function setupRangerAndVerifiedDoctor() {
    const rangerReg = await request(app).post('/api/v1/auth/register').send({
      email: 'ranger-df@mednex.local',
      password: 'Password123!',
      displayName: 'Ranger DF',
      timezone: 'UTC',
      birthYear: 1994,
    });
    const docReg = await request(app).post('/api/v1/auth/register-doctor').send({
      email: 'dr-df@mednex.local',
      password: 'Password123!',
      name: 'Dr. DF',
      specialization: 'General Medicine',
      licenseId: 'LIC-DF1',
      clinicName: 'MedNex General',
    });

    await prisma.doctorProfile.update({
      where: { userId: docReg.body.data.user.id },
      data: { verificationStatus: 'VERIFIED', verifiedAt: new Date() },
    });

    return {
      rangerId: rangerReg.body.data.user.id,
      rangerToken: rangerReg.body.data.tokens.accessToken,
      doctorId: docReg.body.data.user.id,
      doctorToken: docReg.body.data.tokens.accessToken,
    };
  }

  it('logs symptoms, handles emergency red-flag fallback vs PENDING/503, records revisions, and enforces SYMPTOMS CareGrant', async () => {
    const { rangerId, rangerToken, doctorId, doctorToken } = await setupRangerAndVerifiedDoctor();

    // Non-urgent symptom when FastAPI unavailable -> saved with assessmentStatus = PENDING
    const mildRes = await request(app)
      .post('/api/v1/symptoms')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({
        symptomName: 'Mild nausea',
        severity: 3,
        startedAt: new Date(Date.now() - 3600_000).toISOString(),
        notes: 'After morning capsule',
      });
    expect(mildRes.status).toBe(201);
    expect(mildRes.body.data.assessmentStatus).toBe('PENDING');
    expect(mildRes.body.data.assessment.urgency).toBe('UNCERTAIN');
    const mildEntryId = mildRes.body.data.entry.id;

    // POST /symptoms/check for non-urgent entry when FastAPI is down -> 503 INTEGRATION_UNAVAILABLE
    const checkDown = await request(app)
      .post('/api/v1/symptoms/check')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({ entryIds: [mildEntryId] });
    expect(checkDown.status).toBe(503);

    // Red-flag symptom triggers deterministic EMERGENCY fallback even when FastAPI is down
    const redFlagRes = await request(app)
      .post('/api/v1/symptoms')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({
        symptomName: 'Chest pain',
        severity: 9,
        startedAt: new Date(Date.now() - 1800_000).toISOString(),
        measuredValues: { heartRateBpm: 120 },
      });
    expect(redFlagRes.status).toBe(201);
    expect(redFlagRes.body.data.assessmentStatus).toBe('FALLBACK');
    expect(redFlagRes.body.data.assessment.urgency).toBe('EMERGENCY');
    const redFlagAssessmentId = redFlagRes.body.data.assessment.id;

    // Update clinically relevant field -> creates revision and reruns assessment
    const patchRes = await request(app)
      .patch(`/api/v1/symptoms/${mildEntryId}`)
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({ severity: 5, reason: 'Slightly worse' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.assessment).toBeDefined();

    // Doctor without SYMPTOMS grant cannot read Ranger symptoms (403)
    const docDenied = await request(app)
      .get(`/api/v1/symptoms?rangerId=${rangerId}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(docDenied.status).toBe(403);

    const docAssessmentDenied = await request(app)
      .get(`/api/v1/symptoms/assessments/${redFlagAssessmentId}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(docAssessmentDenied.status).toBe(403);

    // Grant SYMPTOMS scope -> Doctor can inspect list, detail + revisions, and assessment
    const grantRes = await request(app)
      .post('/api/v1/care-grants')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({ doctorId, scopes: ['SYMPTOMS'] });
    const symGrantId = grantRes.body.data[0].id;

    const docAllowedList = await request(app)
      .get(`/api/v1/symptoms?rangerId=${rangerId}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(docAllowedList.status).toBe(200);
    expect(docAllowedList.body.data).toHaveLength(2);

    const docAllowedDetail = await request(app)
      .get(`/api/v1/symptoms/${mildEntryId}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(docAllowedDetail.status).toBe(200);
    expect(docAllowedDetail.body.data.revisions).toHaveLength(1);

    const docAllowedAssessment = await request(app)
      .get(`/api/v1/symptoms/assessments/${redFlagAssessmentId}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(docAllowedAssessment.status).toBe(200);

    // Revoking CareGrant immediately removes Doctor access
    await request(app)
      .delete(`/api/v1/care-grants/${symGrantId}`)
      .set('Authorization', `Bearer ${rangerToken}`);

    const docAfterRevoke = await request(app)
      .get(`/api/v1/symptoms/${mildEntryId}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(docAfterRevoke.status).toBe(403);

    // Mocked FastAPI intelligence assessment persists COMPLETED result
    const mockService = new SymptomService(undefined, {
      async assessSymptoms() {
        return {
          urgency: 'ROUTINE',
          possibleExplanations: [{ label: 'Possible mild GI irritation' }],
          guidance: 'Monitor hydration and discuss at next routine visit.',
          ruleHits: [],
          modelVersion: 'triage-v1',
          disclaimer: 'Not a medical diagnosis.',
        };
      },
    });
    const completed = await mockService.assess(rangerId, [mildEntryId], 'req-mock-1');
    expect(completed.status).toBe('COMPLETED');
    expect(completed.urgency).toBe('ROUTINE');

    // Soft-delete hides entry
    const delRes = await request(app)
      .delete(`/api/v1/symptoms/${mildEntryId}`)
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(delRes.status).toBe(200);

    const getDeleted = await request(app)
      .get(`/api/v1/symptoms/${mildEntryId}`)
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(getDeleted.status).toBe(404);
  });

  it('computes dashboard metrics without counting future doses as missed and filters timeline by CareGrant', async () => {
    const { rangerId, rangerToken, doctorId, doctorToken } = await setupRangerAndVerifiedDoctor();

    const startDate = new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10);
    const capRes = await request(app)
      .post('/api/v1/capsules')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({
        name: 'TimelineCapsule',
        strength: '100',
        unit: 'mg',
        dosageInstructions: 'Daily',
        startDate,
        schedule: { localTimes: ['23:55'], recurrenceType: 'DAILY' },
      });
    const capsuleId = capRes.body.data.id;
    const scheduleId = capRes.body.data.activeSchedule.id;

    // Seed historical finalized occurrences (1 TAKEN, 1 SKIPPED, 2 MISSED) + keep future SCHEDULED occurrences
    const t1 = new Date(Date.now() - 72 * 3_600_000);
    const t2 = new Date(Date.now() - 48 * 3_600_000);
    const t3 = new Date(Date.now() - 24 * 3_600_000);
    const t4 = new Date(Date.now() - 12 * 3_600_000);

    const occTaken = await prisma.doseOccurrence.create({
      data: {
        capsuleId,
        scheduleId,
        rangerId,
        scheduleVersion: 1,
        dueAt: t1,
        localDate: t1.toISOString().slice(0, 10),
        status: 'TAKEN',
        takenAt: t1,
        finalizedAt: t1,
      },
    });
    await prisma.doseEvent.create({
      data: { occurrenceId: occTaken.id, actorUserId: rangerId, action: 'TAKEN', recordedAt: t1 },
    });

    await prisma.doseOccurrence.create({
      data: {
        capsuleId,
        scheduleId,
        rangerId,
        scheduleVersion: 1,
        dueAt: t2,
        localDate: t2.toISOString().slice(0, 10),
        status: 'SKIPPED',
        finalizedAt: t2,
      },
    });

    const occMiss1 = await prisma.doseOccurrence.create({
      data: {
        capsuleId,
        scheduleId,
        rangerId,
        scheduleVersion: 1,
        dueAt: t3,
        localDate: t3.toISOString().slice(0, 10),
        status: 'MISSED',
        finalizedAt: t3,
      },
    });
    await prisma.doseEvent.create({
      data: { occurrenceId: occMiss1.id, actorUserId: rangerId, action: 'AUTO_MISSED', recordedAt: t3 },
    });

    const occMiss2 = await prisma.doseOccurrence.create({
      data: {
        capsuleId,
        scheduleId,
        rangerId,
        scheduleVersion: 1,
        dueAt: t4,
        localDate: t4.toISOString().slice(0, 10),
        status: 'MISSED',
        finalizedAt: t4,
      },
    });
    await prisma.doseEvent.create({
      data: { occurrenceId: occMiss2.id, actorUserId: rangerId, action: 'AUTO_MISSED', recordedAt: t4 },
    });

    // Log a symptom
    await request(app)
      .post('/api/v1/symptoms')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({
        symptomName: 'Dizziness',
        severity: 4,
        startedAt: new Date(Date.now() - 6 * 3_600_000).toISOString(),
      });

    // Dashboard today
    const dashToday = await request(app)
      .get('/api/v1/dashboard/today')
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(dashToday.status).toBe(200);
    // 1 TAKEN / (1 TAKEN + 2 MISSED) = 33.3%; future SCHEDULED doses NOT counted missed
    expect(dashToday.body.data.adherence.rolling7d.takenCount).toBe(1);
    expect(dashToday.body.data.adherence.rolling7d.missedCount).toBe(2);
    expect(dashToday.body.data.adherence.rolling7d.skippedCount).toBe(1);
    expect(dashToday.body.data.adherence.rolling7d.adherencePct).toBe(33.3);
    expect(dashToday.body.data.missedStreak).toBe(2);
    expect(dashToday.body.data.wellnessScore.isClinicalAssessment).toBe(false);

    // Adherence & symptom trends endpoints
    const adhRes = await request(app)
      .get('/api/v1/dashboard/adherence?granularity=day')
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(adhRes.status).toBe(200);
    expect(adhRes.body.data.summary.eligibleCount).toBe(3);

    const trendsRes = await request(app)
      .get('/api/v1/dashboard/symptom-trends?granularity=day')
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(trendsRes.status).toBe(200);
    expect(trendsRes.body.data.dataSource).toBe('SELF_REPORTED');
    expect(trendsRes.body.data.totalEntries).toBe(1);

    // Ranger timeline cursor pagination
    const tlPage1 = await request(app)
      .get('/api/v1/timeline?limit=2')
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(tlPage1.status).toBe(200);
    expect(tlPage1.body.data).toHaveLength(2);
    expect(tlPage1.body.meta.nextCursor).toBeTypeOf('string');

    const tlPage2 = await request(app)
      .get(`/api/v1/timeline?limit=10&cursor=${tlPage1.body.meta.nextCursor}`)
      .set('Authorization', `Bearer ${rangerToken}`);
    expect(tlPage2.status).toBe(200);
    const page1Ids = new Set(tlPage1.body.data.map((i) => `${i.type}:${i.id}`));
    for (const item of tlPage2.body.data) {
      expect(page1Ids.has(`${item.type}:${item.id}`)).toBe(false);
    }

    // Doctor with zero grants -> 403
    const docDenied = await request(app)
      .get(`/api/v1/timeline?rangerId=${rangerId}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(docDenied.status).toBe(403);

    // Doctor with ONLY MEDICATIONS grant sees DOSE_EVENT items and NO SYMPTOM/ASSESSMENT items
    await request(app)
      .post('/api/v1/care-grants')
      .set('Authorization', `Bearer ${rangerToken}`)
      .send({ doctorId, scopes: ['MEDICATIONS'] });

    const docTimeline = await request(app)
      .get(`/api/v1/timeline?rangerId=${rangerId}&types=DOSE_EVENT,SYMPTOM,ASSESSMENT`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(docTimeline.status).toBe(200);
    expect(docTimeline.body.data.length).toBe(3);
    expect(docTimeline.body.data.every((i) => i.type === 'DOSE_EVENT')).toBe(true);
  });
});
