import { apiClient, getPaged, IS_DEMO_MODE } from './client';
import { INITIAL_PREDICTIONS, INITIAL_TIMELINE, SYMPTOM_TREND_CHART, WEEKLY_ADHERENCE_CHART } from '@/store/demoStore';
import { ApiEnvelope, MissedDosePrediction, TimelineEvent } from '@/types';

type AdherenceCounts = {
  takenCount: number;
  missedCount: number;
  skippedCount: number;
  adherencePct: number | null;
};

export const dashboardService = {
  async getTodaySummary() {
    if (IS_DEMO_MODE) return {
      score: 88,
      components: [
        { label: 'Capsule Adherence', value: 91 },
        { label: 'Symptom Stability', value: 87 },
        { label: 'Routine Engagement', value: 86 },
      ],
    };
    const { data } = await apiClient.get<ApiEnvelope<{
      wellnessScore: {
        overallScore: number | null;
        components: Record<'adherence' | 'selfReportedSymptoms' | 'engagement', { score: number | null }>;
      };
    }>>('/dashboard/today');
    const { overallScore, components } = data.data.wellnessScore;
    return {
      score: overallScore,
      components: [
        { label: 'Capsule Adherence', value: components.adherence.score },
        { label: 'Symptom Stability', value: components.selfReportedSymptoms.score },
        { label: 'Routine Engagement', value: components.engagement.score },
      ].filter((component): component is { label: string; value: number } => component.value !== null),
    };
  },

  async getAdherence(days: number) {
    if (IS_DEMO_MODE) return {
      series: WEEKLY_ADHERENCE_CHART,
      summary: { takenCount: 25, missedCount: 2, skippedCount: 1, adherencePct: 91 },
    };
    const { data } = await apiClient.get<ApiEnvelope<{
      summary: AdherenceCounts; series: (AdherenceCounts & { periodStart: string })[];
    }>>('/dashboard/adherence', {
      params: { from: new Date(Date.now() - days * 86_400_000).toISOString(), granularity: days > 14 ? 'week' : 'day' },
    });
    return {
      summary: data.data.summary,
      series: data.data.series.map((item) => ({
        day: item.periodStart.slice(5), adherence: item.adherencePct,
        taken: item.takenCount, missed: item.missedCount, skipped: item.skippedCount,
      })),
    };
  },

  async getSymptomTrends(days: number) {
    if (IS_DEMO_MODE) return { series: SYMPTOM_TREND_CHART, average: 3.8 };
    const { data } = await apiClient.get<ApiEnvelope<{
      totalEntries: number; series: { periodStart: string; averageSeverity: number; count: number }[];
    }>>('/dashboard/symptom-trends', {
      params: { from: new Date(Date.now() - days * 86_400_000).toISOString(), granularity: days > 14 ? 'week' : 'day' },
    });
    const { series, totalEntries } = data.data;
    return {
      series: series.map((item) => ({ date: item.periodStart.slice(5), severity: item.averageSeverity, count: item.count })),
      average: totalEntries ? series.reduce((sum, item) => sum + item.count * item.averageSeverity, 0) / totalEntries : null,
    };
  },
};

export const predictionService = {
  async getUpcoming(): Promise<MissedDosePrediction[]> {
    if (IS_DEMO_MODE) return INITIAL_PREDICTIONS;
    const rows = await getPaged<{
      id: string; occurrenceId: string; capsuleName: string; dueAt: string;
      riskBand: MissedDosePrediction['riskLevel']; probability: number | null;
      factors: { description: string }[]; modelVersion: string;
    }>('/predictions/upcoming');
    return rows.map((p) => ({
      id: p.id, occurrenceId: p.occurrenceId, capsuleName: p.capsuleName, scheduledTime: p.dueAt,
      riskLevel: p.riskBand, riskProbability: p.probability ?? undefined, factors: p.factors.map((f) => f.description),
      modelVersion: p.modelVersion, recommendation: 'Review your scheduled reminder.',
    }));
  },
};

export const timelineService = {
  async list(): Promise<TimelineEvent[]> {
    if (IS_DEMO_MODE) return INITIAL_TIMELINE;
    const types: Record<string, TimelineEvent['type']> = {
      TAKEN: 'DOSE_TAKEN', SKIPPED: 'DOSE_SKIPPED', AUTO_MISSED: 'DOSE_MISSED', MISSED: 'DOSE_MISSED',
      SYMPTOM: 'SYMPTOM_LOGGED', ASSESSMENT: 'SYMPTOM_ASSESSED', APPOINTMENT: 'APPOINTMENT',
      ALERT: 'REMINDER_ALERT', INSIGHT: 'WEEKLY_REPORT',
    };
    const rows = await getPaged<{
      id: string; type: string; title: string; timestamp: string;
      summary: { action?: string; reason?: string; urgency?: string; status?: string; category?: string };
    }>('/timeline');
    return rows.map((row) => ({
      id: row.id, title: row.title, timestamp: row.timestamp,
      type: types[row.type === 'DOSE_EVENT' ? row.summary.action ?? '' : row.type] ?? 'REMINDER_ALERT',
      description: row.summary.reason ?? row.summary.urgency ?? row.summary.status ?? row.summary.category?.replaceAll('_', ' ').toLowerCase() ?? '',
    }));
  },
};

export const insightsService = {
  async getRoutineTips(): Promise<string[]> {
    if (IS_DEMO_MODE) return [
      'A 15-minute lead alert can help you keep a consistent schedule.',
      'Review your Care Grants before your next clinician visit.',
    ];
    const { data } = await apiClient.get<ApiEnvelope<{ tips: string[] }>>('/insights/routine-tips');
    return data.data.tips;
  },
};
