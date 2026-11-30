import { prisma } from '../../config/prisma.js';
import { AppError } from '../../common/errors.js';
import { decodeCursor, paginateRows } from '../../common/pagination.js';
import { TIMELINE_EVENT_TYPES } from './timeline.schema.js';

const SCOPE_TO_TYPES = {
  MEDICATIONS: ['DOSE_EVENT', 'ALERT'],
  SYMPTOMS: ['SYMPTOM', 'ASSESSMENT'],
  APPOINTMENTS: ['APPOINTMENT'],
  SUMMARY: ['INSIGHT'],
};

function compareTimelineDesc(a, b) {
  const ta = new Date(a.timestamp).getTime();
  const tb = new Date(b.timestamp).getTime();
  if (tb !== ta) return tb - ta;
  if (b.id !== a.id) return b.id.localeCompare(a.id);
  return b.type.localeCompare(a.type);
}

function isStrictlyBeforeCursor(item, cursor) {
  const ti = new Date(item.timestamp).getTime();
  const tc = new Date(cursor.timestamp).getTime();
  if (ti < tc) return true;
  if (ti > tc) return false;
  const idCmp = item.id.localeCompare(cursor.id);
  if (idCmp < 0) return true;
  if (idCmp > 0) return false;
  return item.type.localeCompare(cursor.type) < 0;
}

export class TimelineService {
  async resolvePermittedTypes(actor, requestedRangerId, requestedTypes) {
    if (actor.role === 'RANGER') {
      return {
        rangerId: actor.userId,
        allowedTypes: new Set(requestedTypes ?? TIMELINE_EVENT_TYPES),
      };
    }

    if (actor.role === 'DOCTOR') {
      if (!requestedRangerId) {
        throw AppError.badRequest('rangerId query parameter is required for Doctor access');
      }

      const doctorProfile = await prisma.doctorProfile.findUnique({
        where: { userId: actor.userId },
        select: { verificationStatus: true },
      });
      if (!doctorProfile || doctorProfile.verificationStatus !== 'VERIFIED') {
        throw AppError.forbidden('Doctor account is not verified');
      }

      const now = new Date();
      const grants = await prisma.careGrant.findMany({
        where: {
          rangerId: requestedRangerId,
          doctorId: actor.userId,
          revokedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        select: { scope: true },
      });

      if (grants.length === 0) {
        throw AppError.forbidden('Active CareGrant is required to view Ranger timeline');
      }

      const grantedTypes = new Set();
      for (const g of grants) {
        for (const t of SCOPE_TO_TYPES[g.scope] ?? []) {
          grantedTypes.add(t);
        }
      }

      const allowedTypes = requestedTypes
        ? new Set(requestedTypes.filter((t) => grantedTypes.has(t)))
        : grantedTypes;

      return { rangerId: requestedRangerId, allowedTypes };
    }

    throw AppError.forbidden('Role does not have access to clinical timeline');
  }

  async list(actor, query) {
    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from > to) {
      throw AppError.unprocessable('from must be on or before to');
    }

    const decodedCursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const { rangerId, allowedTypes } = await this.resolvePermittedTypes(
      actor,
      query.rangerId,
      query.types,
    );

    if (allowedTypes.size === 0) {
      return { items: [], nextCursor: null };
    }

    const upperBound = decodedCursor
      ? to && to < new Date(decodedCursor.timestamp)
        ? to
        : new Date(decodedCursor.timestamp)
      : to;

    const rangeFilter = (field) =>
      from || upperBound
        ? {
            [field]: {
              ...(from ? { gte: from } : {}),
              ...(upperBound ? { lte: upperBound } : {}),
            },
          }
        : {};

    const perSourceTake = Math.max(query.limit + 25, 50);
    const queries = [];

    if (allowedTypes.has('DOSE_EVENT')) {
      queries.push(
        prisma.doseEvent
          .findMany({
            where: {
              occurrence: { rangerId },
              ...rangeFilter('recordedAt'),
            },
            include: {
              occurrence: {
                include: {
                  capsule: { select: { id: true, name: true, strength: true, unit: true } },
                },
              },
            },
            orderBy: [{ recordedAt: 'desc' }, { id: 'desc' }],
            take: perSourceTake,
          })
          .then((rows) =>
            rows.map((ev) => ({
              id: ev.id,
              type: 'DOSE_EVENT',
              timestamp: ev.recordedAt.toISOString(),
              title: `Dose ${ev.action.toLowerCase().replace('_', ' ')}: ${ev.occurrence.capsule.name}`,
              summary: {
                action: ev.action,
                occurrenceId: ev.occurrenceId,
                capsuleId: ev.occurrence.capsuleId,
                capsuleName: ev.occurrence.capsule.name,
                dueAt: ev.occurrence.dueAt.toISOString(),
                reason: ev.reason,
              },
            })),
          ),
      );
    }

    if (allowedTypes.has('SYMPTOM')) {
      queries.push(
        prisma.symptomEntry
          .findMany({
            where: {
              rangerId,
              deletedAt: null,
              ...rangeFilter('startedAt'),
            },
            orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
            take: perSourceTake,
          })
          .then((rows) =>
            rows.map((s) => ({
              id: s.id,
              type: 'SYMPTOM',
              timestamp: s.startedAt.toISOString(),
              title: `Symptom logged: ${s.symptomName} (severity ${s.severity}/10)`,
              summary: {
                symptomName: s.symptomName,
                symptomCode: s.symptomCode,
                severity: s.severity,
                endedAt: s.endedAt ? s.endedAt.toISOString() : null,
              },
            })),
          ),
      );
    }

    if (allowedTypes.has('ASSESSMENT')) {
      queries.push(
        prisma.symptomAssessment
          .findMany({
            where: {
              rangerId,
              ...rangeFilter('generatedAt'),
            },
            orderBy: [{ generatedAt: 'desc' }, { id: 'desc' }],
            take: perSourceTake,
          })
          .then((rows) =>
            rows.map((a) => ({
              id: a.id,
              type: 'ASSESSMENT',
              timestamp: a.generatedAt.toISOString(),
              title: `Symptom assessment: ${a.urgency}`,
              summary: {
                urgency: a.urgency,
                status: a.status,
                entryIds: a.entryIds,
                ruleHits: a.ruleHits,
              },
            })),
          ),
      );
    }

    if (allowedTypes.has('APPOINTMENT')) {
      queries.push(
        prisma.appointment
          .findMany({
            where: {
              rangerId,
              ...rangeFilter('startAt'),
            },
            include: {
              doctor: {
                select: {
                  doctorProfile: { select: { name: true, specialization: true } },
                },
              },
            },
            orderBy: [{ startAt: 'desc' }, { id: 'desc' }],
            take: perSourceTake,
          })
          .then((rows) =>
            rows.map((appt) => ({
              id: appt.id,
              type: 'APPOINTMENT',
              timestamp: appt.startAt.toISOString(),
              title: `Appointment (${appt.status}): ${appt.doctor?.doctorProfile?.name ?? 'Clinician'}`,
              summary: {
                status: appt.status,
                doctorId: appt.doctorId,
                startAt: appt.startAt.toISOString(),
                endAt: appt.endAt.toISOString(),
              },
            })),
          ),
      );
    }

    if (allowedTypes.has('ALERT')) {
      queries.push(
        prisma.notification
          .findMany({
            where: {
              recipientId: rangerId,
              category: { in: ['DOSE_HIGH_RISK_ALERT', 'DOSE_MISSED', 'URGENT_CARE'] },
              ...rangeFilter('createdAt'),
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: perSourceTake,
          })
          .then((rows) =>
            rows.map((n) => ({
              id: n.id,
              type: 'ALERT',
              timestamp: n.createdAt.toISOString(),
              title: n.title,
              summary: {
                category: n.category,
                payload: n.payload,
              },
            })),
          ),
      );
    }

    if (allowedTypes.has('INSIGHT')) {
      queries.push(
        prisma.insightReport
          .findMany({
            where: {
              rangerId,
              ...rangeFilter('generatedAt'),
            },
            orderBy: [{ generatedAt: 'desc' }, { id: 'desc' }],
            take: perSourceTake,
          })
          .then((rows) =>
            rows.map((rep) => ({
              id: rep.id,
              type: 'INSIGHT',
              timestamp: rep.generatedAt.toISOString(),
              title: `Weekly health insight (${rep.weekStart.toISOString().slice(0, 10)})`,
              summary: {
                weekStart: rep.weekStart.toISOString(),
                weekEnd: rep.weekEnd.toISOString(),
                status: rep.status,
              },
            })),
          ),
      );
    }

    const batches = await Promise.all(queries);
    let merged = batches.flat().sort(compareTimelineDesc);

    if (decodedCursor) {
      merged = merged.filter((item) => isStrictlyBeforeCursor(item, decodedCursor));
    }

    const { items, nextCursor } = paginateRows(merged, query.limit, (item) => ({
      timestamp: item.timestamp,
      id: item.id,
      type: item.type,
    }));

    return { items, nextCursor };
  }
}
