import { prisma } from '../config/prisma.js';

const FORBIDDEN_METADATA_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'accessToken',
  'refreshToken',
  'secret',
  'notes',
  'symptomProse',
  'prompt',
  'content',
  'encryptedRefreshToken',
  'encryptedPayload',
]);

function sanitizeMetadata(input) {
  if (!input) {
    return undefined;
  }
  const clean = {};
  for (const [key, value] of Object.entries(input)) {
    if (FORBIDDEN_METADATA_KEYS.has(key)) {
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

export async function recordAuditLog(entry, db = prisma) {
  await db.auditLog.create({
    data: {
      actorUserId: entry.actorUserId ?? null,
      actorRole: entry.actorRole ?? null,
      objectType: entry.objectType,
      objectId: entry.objectId ?? null,
      action: entry.action,
      metadata: sanitizeMetadata(entry.metadata),
      requestId: entry.requestId ?? null,
    },
  });
}
