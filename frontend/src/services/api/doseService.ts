import { apiClient, getPaged } from './client';
import { ApiEnvelope, DoseOccurrence, DoseStatus } from '@/types';
import { createIdempotencyKey } from '@/utils/date';

export interface BackendDose {
  id: string;
  capsuleId: string;
  capsuleName?: string;
  strength?: string;
  unit?: string;
  quantityPerDose?: number;
  dueAt: string;
  takenAt: string | null;
  snoozedUntil?: string;
  status: 'SCHEDULED' | 'TAKEN' | 'MISSED' | 'SKIPPED';
}

export function mapDose(raw: BackendDose): DoseOccurrence {
  const snoozed = raw.status === 'SCHEDULED' && raw.snoozedUntil && Date.parse(raw.snoozedUntil) > Date.now();
  return {
    id: raw.id,
    capsuleId: raw.capsuleId,
    capsuleName: raw.capsuleName ?? 'Power Capsule',
    strength: raw.strength ?? '',
    dosage: `${raw.quantityPerDose ?? 1} ${raw.unit ?? 'dose'}`,
    scheduledAt: raw.dueAt,
    takenAt: raw.takenAt ?? undefined,
    snoozedUntil: snoozed ? raw.snoozedUntil : undefined,
    status: snoozed ? 'SNOOZED' : raw.status === 'SCHEDULED'
      ? Date.parse(raw.dueAt) < Date.now() ? 'OVERDUE' : 'UPCOMING'
      : raw.status,
  };
}

export const doseService = {
  async getToday(): Promise<DoseOccurrence[]> {
    const { data } = await apiClient.get<ApiEnvelope<
      Record<'overdue' | 'upcoming' | 'taken' | 'missed' | 'skipped', BackendDose[]>
    >>('/doses/today');
    const { overdue, upcoming, taken, missed, skipped } = data.data;
    return [...overdue, ...upcoming, ...taken, ...missed, ...skipped].map(mapDose);
  },

  async list(from?: string, to?: string): Promise<DoseOccurrence[]> {
    return (await getPaged<BackendDose>('/doses', { from, to })).map(mapDose);
  },

  async updateStatus(
    doseId: string,
    action: 'take' | 'skip' | 'snooze' | 'correct',
    statusOverride?: DoseStatus
  ): Promise<Pick<DoseOccurrence, 'status' | 'takenAt' | 'snoozedUntil'>> {
    const takenAt = new Date().toISOString();
    const headers = { 'Idempotency-Key': createIdempotencyKey('dose') };
    if (action === 'snooze') {
      const { data } = await apiClient.post<ApiEnvelope<{ snoozedUntil: string }>>(
        `/doses/${doseId}/snooze`, { minutes: 15 }, { headers }
      );
      return { status: 'SNOOZED', snoozedUntil: data.data.snoozedUntil };
    }
    const newStatus = statusOverride === 'TAKEN' || statusOverride === 'MISSED' || statusOverride === 'SKIPPED'
      ? statusOverride : 'SCHEDULED';
    const body = {
      take: { takenAt },
      skip: { reason: 'Skipped by Ranger' },
      correct: { newStatus, reason: 'Manual status correction' },
    }[action];
    const { data } = await apiClient.post<ApiEnvelope<{ occurrence: BackendDose }>>(
      `/doses/${doseId}/${action}`, body, { headers }
    );
    return mapDose(data.data.occurrence);
  },
};
