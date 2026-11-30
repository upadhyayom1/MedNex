import { prisma } from '../../config/prisma.js';
import { recordAuditLog } from '../../common/audit.js';
import { decryptSecret, encryptSecret, sha256 } from '../../common/crypto.js';
import { AppError } from '../../common/errors.js';

function mapSafeSubscription(sub) {
  return {
    id: sub.id,
    browserMeta: sub.browserMeta ?? null,
    active: sub.revokedAt === null,
    createdAt: sub.createdAt.toISOString(),
    lastUsedAt: sub.lastUsedAt ? sub.lastUsedAt.toISOString() : null,
  };
}

export class PushService {
  async upsert(userId, input, requestId) {
    const endpointHash = sha256(input.endpoint);
    const encryptedPayload = encryptSecret(
      JSON.stringify({
        endpoint: input.endpoint,
        keys: input.keys,
      }),
    );

    const record = await prisma.pushSubscription.upsert({
      where: {
        userId_endpointHash: {
          userId,
          endpointHash,
        },
      },
      update: {
        encryptedPayload,
        browserMeta: input.browserMeta ?? undefined,
        revokedAt: null,
      },
      create: {
        userId,
        endpointHash,
        encryptedPayload,
        browserMeta: input.browserMeta ?? null,
      },
    });

    await recordAuditLog({
      actorUserId: userId,
      objectType: 'PushSubscription',
      objectId: record.id,
      action: 'PUSH_SUBSCRIPTION_UPSERTED',
      requestId,
    });

    return mapSafeSubscription(record);
  }

  async remove(userId, subscriptionId, requestId) {
    const existing = await prisma.pushSubscription.findUnique({
      where: { id: subscriptionId },
      select: { id: true, userId: true, revokedAt: true },
    });

    if (!existing || existing.userId !== userId) {
      throw AppError.notFound('Push subscription not found');
    }

    if (existing.revokedAt === null) {
      await prisma.pushSubscription.update({
        where: { id: subscriptionId },
        data: { revokedAt: new Date() },
      });
    }

    await recordAuditLog({
      actorUserId: userId,
      objectType: 'PushSubscription',
      objectId: subscriptionId,
      action: 'PUSH_SUBSCRIPTION_REVOKED',
      requestId,
    });

    return { id: subscriptionId, removed: true };
  }

  async getActiveSubscriptionsForUser(userId) {
    const rows = await prisma.pushSubscription.findMany({
      where: { userId, revokedAt: null },
    });

    return rows.map((row) => ({
      id: row.id,
      subscription: JSON.parse(decryptSecret(row.encryptedPayload)),
    }));
  }

  async markUsed(subscriptionId) {
    await prisma.pushSubscription.update({
      where: { id: subscriptionId },
      data: { lastUsedAt: new Date() },
    });
  }

  async markExpired(subscriptionId) {
    await prisma.pushSubscription.update({
      where: { id: subscriptionId },
      data: { revokedAt: new Date() },
    });
  }
}
