import '../helpers/test-env.js';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';
import { closeRedis } from '../../src/config/redis.js';
import { resetTestDatabase } from '../helpers/test-env.js';

describe('Contract: envelopes and OpenAPI', () => {
  const app = createApp();

  beforeAll(async () => {
    await resetTestDatabase();
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await closeRedis();
  });

  it('exposes envelope schema in packages/contracts and matches live API envelopes', async () => {
    const schemaPath = path.resolve(
      process.cwd(),
      '../../packages/contracts/v1/envelope.schema.json',
    );
    const contract = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
    expect(contract.title).toBe('MedNex API v1 Envelopes');

    const okRes = await request(app).get('/api/v1/health/live');
    expect(okRes.status).toBe(200);
    expect(okRes.body).toHaveProperty('data');
    expect(okRes.body).toHaveProperty('meta.requestId');

    const errRes = await request(app).get('/api/v1/nonexistent-endpoint');
    expect(errRes.status).toBe(404);
    expect(errRes.body).toHaveProperty('error.code', 'NOT_FOUND');
    expect(errRes.body).toHaveProperty('error.message');
    expect(errRes.body).toHaveProperty('requestId');
  });

  it('serves OpenAPI 3.1 document with all Module A through J paths', async () => {
    const res = await request(app).get('/api/v1/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
    const expectedPaths = [
      '/health/live',
      '/health/ready',
      '/auth/register',
      '/auth/register-doctor',
      '/auth/login',
      '/auth/refresh',
      '/auth/logout',
      '/users/me',
      '/users/me/sessions',
      '/care-grants',
      '/capsules',
      '/capsules/{id}/schedule',
      '/doses/today',
      '/doses/{id}/take',
      '/doses/{id}/snooze',
      '/notifications',
      '/push-subscriptions',
      '/reminder-settings',
      '/symptoms',
      '/symptoms/check',
      '/dashboard/today',
      '/timeline',
      '/doctors',
      '/doctors/onboarding',
      '/appointments',
      '/hospitals/nearby',
      '/calendar/providers',
      '/calendar/export.ics',
      '/predictions/upcoming',
      '/assistant/conversations',
      '/insights/weekly',
      '/admin/users',
      '/admin/jobs/health',
    ];
    for (const p of expectedPaths) {
      expect(res.body.paths).toHaveProperty(p);
    }
  });
});
