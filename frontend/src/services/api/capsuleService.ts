import { apiClient, IS_DEMO_MODE } from './client';
import { INITIAL_CAPSULES } from '@/store/demoStore';
import { ApiEnvelope, PowerCapsule } from '@/types';

interface BackendCapsule {
  id: string;
  name: string;
  strength: string;
  unit: string;
  dosageInstructions: string;
  route: string;
  notes: string | null;
  startDate: string;
  endDate: string | null;
  status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
  prescribingDoctorId: string | null;
  schedules?: Array<{
    timezone: string;
    localTimes: string[];
    recurrenceType: 'DAILY' | 'WEEKLY' | 'INTERVAL_DAYS';
    quantityPerDose: number;
  }>;
}

function mapCapsule(raw: BackendCapsule): PowerCapsule {
  const activeSchedule = raw.schedules?.[0];
  return {
    id: raw.id,
    name: raw.name,
    strength: raw.strength,
    dosageQuantity: activeSchedule?.quantityPerDose ?? 1,
    unit: raw.unit,
    route: raw.route,
    instructions: raw.dosageInstructions || raw.notes || '',
    startDate: raw.startDate.slice(0, 10),
    endDate: raw.endDate ? raw.endDate.slice(0, 10) : undefined,
    frequency:
      activeSchedule?.recurrenceType === 'WEEKLY'
        ? 'WEEKLY'
        : activeSchedule?.localTimes && activeSchedule.localTimes.length > 1
        ? 'TWICE_DAILY'
        : 'DAILY',
    specificDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    doseTimes: activeSchedule?.localTimes || ['08:00'],
    timezone: activeSchedule?.timezone || 'UTC',
    reminderEnabled: true,
    status: raw.status,
    adherenceRate: 95,
  };
}

export const capsuleService = {
  async list(): Promise<PowerCapsule[]> {
    try {
      const res = await apiClient.get<ApiEnvelope<BackendCapsule[]>>('/capsules');
      return res.data.data.map(mapCapsule);
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_CAPSULES];
      throw err;
    }
  },

  async getById(id: string): Promise<PowerCapsule | undefined> {
    try {
      const res = await apiClient.get<ApiEnvelope<BackendCapsule>>(`/capsules/${id}`);
      return mapCapsule(res.data.data);
    } catch {
      if (IS_DEMO_MODE) return INITIAL_CAPSULES.find((c) => c.id === id);
      return undefined;
    }
  },

  async getExplanation(id: string): Promise<string | undefined> {
    try {
      const res = await apiClient.get<ApiEnvelope<{ explanation?: string; summary?: string }>>(
        `/capsules/${id}/explanation`
      );
      return res.data.data.explanation || res.data.data.summary;
    } catch {
      return undefined;
    }
  },

  async create(payload: Partial<PowerCapsule>): Promise<PowerCapsule> {
    try {
      const res = await apiClient.post<ApiEnvelope<BackendCapsule>>('/capsules', {
        name: payload.name || 'New Capsule',
        strength: payload.strength || '100 mg',
        unit: payload.unit || 'Capsule',
        dosageInstructions: payload.instructions || 'Take as directed',
        route: (payload.route || 'ORAL').toUpperCase(),
        startDate: payload.startDate || new Date().toISOString().slice(0, 10),
        endDate: payload.endDate || undefined,
        schedule: {
          timezone: payload.timezone || 'UTC',
          localTimes: payload.doseTimes?.length ? payload.doseTimes : ['08:00'],
          recurrenceType: payload.frequency === 'WEEKLY' ? 'WEEKLY' : 'DAILY',
          daysOfWeek: payload.frequency === 'WEEKLY' ? [1, 3, 5] : undefined,
          quantityPerDose: payload.dosageQuantity || 1,
        },
      });
      return mapCapsule(res.data.data);
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }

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
        'Advisory summary will synchronize from your prescribed regimen once connected to the backend.',
    };
  },

  async updateStatus(id: string, action: 'pause' | 'resume' | 'archive'): Promise<void> {
    try {
      if (action === 'archive') {
        await apiClient.delete(`/capsules/${id}`);
      } else {
        await apiClient.post(`/capsules/${id}/${action}`, action === 'pause' ? {} : undefined);
      }
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
  },
};
