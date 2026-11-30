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
    if (IS_DEMO_MODE) {
      return {
        wellnessScore: 88,
        wellnessStatus: 'Strong Morphin Alignment',
        adherencePercentage: 91,
        components: [
          { label: 'Capsule Adherence', value: 91 },
          { label: 'Schedule Consistency', value: 86 },
          { label: 'Symptom Stability', value: 87 },
        ],
      };
    }
    const res = await apiClient.get<ApiEnvelope<Record<string, unknown>>>('/dashboard/today');
    return res.data.data;
  },

  async getAdherenceChart() {
    if (IS_DEMO_MODE) return WEEKLY_ADHERENCE_CHART;
    const res = await apiClient.get<ApiEnvelope<typeof WEEKLY_ADHERENCE_CHART>>(
      '/dashboard/adherence'
    );
    return res.data.data;
  },

  async getSymptomTrends() {
    if (IS_DEMO_MODE) return SYMPTOM_TREND_CHART;
    const res = await apiClient.get<ApiEnvelope<typeof SYMPTOM_TREND_CHART>>(
      '/dashboard/symptom-trends'
    );
    return res.data.data;
  },
};

export const predictionService = {
  async getUpcoming(): Promise<MissedDosePrediction[]> {
    if (IS_DEMO_MODE) return [...INITIAL_PREDICTIONS];
    const res = await apiClient.get<ApiEnvelope<MissedDosePrediction[]>>('/predictions/upcoming');
    return res.data.data;
  },

  async refresh(): Promise<MissedDosePrediction[]> {
    if (IS_DEMO_MODE) return [...INITIAL_PREDICTIONS];
    const res = await apiClient.post<ApiEnvelope<MissedDosePrediction[]>>('/predictions/refresh');
    return res.data.data;
  },
};

export const timelineService = {
  async list(): Promise<TimelineEvent[]> {
    if (IS_DEMO_MODE) return [...INITIAL_TIMELINE];
    const res = await apiClient.get<ApiEnvelope<TimelineEvent[]>>('/timeline');
    return res.data.data;
  },
};
