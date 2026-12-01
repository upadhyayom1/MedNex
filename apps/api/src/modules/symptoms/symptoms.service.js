import crypto from 'node:crypto';
import { prisma } from '../../config/prisma.js';
import { recordAuditLog } from '../../common/audit.js';
import { AppError } from '../../common/errors.js';
import { hasActiveCareGrant } from '../../common/ownership.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import { IntelligenceClient } from '../../integrations/intelligence/intelligence.client.js';
import { evaluateRedFlagsFallback, NON_DIAGNOSTIC_DISCLAIMER } from './red-flags.js';
import { SymptomsRepository } from './symptoms.repository.js';

function mapEntry(entry) {
  return {
    id: entry.id,
    rangerId: entry.rangerId,
    symptomName: entry.symptomName,
    symptomCode: entry.symptomCode,
    severity: entry.severity,
    startedAt: entry.startedAt.toISOString(),
    endedAt: entry.endedAt ? entry.endedAt.toISOString() : null,
    notes: entry.notes,
    reportedDuration: entry.reportedDuration,
    measuredValues: entry.measuredValues ?? null,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
  };
}

function mapAssessment(a) {
  return {
    id: a.id,
    rangerId: a.rangerId,
    entryIds: a.entryIds,
    urgency: a.urgency,
    possibleExplanations: a.possibleExplanations,
    guidance: a.guidance,
    ruleHits: a.ruleHits,
    modelVersion: a.modelVersion,
    status: a.status,
    disclaimer: a.disclaimer,
    generatedAt: a.generatedAt.toISOString(),
  };
}

export class SymptomService {
  constructor(
    repo = new SymptomsRepository(),
    intelligenceClient = new IntelligenceClient(),
  ) {
    this.repo = repo;
    this.intelligenceClient = intelligenceClient;
  }

  async resolveAuthorizedRangerId(actor, requestedRangerId) {
    if (actor.role === 'RANGER') {
      return actor.userId;
    }

    if (actor.role === 'DOCTOR') {
      if (!requestedRangerId) {
        throw AppError.badRequest('rangerId query parameter is required for Doctor access');
      }
      const profile = await prisma.doctorProfile.findUnique({
        where: { userId: actor.userId },
        select: { verificationStatus: true },
      });
      if (!profile || profile.verificationStatus !== 'VERIFIED') {
        throw AppError.forbidden('Doctor account is not verified');
      }
      const granted = await hasActiveCareGrant(requestedRangerId, actor.userId, 'SYMPTOMS');
      if (!granted) {
        throw AppError.forbidden('Active SYMPTOMS CareGrant required');
      }
      return requestedRangerId;
    }

    throw AppError.forbidden('Insufficient permissions to access symptom records');
  }

  async assertCanReadRangerResource(actor, ownerRangerId) {
    if (actor.role === 'RANGER') {
      if (actor.userId !== ownerRangerId) {
        throw AppError.notFound('Symptom resource not found');
      }
      return;
    }

    if (actor.role === 'DOCTOR') {
      const profile = await prisma.doctorProfile.findUnique({
        where: { userId: actor.userId },
        select: { verificationStatus: true },
      });
      if (!profile || profile.verificationStatus !== 'VERIFIED') {
        throw AppError.forbidden('Doctor account is not verified');
      }
      const granted = await hasActiveCareGrant(ownerRangerId, actor.userId, 'SYMPTOMS');
      if (!granted) {
        throw AppError.forbidden('Active SYMPTOMS CareGrant required');
      }
      return;
    }

    throw AppError.forbidden('Insufficient permissions');
  }

  async runAssessment({ rangerId, entries, requestId, allowPendingFallback }) {
    const assessmentId = crypto.randomUUID();
    const ageBand = await this.repo.getRangerAgeBand(rangerId);

    const remote = await this.intelligenceClient.assessSymptoms({
      requestId: requestId ?? assessmentId,
      assessmentId,
      ageBand,
      entries,
    });

    if (remote) {
      return this.repo.createAssessment({
        id: assessmentId,
        rangerId,
        entryIds: entries.map((e) => e.id),
        urgency: remote.urgency,
        possibleExplanations: remote.possibleExplanations,
        guidance: remote.guidance,
        ruleHits: remote.ruleHits,
        modelVersion: remote.modelVersion,
        status: 'COMPLETED',
        disclaimer: remote.disclaimer || NON_DIAGNOSTIC_DISCLAIMER,
      });
    }

    const fallback = evaluateRedFlagsFallback(entries);

    if (fallback.isRedFlag) {
      return this.repo.createAssessment({
        id: assessmentId,
        rangerId,
        entryIds: entries.map((e) => e.id),
        urgency: fallback.urgency,
        possibleExplanations: fallback.possibleExplanations,
        guidance: fallback.guidance,
        ruleHits: fallback.ruleHits,
        modelVersion: fallback.modelVersion,
        status: 'FALLBACK',
        disclaimer: fallback.disclaimer,
      });
    }

    if (!allowPendingFallback) {
      throw AppError.integrationUnavailable(
        'Non-urgent symptom assessment service is temporarily unavailable; please try again later or contact a clinician.',
        503,
      );
    }

    return this.repo.createAssessment({
      id: assessmentId,
      rangerId,
      entryIds: entries.map((e) => e.id),
      urgency: 'UNCERTAIN',
      possibleExplanations: [],
      guidance: fallback.guidance,
      ruleHits: [],
      modelVersion: fallback.modelVersion,
      status: 'PENDING',
      disclaimer: fallback.disclaimer,
    });
  }

  async create(rangerId, input, requestId) {
    const entry = await this.repo.createEntry({
      rangerId,
      symptomName: input.symptomName,
      symptomCode: input.symptomCode ?? null,
      severity: input.severity,
      startedAt: new Date(input.startedAt),
      endedAt: input.endedAt ? new Date(input.endedAt) : null,
      notes: input.notes ?? null,
      reportedDuration: input.reportedDuration ?? null,
      measuredValues: input.measuredValues ?? null,
    });

    await recordAuditLog({
      actorUserId: rangerId,
      actorRole: 'RANGER',
      objectType: 'SymptomEntry',
      objectId: entry.id,
      action: 'SYMPTOM_LOGGED',
      metadata: { severity: entry.severity },
      requestId,
    });

    const assessment = await this.runAssessment({
      rangerId,
      entries: [entry],
      requestId,
      allowPendingFallback: true,
    });

    return {
      entry: mapEntry(entry),
      assessment: mapAssessment(assessment),
      assessmentStatus: assessment.status,
    };
  }

  async list(actor, query) {
    const targetRangerId = await this.resolveAuthorizedRangerId(actor, query.rangerId);
    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;

    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from > to) {
      throw AppError.unprocessable('from must be on or before to');
    }

    const rows = await this.repo.list({
      rangerId: targetRangerId,
      from,
      to,
      q: query.q,
      minSeverity: query.minSeverity,
      maxSeverity: query.maxSeverity,
      limit: query.limit,
      cursor: decodedCursor,
    });

    const { items, nextCursor } = paginateRows(rows, query.limit, (row) => ({
      createdAt: row.createdAt.toISOString(),
      id: row.id,
    }));

    const assessments = items.length ? await this.repo.findAssessmentsForEntries(
      targetRangerId, items.map((item) => item.id),
    ) : [];
    const latest = new Map();
    for (const assessment of assessments) {
      for (const entryId of assessment.entryIds) {
        if (!latest.has(entryId)) latest.set(entryId, assessment);
      }
    }
    return {
      items: items.map((entry) => ({
        ...mapEntry(entry),
        ...(latest.has(entry.id) ? { assessment: mapAssessment(latest.get(entry.id)) } : {}),
      })),
      nextCursor,
    };
  }

  async get(actor, entryId) {
    const entry = await this.repo.findById(entryId);
    if (!entry) {
      throw AppError.notFound('Symptom entry not found');
    }

    await this.assertCanReadRangerResource(actor, entry.rangerId);
    const assessments = await this.repo.findAssessmentsForEntry(entry.rangerId, entry.id);

    return {
      ...mapEntry(entry),
      revisions: entry.revisions.map((r) => ({
        id: r.id,
        actorUserId: r.actorUserId,
        reason: r.reason,
        previousData: r.previousData,
        newData: r.newData,
        createdAt: r.createdAt.toISOString(),
      })),
      assessments: assessments.map(mapAssessment),
    };
  }

  async update(rangerId, entryId, input, requestId) {
    const existing = await this.repo.findById(entryId);
    if (!existing || existing.rangerId !== rangerId) {
      throw AppError.notFound('Symptom entry not found');
    }

    const nextStartedAt = input.startedAt ? new Date(input.startedAt) : existing.startedAt;
    const nextEndedAt =
      input.endedAt !== undefined
        ? input.endedAt
          ? new Date(input.endedAt)
          : null
        : existing.endedAt;

    if (nextEndedAt && nextEndedAt < nextStartedAt) {
      throw AppError.unprocessable('endedAt must be on or after startedAt');
    }

    const clinicallyRelevantChanged =
      (input.symptomName !== undefined && input.symptomName !== existing.symptomName) ||
      (input.symptomCode !== undefined && input.symptomCode !== existing.symptomCode) ||
      (input.severity !== undefined && input.severity !== existing.severity) ||
      input.startedAt !== undefined ||
      input.endedAt !== undefined ||
      input.measuredValues !== undefined;

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.symptomEntry.update({
        where: { id: entryId },
        data: {
          ...(input.symptomName !== undefined ? { symptomName: input.symptomName } : {}),
          ...(input.symptomCode !== undefined ? { symptomCode: input.symptomCode } : {}),
          ...(input.severity !== undefined ? { severity: input.severity } : {}),
          ...(input.startedAt !== undefined ? { startedAt: nextStartedAt } : {}),
          ...(input.endedAt !== undefined ? { endedAt: nextEndedAt } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.measuredValues !== undefined ? { measuredValues: input.measuredValues } : {}),
        },
      });

      await tx.symptomRevision.create({
        data: {
          symptomEntryId: entryId,
          actorUserId: rangerId,
          reason: input.reason ?? null,
          previousData: {
            symptomName: existing.symptomName,
            symptomCode: existing.symptomCode,
            severity: existing.severity,
            startedAt: existing.startedAt.toISOString(),
            endedAt: existing.endedAt ? existing.endedAt.toISOString() : null,
            measuredValues: existing.measuredValues,
          },
          newData: {
            symptomName: saved.symptomName,
            symptomCode: saved.symptomCode,
            severity: saved.severity,
            startedAt: saved.startedAt.toISOString(),
            endedAt: saved.endedAt ? saved.endedAt.toISOString() : null,
            measuredValues: saved.measuredValues,
          },
        },
      });

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'SymptomEntry',
          objectId: entryId,
          action: 'SYMPTOM_UPDATED',
          metadata: { clinicallyRelevantChanged },
          requestId,
        },
        tx,
      );

      return saved;
    });

    let assessment = null;
    if (clinicallyRelevantChanged) {
      assessment = await this.runAssessment({
        rangerId,
        entries: [updated],
        requestId,
        allowPendingFallback: true,
      });
    }

    return {
      entry: mapEntry(updated),
      ...(assessment ? { assessment: mapAssessment(assessment) } : {}),
    };
  }

  async softDelete(rangerId, entryId, requestId) {
    const existing = await this.repo.findById(entryId);
    if (!existing || existing.rangerId !== rangerId) {
      throw AppError.notFound('Symptom entry not found');
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.symptomEntry.update({
        where: { id: entryId },
        data: { deletedAt: now },
      });

      await recordAuditLog(
        {
          actorUserId: rangerId,
          actorRole: 'RANGER',
          objectType: 'SymptomEntry',
          objectId: entryId,
          action: 'SYMPTOM_DELETED',
          requestId,
        },
        tx,
      );
    });

    return {
      id: entryId,
      deleted: true,
      deletedAt: now.toISOString(),
    };
  }

  async assess(rangerId, entryIds, requestId) {
    const entries = await this.repo.findManyByIdsForRanger(entryIds, rangerId);
    if (entries.length !== new Set(entryIds).size) {
      throw AppError.notFound('One or more symptom entries were not found');
    }

    const assessment = await this.runAssessment({
      rangerId,
      entries,
      requestId,
      allowPendingFallback: false,
    });

    return mapAssessment(assessment);
  }

  async getAssessment(actor, assessmentId) {
    const assessment = await this.repo.findAssessmentById(assessmentId);
    if (!assessment) {
      throw AppError.notFound('Symptom assessment not found');
    }

    await this.assertCanReadRangerResource(actor, assessment.rangerId);
    return mapAssessment(assessment);
  }
}
