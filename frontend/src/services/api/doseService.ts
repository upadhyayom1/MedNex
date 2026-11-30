import { apiClient, IS_DEMO_MODE } from './client';
import { INITIAL_DOSES } from '@/store/demoStore';
import { ApiEnvelope, DoseOccurrence, DoseStatus } from '@/types';
import { createIdempotencyKey } from '@/utils/date';

interface BackendDose {
  id: string;
  capsuleId: string;
  capsuleName?: string;
  strength?: string;
  unit?: string;
  dueAt: string;
  takenAt: string | null;
  status: 'SCHEDULED' | 'TAKEN' | 'MISSED' | 'SKIPPED';
}

function mapDose(raw: BackendDose): DoseOccurrence {
  const mappedStatus: DoseStatus =
    raw.status === 'SCHEDULED'
      ? new Date(raw.dueAt).getTime() < Date.now()
        ? 'OVERDUE'
        : 'UPCOMING'
      : raw.status;

  return {
    id: raw.id,
    capsuleId: raw.capsuleId,
    capsuleName: raw.capsuleName || 'Power Capsule',
    strength: raw.strength || '',
    dosage: raw.unit || '1 dose',
    scheduledAt: raw.dueAt,
    takenAt: raw.takenAt || undefined,
    status: mappedStatus,
  };
}

export const doseService = {
  async getToday(): Promise<DoseOccurrence[]> {
    try {
      const res = await apiClient.get<ApiEnvelope<{ items?: BackendDose[]; occurrences?: BackendDose[] } | BackendDose[]>>(
        '/doses/today'
      );
      const data = res.data.data;
      const list = Array.isArray(data) ? data : data.items || data.occurrences || [];
      return list.map(mapDose);
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_DOSES];
      throw err;
    }
  },

  async updateStatus(
    doseId: string,
    action: 'take' | 'skip' | 'snooze' | 'correct',
    payload?: { status?: DoseStatus; snoozeMinutes?: number; note?: string }
  ): Promise<{ status: DoseStatus; takenAt?: string }> {
    try {
      const headers = { 'Idempotency-Key': createIdempotencyKey('dose') };
      if (action === 'take') {
        await apiClient.post(
          `/doses/${doseId}/take`,
          { takenAt: new Date().toISOString(), notes: payload?.note },
          { headers }
        );
        return { status: 'TAKEN', takenAt: new Date().toISOString() };
      }
      if (action === 'skip') {
        await apiClient.post(
          `/doses/${doseId}/skip`,
          { reason: payload?.note || 'Skipped by Ranger' },
          { headers }
        );
        return { status: 'SKIPPED' };
      }
      if (action === 'snooze') {
        await apiClient.post(
          `/doses/${doseId}/snooze`,
          { minutes: payload?.snoozeMinutes || 15, reason: payload?.note },
          { headers }
        );
        return { status: 'SNOOZED' };
      }
      const backendStatus =
        payload?.status === 'UPCOMING' || payload?.status === 'OVERDUE'
          ? 'SCHEDULED'
          : payload?.status || 'TAKEN';
      await apiClient.post(`/doses/${doseId}/correct`, {
        newStatus: backendStatus,
        reason: payload?.note || 'Manual status correction via Ranger Med-Core UI',
        takenAt: backendStatus === 'TAKEN' ? new Date().toISOString() : undefined,
      });
      return {
        status: payload?.status || 'TAKEN',
        takenAt: backendStatus === 'TAKEN' ? new Date().toISOString() : undefined,
      };
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }

    if (action === 'take') return { status: 'TAKEN', takenAt: new Date().toISOString() };
    if (action === 'skip') return { status: 'SKIPPED' };
    if (action === 'snooze') return { status: 'SNOOZED' };
    return { status: payload?.status || 'TAKEN' };
  },
};
