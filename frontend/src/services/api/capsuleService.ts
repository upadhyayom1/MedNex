import { apiClient, IS_DEMO_MODE } from './client';
import { INITIAL_CAPSULES } from '@/store/demoStore';
import { ApiEnvelope, PowerCapsule } from '@/types';

export const capsuleService = {
  async list(): Promise<PowerCapsule[]> {
    if (IS_DEMO_MODE) return [...INITIAL_CAPSULES];
    const res = await apiClient.get<ApiEnvelope<PowerCapsule[]>>('/capsules');
    return res.data.data;
  },

  async getById(id: string): Promise<PowerCapsule | undefined> {
    if (IS_DEMO_MODE) return INITIAL_CAPSULES.find((c) => c.id === id);
    const res = await apiClient.get<ApiEnvelope<PowerCapsule>>(`/capsules/${id}`);
    return res.data.data;
  },

  async create(payload: Partial<PowerCapsule>): Promise<PowerCapsule> {
    if (IS_DEMO_MODE) {
      return {
        id: `cap-${Date.now()}`,
        name: payload.name || 'New Capsule',
        strength: payload.strength || '100 mg',
        dosageQuantity: payload.dosageQuantity || 1,
        unit: payload.unit || 'Capsule',
        route: payload.route || 'Oral',
        instructions: payload.instructions || '',
        startDate: payload.startDate || new Date().toISOString().slice(0, 10),
        endDate: payload.endDate,
        frequency: payload.frequency || 'DAILY',
        specificDays: payload.specificDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        doseTimes: payload.doseTimes || ['08:00'],
        timezone: payload.timezone || 'Asia/Kolkata',
        reminderEnabled: payload.reminderEnabled ?? true,
        prescribingDoctor: payload.prescribingDoctor,
        status: 'ACTIVE',
        adherenceRate: 100,
        nextScheduledDose: new Date(Date.now() + 3600_000 * 4).toISOString(),
        aiExplanation:
          'Explanation will be generated from your prescribed regimen once synced with the backend.',
      };
    }
    const res = await apiClient.post<ApiEnvelope<PowerCapsule>>('/capsules', payload);
    return res.data.data;
  },

  async updateStatus(id: string, action: 'pause' | 'resume' | 'archive'): Promise<void> {
    if (IS_DEMO_MODE) return;
    await apiClient.post(`/capsules/${id}/${action}`);
  },
};
