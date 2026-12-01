import { BackendDose, mapDose } from './doseService';
import { apiClient, getPaged, IS_DEMO_MODE } from './client';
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
  prescribingDoctorName: string | null;
  reminderEnabled: boolean;
  nextDoses?: { dueAt: string }[];
  activeSchedule: {
    timezone: string;
    localTimes: string[];
    recurrenceType: 'DAILY' | 'WEEKLY' | 'INTERVAL_DAYS' | 'AS_NEEDED';
    daysOfWeek: number[];
    quantityPerDose: number;
  } | null;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function mapCapsule(raw: BackendCapsule): PowerCapsule {
  const activeSchedule = raw.activeSchedule;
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
      activeSchedule?.recurrenceType === 'AS_NEEDED' || activeSchedule?.recurrenceType === 'WEEKLY'
        ? activeSchedule.recurrenceType
        : activeSchedule?.localTimes && activeSchedule.localTimes.length > 1
        ? 'TWICE_DAILY'
        : 'DAILY',
    specificDays: activeSchedule?.daysOfWeek.map((day) => WEEKDAYS[day]) ?? [],
    doseTimes: activeSchedule?.localTimes ?? [],
    timezone: activeSchedule?.timezone || 'UTC',
    reminderEnabled: raw.reminderEnabled,
    prescribingDoctor: raw.prescribingDoctorName ?? undefined,
    nextScheduledDose: raw.nextDoses?.[0]?.dueAt,
    status: raw.status,

  };
}

export const capsuleService = {
  async list(): Promise<PowerCapsule[]> {
    try {
      const groups = await Promise.all([getPaged<BackendCapsule>('/capsules'), getPaged<BackendCapsule>('/capsules', { status: 'ARCHIVED' })]);
      return [...new Map(groups.flat().map((item) => [item.id, item])).values()].map(mapCapsule);
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_CAPSULES];
      throw err;
    }
  },

  async getHistory(id: string) {
    const occurrences: BackendDose[] = [];
    let cursor: string | null | undefined;
    do {
      const { data }: { data: ApiEnvelope<{ occurrences: BackendDose[] }> } = await apiClient.get<ApiEnvelope<{ occurrences: BackendDose[] }>>(`/capsules/${id}/history`, {
        params: { limit: 100, cursor },
      });
      occurrences.push(...data.data.occurrences);
      cursor = data.meta.nextCursor;
    } while (cursor);
    return occurrences.map(mapDose);
  },

  async getExplanation(id: string): Promise<string | null> {
    const { data } = await apiClient.get<ApiEnvelope<{ plainLanguageExplanation: string }>>(`/capsules/${id}/explanation`);
    return data.data.plainLanguageExplanation ?? null;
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
        prescribingDoctorName: payload.prescribingDoctor?.trim() || undefined,
        reminderEnabled: payload.reminderEnabled,
        schedule: {
          timezone: payload.timezone || 'UTC',
          localTimes: payload.doseTimes ?? [],
          recurrenceType: payload.frequency === 'WEEKLY' || payload.frequency === 'AS_NEEDED' ? payload.frequency : 'DAILY',
          daysOfWeek: payload.frequency === 'WEEKLY' ? payload.specificDays?.map((day) => WEEKDAYS.indexOf(day)) : undefined,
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
