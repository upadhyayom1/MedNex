import { prisma } from '../../config/prisma.js';
import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import { IntelligenceClient } from '../../integrations/intelligence/intelligence.client.js';
import { computeAdherenceMetrics } from '../dashboard/metrics.js';
import {
  checkUrgentAssistantInput,
  sanitizeAssistantOutput,
} from './assistant.safety.js';

function mapConversation(c) {
  return {
    id: c.id,
    rangerId: c.rangerId,
    title: c.title,
    consentSettings: c.consentSettings,
    retentionDays: c.retentionDays,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

function mapMessage(m) {
  return {
    id: m.id,
    conversationId: m.conversationId,
    role: m.role,
    content: m.content,
    safetyCategory: m.safetyCategory,
    suggestedActions: m.suggestedActions ?? null,
    modelVersion: m.modelVersion,
    createdAt: m.createdAt.toISOString(),
  };
}

export class AssistantService {
  constructor(intelligenceClient = new IntelligenceClient()) {
    this.intelligenceClient = intelligenceClient;
  }

  async createConversation(rangerId, input, requestId) {
    const conv = await prisma.assistantConversation.create({
      data: {
        rangerId,
        title: input.title ?? null,
        consentSettings: input.consentSettings,
        retentionDays: input.retentionDays,
      },
    });

    await recordAuditLog({
      actorUserId: rangerId,
      actorRole: 'RANGER',
      objectType: 'AssistantConversation',
      objectId: conv.id,
      action: 'ASSISTANT_CONVERSATION_CREATED',
      metadata: { retentionDays: conv.retentionDays },
      requestId,
    });

    return mapConversation(conv);
  }

  async list(rangerId, query) {
    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const where = {
      rangerId,
      deletedAt: null,
    };

    if (decodedCursor) {
      const cursorDate = new Date(decodedCursor.updatedAt);
      where.OR = [
        { updatedAt: { lt: cursorDate } },
        { updatedAt: cursorDate, id: { lt: decodedCursor.id } },
      ];
    }

    const rows = await prisma.assistantConversation.findMany({
      where,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      updatedAt: row.updatedAt.toISOString(),
      id: row.id,
    }));

    return {
      items: items.map(mapConversation),
      nextCursor,
    };
  }

  async listMessages(rangerId, conversationId, query) {
    const conv = await prisma.assistantConversation.findFirst({
      where: { id: conversationId, rangerId, deletedAt: null },
      select: { id: true },
    });
    if (!conv) {
      throw AppError.notFound('Conversation not found');
    }

    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const now = new Date();
    const where = {
      conversationId,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    };

    if (decodedCursor) {
      const cursorDate = new Date(decodedCursor.createdAt);
      where.AND = [
        {
          OR: [
            { createdAt: { gt: cursorDate } },
            { createdAt: cursorDate, id: { gt: decodedCursor.id } },
          ],
        },
      ];
    }

    const rows = await prisma.assistantMessage.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: query.limit + 1,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      createdAt: row.createdAt.toISOString(),
      id: row.id,
    }));

    return {
      items: items.map(mapMessage),
      nextCursor,
    };
  }

  async buildConsentedContext(rangerId, consentSettings) {
    const profile = await prisma.rangerProfile.findUnique({
      where: { userId: rangerId },
      select: { consentFlags: true },
    });

    if (profile?.consentFlags?.assistantContextEnabled === false) {
      return { contextEnabled: false };
    }

    const ctx = { contextEnabled: true };
    const now = new Date();

    if (consentSettings?.includeCapsules) {
      const capsules = await prisma.capsule.findMany({
        where: { rangerId, status: 'ACTIVE', deletedAt: null },
        select: { name: true, strength: true, unit: true, dosageInstructions: true, route: true },
        take: 15,
      });
      ctx.capsules = capsules;
    }

    if (consentSettings?.includeAdherence) {
      const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);
      const occs = await prisma.doseOccurrence.findMany({
        where: { rangerId, dueAt: { gte: sevenDaysAgo, lte: now } },
        select: { dueAt: true, status: true },
      });
      ctx.adherence7d = computeAdherenceMetrics(occs, now);
    }

    if (consentSettings?.includeSymptoms) {
      const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000);
      const symptoms = await prisma.symptomEntry.findMany({
        where: { rangerId, deletedAt: null, startedAt: { gte: sevenDaysAgo } },
        select: { symptomName: true, severity: true, startedAt: true },
        orderBy: { startedAt: 'desc' },
        take: 10,
      });
      ctx.recentSymptoms = symptoms.map((s) => ({
        symptomName: s.symptomName,
        severity: s.severity,
        startedAt: s.startedAt.toISOString(),
      }));
    }

    return ctx;
  }

  async respond(rangerId, conversationId, content, requestId) {
    const conv = await prisma.assistantConversation.findFirst({
      where: { id: conversationId, rangerId, deletedAt: null },
    });
    if (!conv) {
      throw AppError.notFound('Conversation not found');
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + conv.retentionDays * 86_400_000);

    const priorMessages = await prisma.assistantMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: { role: true, content: true },
    });

    const userMessage = await prisma.assistantMessage.create({
      data: {
        conversationId,
        role: 'USER',
        content,
        expiresAt,
      },
    });

    // 1. Deterministic urgent-care precheck (works even if FastAPI/LLM is down)
    const urgent = checkUrgentAssistantInput(content);
    let assistantPayload;

    if (urgent.isUrgent) {
      assistantPayload = {
        content: urgent.answer,
        safetyCategory: urgent.safetyCategory,
        suggestedActions: urgent.suggestedActions,
        modelVersion: 'assistant-safety-precheck-v1',
      };
    } else {
      const consentedContext = await this.buildConsentedContext(rangerId, conv.consentSettings);
      const remote = await this.intelligenceClient.respondAssistant({
        requestId: requestId ?? conversationId,
        conversationId,
        question: content,
        priorTurns: priorMessages.reverse().map(({ role, content }) => ({ role, content: content.slice(0, 1500) })),
        consentedContext,
      });

      if (remote) {
        const checked = sanitizeAssistantOutput(remote.answer);
        assistantPayload = {
          content: checked.answer,
          safetyCategory: checked.safe ? remote.safetyCategory : checked.safetyCategory,
          suggestedActions: checked.safe ? remote.suggestedActions : checked.suggestedActions,
          modelVersion: checked.safe ? remote.modelVersion : 'assistant-safety-precheck-v1',
        };
      } else {
        assistantPayload = {
          content:
            'The AI health assistant is temporarily unavailable. For medication or routine questions, please follow your entered prescription instructions, use your reminder schedule, or contact your clinician or pharmacist.',
          safetyCategory: 'GENERAL',
          suggestedActions: [
            'Check your scheduled doses in Today view',
            'Consult your doctor or pharmacist for dosing guidance',
          ],
          modelVersion: 'assistant-fallback-v1',
        };
      }
    }

    const assistantMessage = await prisma.assistantMessage.create({
      data: {
        conversationId,
        role: 'ASSISTANT',
        content: assistantPayload.content,
        safetyCategory: assistantPayload.safetyCategory,
        suggestedActions: assistantPayload.suggestedActions,
        modelVersion: assistantPayload.modelVersion,
        expiresAt,
      },
    });

    await prisma.assistantConversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    await recordAuditLog({
      actorUserId: rangerId,
      actorRole: 'RANGER',
      objectType: 'AssistantConversation',
      objectId: conversationId,
      action: 'ASSISTANT_TURN_RECORDED',
      metadata: {
        safetyCategory: assistantPayload.safetyCategory,
        modelVersion: assistantPayload.modelVersion,
      },
      requestId,
    });

    return {
      userMessage: mapMessage(userMessage),
      assistantMessage: mapMessage(assistantMessage),
    };
  }

  async delete(rangerId, conversationId, requestId) {
    const conv = await prisma.assistantConversation.findFirst({
      where: { id: conversationId, rangerId, deletedAt: null },
      select: { id: true },
    });
    if (!conv) {
      throw AppError.notFound('Conversation not found');
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.assistantMessage.deleteMany({ where: { conversationId } });
      await tx.assistantConversation.update({
        where: { id: conversationId },
        data: { deletedAt: now },
      });

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'AssistantConversation',
          objectId: conversationId,
          action: 'ASSISTANT_CONVERSATION_DELETED',
          requestId,
        },
        tx,
      );
    });

    return {
      id: conversationId,
      deleted: true,
      deletedAt: now.toISOString(),
    };
  }
}
