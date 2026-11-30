import { prisma } from '../../config/prisma.js';

export async function runRetentionCleanupJob({
  now = new Date(),
  softDeletedRetentionDays = 30,
  auditRetentionDays = 365,
} = {}) {
  const softDeleteCutoff = new Date(now.getTime() - softDeletedRetentionDays * 86_400_000);
  const auditCutoff = new Date(now.getTime() - auditRetentionDays * 86_400_000);

  const [
    expiredIdempotency,
    expiredAssistantMessages,
    purgedConversations,
    expiredAuditLogs,
  ] = await Promise.all([
    prisma.idempotencyRecord.deleteMany({
      where: { expiresAt: { lte: now } },
    }),
    prisma.assistantMessage.deleteMany({
      where: { expiresAt: { lte: now } },
    }),
    prisma.assistantConversation.deleteMany({
      where: { deletedAt: { lte: softDeleteCutoff } },
    }),
    prisma.auditLog.deleteMany({
      where: { recordedAt: { lte: auditCutoff } },
    }),
  ]);

  return {
    expiredIdempotencyDeleted: expiredIdempotency.count,
    expiredAssistantMessagesDeleted: expiredAssistantMessages.count,
    purgedConversationsDeleted: purgedConversations.count,
    expiredAuditLogsDeleted: expiredAuditLogs.count,
  };
}
