import { apiClient, IS_DEMO_MODE } from './client';
import { INITIAL_DOSES } from '@/store/demoStore';
import { ApiEnvelope, DoseOccurrence, DoseStatus } from '@/types';
import { createIdempotencyKey } from '@/utils/date';

export const doseService = {
  async getToday(): Promise<DoseOccurrence[]> {
    if (IS_DEMO_MODE) return [...INITIAL_DOSES];
    const res = await apiClient.get<ApiEnvelope<DoseOccurrence[]>>('/doses/today');
    return res.data.data;
  },

  async updateStatus(
    doseId: string,
    action: 'take' | 'skip' | 'snooze' | 'correct',
    payload?: { status?: DoseStatus; snoozeMinutes?: number; note?: string }
  ): Promise<{ status: DoseStatus; takenAt?: string }> {
    if (IS_DEMO_MODE) {
      if (action === 'take') return { status: 'TAKEN', takenAt: new Date().toISOString() };
      if (action === 'skip') return { status: 'SKIPPED' };
      if (action === 'snooze') return { status: 'SNOOZED' };
      return { status: payload?.status || 'TAKEN' };
    }
    const res = await apiClient.post<ApiEnvelope<{ status: DoseStatus; takenAt?: string }>>(
      `/doses/${doseId}/${action}`,
      payload,
      { headers: { 'Idempotency-Key': createIdempotencyKey('dose') } }
    );
    return res.data.data;
  },
};
