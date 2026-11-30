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

  it('serves OpenAPI 3.1 document with Foundation & Module A paths', async () => {
    const res = await request(app).get('/api/v1/openapi.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(res.body.paths).toHaveProperty('/health/live');
    expect(res.body.paths).toHaveProperty('/health/ready');
    expect(res.body.paths).toHaveProperty('/auth/register');
    expect(res.body.paths).toHaveProperty('/auth/register-doctor');
    expect(res.body.paths).toHaveProperty('/auth/login');
    expect(res.body.paths).toHaveProperty('/auth/refresh');
    expect(res.body.paths).toHaveProperty('/auth/logout');
    expect(res.body.paths).toHaveProperty('/users/me');
    expect(res.body.paths).toHaveProperty('/users/me/sessions');
    expect(res.body.paths).toHaveProperty('/care-grants');
  });
});
