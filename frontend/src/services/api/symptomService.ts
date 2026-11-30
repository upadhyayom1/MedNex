import { apiClient, IS_DEMO_MODE } from './client';
import { INITIAL_SYMPTOMS } from '@/store/demoStore';
import { ApiEnvelope, SymptomAssessment, SymptomRecord, UrgencyLevel } from '@/types';

export interface CheckSymptomPayload {
  name: string;
  category: string;
  severity: number;
  startDate: string;
  duration: string;
  notes?: string;
  measurements?: {
    temperature?: string;
    heartRate?: string;
    bloodPressure?: string;
  };
}

export const symptomService = {
  async list(): Promise<SymptomRecord[]> {
    if (IS_DEMO_MODE) return [...INITIAL_SYMPTOMS];
    const res = await apiClient.get<ApiEnvelope<SymptomRecord[]>>('/symptoms');
    return res.data.data;
  },

  async check(payload: CheckSymptomPayload): Promise<SymptomRecord> {
    if (IS_DEMO_MODE) {
      const lower = `${payload.name} ${payload.notes || ''}`.toLowerCase();
      const isEmergency =
        lower.includes('chest') ||
        lower.includes('shortness of breath') ||
        lower.includes('unconscious') ||
        payload.severity >= 9;

      const urgency: UrgencyLevel = isEmergency
        ? 'EMERGENCY'
        : payload.severity >= 7
        ? 'URGENT'
        : payload.severity >= 4
        ? 'ROUTINE'
        : 'SELF_CARE';

      const assessment: SymptomAssessment = {
        id: `ass-${Date.now()}`,
        urgency,
        possibleExplanations: isEmergency
          ? ['Potential acute cardiopulmonary or high-severity event requiring immediate clinical evaluation.']
          : [
              `Self-reported ${payload.name.toLowerCase()} may reflect transient strain, hydration changes, or recovery load.`,
              'Multiple benign or clinical factors can cause similar symptoms.',
            ],
        redFlagWarnings: isEmergency
          ? [
              'Chest tightness, breathing difficulty, or severity ≥ 9 requires immediate emergency care.',
              'Call local emergency services or proceed to the nearest Emergency Department now.',
            ]
          : [],
        recommendedNextSteps: isEmergency
          ? [
              'Seek emergency medical attention immediately.',
              'Do not wait for routine clinic hours.',
            ]
          : [
              'Monitor symptom progression and hydration.',
              'Book a routine consultation if symptoms worsen or persist.',
            ],
        professionalCareRecommended: urgency === 'EMERGENCY' || urgency === 'URGENT' || payload.severity >= 6,
        assessedAt: new Date().toISOString(),
        disclaimer:
          'Advisory assessment only. Never treat AI output as a confirmed medical diagnosis.',
      };

      return {
        id: `sym-${Date.now()}`,
        ...payload,
        createdAt: new Date().toISOString(),
        assessment,
      };
    }

    const res = await apiClient.post<ApiEnvelope<SymptomRecord>>('/symptoms/check', payload);
    return res.data.data;
  },
};
