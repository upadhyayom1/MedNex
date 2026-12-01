import { apiClient, getPaged, IS_DEMO_MODE } from './client';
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

interface BackendSymptom {
  id: string;
  symptomName: string;
  symptomCode: string | null;
  severity: number;
  startedAt: string;
  endedAt: string | null;
  notes: string | null;
  reportedDuration: string | null;
  measuredValues: Record<string, unknown> | null;
  createdAt: string;
  assessment?: {
    id: string;
    urgency: UrgencyLevel;
    possibleExplanations: unknown[];
    guidance: string;
    ruleHits: string[];
    disclaimer: string;
    generatedAt: string;
  };
}

function mapSymptom(raw: BackendSymptom): SymptomRecord {
  return {
    id: raw.id,
    name: raw.symptomName,
    category: raw.symptomCode || 'General',
    severity: raw.severity,
    startDate: raw.startedAt.slice(0, 10),
    duration: raw.reportedDuration ?? (raw.endedAt ? 'Resolved' : 'Ongoing'),
    notes: raw.notes || undefined,
    measurements: raw.measuredValues ? {
      temperature: raw.measuredValues.temperatureC?.toString(),
      heartRate: raw.measuredValues.heartRateBpm?.toString(),
      bloodPressure: raw.measuredValues.systolicBp && raw.measuredValues.diastolicBp
        ? `${raw.measuredValues.systolicBp}/${raw.measuredValues.diastolicBp}` : undefined,
    } : undefined,
    createdAt: raw.createdAt,
    assessment: raw.assessment
      ? {
          id: raw.assessment.id,
          urgency: raw.assessment.urgency,
          possibleExplanations: (raw.assessment.possibleExplanations || []).map((e) =>
            typeof e === 'string' ? e : JSON.stringify(e)
          ),
          redFlagWarnings: raw.assessment.ruleHits || [],
          recommendedNextSteps: raw.assessment.guidance ? [raw.assessment.guidance] : [],
          professionalCareRecommended:
            raw.assessment.urgency === 'EMERGENCY' || raw.assessment.urgency === 'URGENT',
          assessedAt: raw.assessment.generatedAt,
          disclaimer: raw.assessment.disclaimer,
        }
      : undefined,
  };
}

export const symptomService = {
  async list(): Promise<SymptomRecord[]> {
    try {
      return (await getPaged<BackendSymptom>('/symptoms')).map(mapSymptom);
    } catch (err) {
      if (IS_DEMO_MODE) return [...INITIAL_SYMPTOMS];
      throw err;
    }
  },

  async check(payload: CheckSymptomPayload): Promise<SymptomRecord> {
    try {
      const measuredValues: Record<string, number> = {};
      if (payload.measurements?.temperature) {
        const t = parseFloat(payload.measurements.temperature);
        if (!Number.isNaN(t) && t >= 30 && t <= 45) measuredValues.temperatureC = t;
      }
      if (payload.measurements?.heartRate) {
        const hr = parseInt(payload.measurements.heartRate, 10);
        if (!Number.isNaN(hr) && hr >= 20 && hr <= 300) measuredValues.heartRateBpm = hr;
      }

      const bloodPressure = /^(\d+)\s*\/\s*(\d+)$/.exec(payload.measurements?.bloodPressure?.trim() ?? '');
      if (bloodPressure) {
        measuredValues.systolicBp = Number(bloodPressure[1]);
        measuredValues.diastolicBp = Number(bloodPressure[2]);
      } else if (payload.measurements?.bloodPressure) {
        throw new Error('Enter blood pressure in systolic/diastolic format');
      }

      const createRes = await apiClient.post<ApiEnvelope<{ entry: BackendSymptom; assessment?: BackendSymptom['assessment'] } | BackendSymptom>>(
        '/symptoms',
        {
          symptomName: payload.name,
          symptomCode: payload.category,
          severity: payload.severity,
          startedAt: new Date(payload.startDate).toISOString(),
          notes: payload.notes || undefined,
          reportedDuration: payload.duration,
          measuredValues: Object.keys(measuredValues).length ? measuredValues : undefined,
        }
      );

      const created = createRes.data.data;
      const entry = 'entry' in created ? created.entry : created;
      let assessment = 'assessment' in created ? created.assessment : undefined;

      if (!assessment) {
        const checkRes = await apiClient.post<ApiEnvelope<BackendSymptom['assessment']>>(
          '/symptoms/check',
          { entryIds: [entry.id] }
        );
        assessment = checkRes.data.data;
      }
      return mapSymptom({ ...entry, assessment });
    } catch (err) {
      if (!IS_DEMO_MODE) throw err;
    }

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
            'Multiple everyday or clinical factors can cause similar symptoms.',
          ],
      redFlagWarnings: isEmergency
        ? [
            'Chest tightness, breathing difficulty, or severity >= 9 requires immediate emergency care.',
            'Call local emergency services or go to the nearest Emergency Department right away.',
          ]
        : [],
      recommendedNextSteps: isEmergency
        ? [
            'Seek emergency medical attention immediately.',
            'Do not wait for routine clinic hours.',
          ]
        : [
            'Monitor symptom progression, rest, and stay hydrated.',
            'Book a routine consultation with your clinician if symptoms worsen or persist.',
          ],
      professionalCareRecommended: urgency === 'EMERGENCY' || urgency === 'URGENT' || payload.severity >= 6,
      assessedAt: new Date().toISOString(),
      disclaimer:
        'Advisory assessment only. Never treat automated guidance as a confirmed medical diagnosis.',
    };

    return {
      id: `sym-${Date.now()}`,
      ...payload,
      createdAt: new Date().toISOString(),
      assessment,
    };
  },
};
