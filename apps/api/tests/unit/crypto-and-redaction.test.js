import '../helpers/test-env.js';
import { Writable } from 'node:stream';
import pino from 'pino';
import { describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  hashPassword,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyPassword,
  verifyRefreshToken,
} from '../../src/common/crypto.js';

describe('Crypto utilities', () => {
  it('hashes and verifies passwords with scrypt', async () => {
    const hash = await hashPassword('StrongRangerPass!99');
    expect(hash.startsWith('scrypt$')).toBe(true);
    expect(hash).not.toContain('StrongRangerPass!99');

    expect(await verifyPassword('StrongRangerPass!99', hash)).toBe(true);
    expect(await verifyPassword('WrongPassword', hash)).toBe(false);
    expect(await verifyPassword('StrongRangerPass!99', 'malformed')).toBe(false);
  });

  it('encrypts and decrypts secrets with AES-256-GCM and rejects tampering', () => {
    const secret = JSON.stringify({ endpoint: 'https://push.example/123', auth: 'abc' });
    const encrypted = encryptSecret(secret);
    expect(encrypted).not.toContain('push.example');
    expect(decryptSecret(encrypted)).toBe(secret);

    const parts = encrypted.split('.');
    const tampered = `${parts[0]}.${parts[1]}.AAAA${parts[2].slice(4)}`;
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it('signs and verifies access and refresh JWTs', async () => {
    const access = await signAccessToken({
      userId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222',
      role: 'RANGER',
    });
    const accessClaims = await verifyAccessToken(access);
    expect(accessClaims.sub).toBe('11111111-1111-4111-8111-111111111111');
    expect(accessClaims.sid).toBe('22222222-2222-4222-8222-222222222222');
    expect(accessClaims.role).toBe('RANGER');

    const refresh = await signRefreshToken({
      userId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222',
      tokenFamilyId: '33333333-3333-4333-8333-333333333333',
      jti: '44444444-4444-4444-8444-444444444444',
    });
    const refreshClaims = await verifyRefreshToken(refresh);
    expect(refreshClaims.fid).toBe('33333333-3333-4333-8333-333333333333');
    await expect(verifyAccessToken(refresh)).rejects.toThrow();
  });
});

describe('Logger redaction', () => {
  it('redacts tokens, passwords, notes, and prompts from structured logs', async () => {
    const lines = [];
    const stream = new Writable({
      write(chunk, _enc, cb) {
        lines.push(chunk.toString());
        cb();
      },
    });

    const testLogger = pino(
      {
        level: 'info',
        redact: {
          paths: [
            'req.headers.authorization',
            '*.password',
            '*.accessToken',
            '*.refreshToken',
            '*.notes',
            '*.prompt',
          ],
          censor: '[REDACTED]',
        },
      },
      stream,
    );

    testLogger.info(
      {
        req: { headers: { authorization: 'Bearer super-secret-jwt' } },
        payload: {
          password: 'my-secret-password',
          accessToken: 'jwt-access',
          refreshToken: 'jwt-refresh',
          notes: 'private symptom prose',
          prompt: 'private llm prompt',
          safeField: 'visible-value',
        },
      },
      'test log',
    );

    const output = lines.join('\n');
    expect(output).not.toContain('super-secret-jwt');
    expect(output).not.toContain('my-secret-password');
    expect(output).not.toContain('jwt-access');
    expect(output).not.toContain('jwt-refresh');
    expect(output).not.toContain('private symptom prose');
    expect(output).not.toContain('private llm prompt');
    expect(output).toContain('visible-value');
    expect(output).toContain('[REDACTED]');
  });
});
