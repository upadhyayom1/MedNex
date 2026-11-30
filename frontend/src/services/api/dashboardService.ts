import { apiClient, IS_DEMO_MODE } from './client';
import {
  INITIAL_PREDICTIONS,
  INITIAL_TIMELINE,
  SYMPTOM_TREND_CHART,
  WEEKLY_ADHERENCE_CHART,
} from '@/store/demoStore';
import { ApiEnvelope, MissedDosePrediction, TimelineEvent } from '@/types';

export const dashboardService = {
  async getTodaySummary() {
    try {
      const res = await apiClient.get<ApiEnvelope<Record<string, unknown>>>('/dashboard/today');
      return res.data.data;
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }
    return {
      wellnessScore: 88,
      wellnessStatus: 'Steady Rhythm',
      adherencePercentage: 91,
      components: [
        { label: 'Capsule Adherence', value: 91 },
        { label: 'Schedule Consistency', value: 86 },
        { label: 'Symptom Stability', value: 87 },
      ],
    };
  },

  async getAdherenceChart() {
    try {
      const res = await apiClient.get<ApiEnvelope<typeof WEEKLY_ADHERENCE_CHART>>(
        '/dashboard/adherence'
      );
      if (Array.isArray(res.data.data)) return res.data.data;
    } catch {
      // fall through
    }
    return WEEKLY_ADHERENCE_CHART;
  },

  async getSymptomTrends() {
    try {
      const res = await apiClient.get<ApiEnvelope<typeof SYMPTOM_TREND_CHART>>(
        '/dashboard/symptom-trends'
      );
      if (Array.isArray(res.data.data)) return res.data.data;
    } catch {
      // fall through
    }
    return SYMPTOM_TREND_CHART;
  },
};

export const predictionService = {
  async getUpcoming(): Promise<MissedDosePrediction[]> {
    try {
      const res = await apiClient.get<ApiEnvelope<MissedDosePrediction[]>>('/predictions/upcoming');
      return res.data.data;
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_PREDICTIONS];
      throw err;
    }
  },

  async refresh(): Promise<MissedDosePrediction[]> {
    try {
      const res = await apiClient.post<ApiEnvelope<MissedDosePrediction[]>>('/predictions/refresh');
      return res.data.data;
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_PREDICTIONS];
      throw err;
    }
  },
};

export const timelineService = {
  async list(): Promise<TimelineEvent[]> {
    try {
      const res = await apiClient.get<ApiEnvelope<TimelineEvent[]>>('/timeline');
      return res.data.data;
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_TIMELINE];
      throw err;
    }
  },
};

export const insightsService = {
  async getWeekly() {
    try {
      const res = await apiClient.get<ApiEnvelope<unknown>>('/insights/weekly');
      return res.data.data;
    } catch {
      return null;
    }
  },
  async getRoutineTips() {
    try {
      const res = await apiClient.get<ApiEnvelope<unknown>>('/insights/routine-tips');
      return res.data.data;
    } catch {
      return null;
    }
  },
};
